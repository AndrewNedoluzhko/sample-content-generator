import * as fs from 'fs';
import * as path from 'path';
import { NotionHandler, DatabaseStructure } from './notionHandler';

export interface WorkspaceContext {
  workspaceName?: string;
  domain?: string;
  description?: string;
  databases: {
    id: string;
    title: string;
    properties: string[];
    sampleData?: any[];
  }[];
  createdAt: string;
}

const CONTEXT_FILE = path.join(process.cwd(), '.workspace-context.json');

export class ContextManager {
  private notionHandler: NotionHandler;

  constructor(notionHandler: NotionHandler) {
    this.notionHandler = notionHandler;
  }

  /**
   * Load existing workspace context from file
   */
  loadContext(): WorkspaceContext | null {
    try {
      if (fs.existsSync(CONTEXT_FILE)) {
        const data = fs.readFileSync(CONTEXT_FILE, 'utf-8');
        return JSON.parse(data);
      }
    } catch (error) {
      console.warn('Failed to load workspace context');
    }
    return null;
  }

  /**
   * Save workspace context to file
   */
  saveContext(context: WorkspaceContext): void {
    try {
      fs.writeFileSync(CONTEXT_FILE, JSON.stringify(context, null, 2), 'utf-8');
    } catch (error) {
      console.warn('Failed to save workspace context');
    }
  }

  /**
   * Build context by analyzing multiple databases
   */
  async buildContext(databaseIds: string[], workspaceName?: string): Promise<WorkspaceContext> {
    const databases: WorkspaceContext['databases'] = [];

    console.log(`\n🔍 Analyzing ${databaseIds.length} database(s) to understand workspace context...\n`);

    for (const dbIdOrUrl of databaseIds) {
      try {
        const dbId = this.notionHandler.extractDatabaseId(dbIdOrUrl);
        const structure = await this.notionHandler.getDatabaseStructure(dbId);
        
        console.log(`✓ Analyzed: ${structure.title}`);

        // Get sample data from the database to understand the content
        const samplePages = await this.notionHandler.getSamplePages(dbId, 3);

        databases.push({
          id: dbId,
          title: structure.title,
          properties: structure.properties.map(p => `${p.name} (${p.type})`),
          sampleData: samplePages
        });

        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 300));
      } catch (error: any) {
        console.warn(`⚠️  Failed to analyze database: ${error.message}`);
      }
    }

    const context: WorkspaceContext = {
      workspaceName,
      databases,
      createdAt: new Date().toISOString()
    };

    return context;
  }

  /**
   * Generate a context summary for AI prompts
   */
  generateContextSummary(context: WorkspaceContext): string {
    if (!context || context.databases.length === 0) {
      return '';
    }

    let summary = '## Workspace Context\n\n';
    
    if (context.workspaceName) {
      summary += `Workspace: ${context.workspaceName}\n\n`;
    }

    summary += `This workspace contains the following databases:\n\n`;

    for (const db of context.databases) {
      summary += `### ${db.title}\n`;
      summary += `Properties: ${db.properties.join(', ')}\n`;
      
      if (db.sampleData && db.sampleData.length > 0) {
        summary += `Sample data examples:\n`;
        db.sampleData.forEach((sample, idx) => {
          summary += `  ${idx + 1}. ${JSON.stringify(sample).substring(0, 150)}...\n`;
        });
      }
      summary += '\n';
    }

    summary += `\nGenerate data that fits naturally within this workspace ecosystem. `;
    summary += `Maintain consistency with existing data patterns, naming conventions, and domain context.`;

    return summary;
  }

  /**
   * Delete saved context
   */
  clearContext(): void {
    try {
      if (fs.existsSync(CONTEXT_FILE)) {
        fs.unlinkSync(CONTEXT_FILE);
        console.log('✓ Workspace context cleared');
      }
    } catch (error) {
      console.warn('Failed to clear workspace context');
    }
  }
}
