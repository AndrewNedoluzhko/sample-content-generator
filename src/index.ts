import { NotionHandler } from './notionHandler';
import { GeminiProvider } from './aiGenerator';
import { ContextManager, WorkspaceContext } from './contextManager';
import {
  collectUserInputs,
  confirmGeneration,
  displayProgress,
  displaySuccess,
  displayError
} from './cli';
import * as dotenv from 'dotenv';

dotenv.config();

async function main() {
  try {
    // Validate environment variables
    const notionApiKey = process.env.NOTION_API_KEY;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (!notionApiKey) {
      throw new Error('NOTION_API_KEY not found in .env file. Please add it to your .env file.');
    }

    if (!geminiApiKey) {
      throw new Error('GEMINI_API_KEY not found in .env file. Please add it to your .env file.');
    }

    // Step 1: Collect user inputs
    const inputs = await collectUserInputs();

    // Step 2: Initialize Notion handler
    const notionHandler = new NotionHandler(notionApiKey);
    const contextManager = new ContextManager(notionHandler);

    // Step 3: Handle workspace context
    let workspaceContext: WorkspaceContext | null = null;
    let contextSummary: string | undefined = undefined;

    if (inputs.setupContext && inputs.contextDatabases && inputs.contextDatabases.length > 0) {
      // Build new context
      workspaceContext = await contextManager.buildContext(
        inputs.contextDatabases,
        inputs.workspaceName
      );
      contextManager.saveContext(workspaceContext);
      console.log('\n✓ Workspace context saved for future use\n');
    } else {
      // Try to load existing context
      workspaceContext = contextManager.loadContext();
      if (workspaceContext) {
        console.log(`\n📚 Using saved workspace context (${workspaceContext.databases.length} databases)\n`);
      }
    }

    if (workspaceContext) {
      contextSummary = contextManager.generateContextSummary(workspaceContext);
    }

    // Step 4: Handle parent record if provided
    let parentRecord: any = null;
    let parentDatabaseId: string | null = null;
    let relationProperty: any = null;

    if (inputs.parentRecordId && inputs.parentRecordId.trim()) {
      console.log('\n🔗 Fetching parent record...');
      const parentPageId = notionHandler.extractPageId(inputs.parentRecordId);
      parentRecord = await notionHandler.getPage(parentPageId);
      parentDatabaseId = await notionHandler.getPageDatabaseId(parentPageId);
      
      console.log(`✓ Parent record loaded\n`);
    }

    // Step 5: Fetch target database structure
    const databaseId = notionHandler.extractDatabaseId(inputs.databaseId);
    console.log('🔍 Fetching target database structure...');
    const dbStructure = await notionHandler.getDatabaseStructure(databaseId);
    
    console.log(`\n📋 Database Properties:`);
    dbStructure.properties.forEach(prop => {
      console.log(`   • ${prop.name} (${prop.type})`);
    });

    // Check if there's a relation property linking to parent's database
    if (parentDatabaseId) {
      relationProperty = notionHandler.findRelationToDatabase(dbStructure.properties, parentDatabaseId);
      if (relationProperty) {
        console.log(`\n🔗 Found relation property: "${relationProperty.name}" - will auto-link generated records to parent\n`);
      }
    }

    // Step 6: Confirm with user
    const confirmed = await confirmGeneration(
      dbStructure.title,
      dbStructure.properties.length,
      inputs.recordCount
    );

    if (!confirmed) {
      console.log('\n❌ Operation cancelled by user\n');
      return;
    }

    // Step 7: Initialize Gemini provider
    console.log('\n🤖 Generating sample data using Google Gemini AI...');
    if (parentRecord) {
      console.log('📌 Generating records related to parent record...');
    }
    if (inputs.customConstraints && inputs.customConstraints.trim()) {
      console.log(`🎯 Applying constraints: ${inputs.customConstraints}`);
    }
    const geminiProvider = new GeminiProvider(geminiApiKey);

    // Step 8: Generate records with context and parent record
    const generatedRecords = await geminiProvider.generateRecords(
      {
        title: dbStructure.title,
        properties: dbStructure.properties
      },
      inputs.recordCount,
      contextSummary,
      parentRecord,
      inputs.customConstraints
    );

    console.log(`✓ Generated ${generatedRecords.length} records\n`);

    // Step 9: Insert records into Notion
    console.log('📝 Inserting records into Notion...\n');
    
    for (let i = 0; i < generatedRecords.length; i++) {
      const record = generatedRecords[i];
      
      // Format properties according to Notion API requirements
      const formattedProperties: any = {};
      
      for (const property of dbStructure.properties) {
        // Skip relation properties - they will be handled separately
        if (property.type === 'relation') {
          continue;
        }

        const value = record[property.name];
        
        // Skip if no value provided
        if (value === undefined || value === null) {
          continue;
        }

        const formatted = notionHandler.formatPropertyValue(property.type, value);
        if (formatted !== null) {
          formattedProperties[property.name] = formatted;
        }
      }

      // Auto-link to parent record if relation property exists
      if (relationProperty && parentRecord) {
        formattedProperties[relationProperty.name] = notionHandler.formatPropertyValue(
          'relation',
          parentRecord.id
        );
      }

      // Create the page
      await notionHandler.createPage(databaseId, formattedProperties);
      
      displayProgress(i + 1, generatedRecords.length);
      
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 300));
    }

    displaySuccess(generatedRecords.length);

  } catch (error: any) {
    displayError(error.message);
    process.exit(1);
  }
}

// Run the application
main();
