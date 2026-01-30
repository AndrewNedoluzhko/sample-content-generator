import { Client } from '@notionhq/client';

export interface PropertySchema {
  name: string;
  type: string;
  config?: any;
}

export interface DatabaseStructure {
  databaseId: string;
  title: string;
  properties: PropertySchema[];
}

export class NotionHandler {
  private notion: Client;

  constructor(apiKey: string) {
    this.notion = new Client({ auth: apiKey });
  }

  /**
   * Expose client for server use
   */
  get client(): Client {
    return this.notion;
  }

  /**
   * Extract database ID from URL or return as-is if already an ID
   */
  extractDatabaseId(input: string): string {
    // If it's a URL, extract the ID
    const urlMatch = input.match(/([a-f0-9]{32})|([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
    if (urlMatch) {
      return urlMatch[0].replace(/-/g, '');
    }
    // Otherwise assume it's already an ID
    return input.replace(/-/g, '');
  }

  /**
   * Read database structure and properties
   */
  async getDatabaseStructure(databaseId: string): Promise<DatabaseStructure> {
    try {
      const database = await this.notion.databases.retrieve({ database_id: databaseId });
      
      const properties: PropertySchema[] = [];
      
      for (const [propertyName, propertyValue] of Object.entries(database.properties)) {
        properties.push({
          name: propertyName,
          type: (propertyValue as any).type,
          config: propertyValue
        });
      }

      return {
        databaseId,
        title: this.extractTitle(database),
        properties
      };
    } catch (error: any) {
      throw new Error(`Failed to fetch database: ${error.message}`);
    }
  }

  /**
   * Extract database title
   */
  private extractTitle(database: any): string {
    if (database.title && database.title.length > 0) {
      return database.title[0]?.plain_text || 'Untitled Database';
    }
    return 'Untitled Database';
  }

  /**
   * Extract page ID from URL or return as-is if already an ID
   */
  extractPageId(input: string): string {
    // If it's a URL, extract the ID
    const urlMatch = input.match(/([a-f0-9]{32})|([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
    if (urlMatch) {
      return urlMatch[0].replace(/-/g, '');
    }
    // Otherwise assume it's already an ID
    return input.replace(/-/g, '');
  }

  /**
   * Get a single page/record by ID
   */
  async getPage(pageId: string): Promise<any> {
    try {
      const page = await this.notion.pages.retrieve({ page_id: pageId });
      
      const properties: any = {};
      for (const [key, value] of Object.entries((page as any).properties)) {
        properties[key] = this.extractPropertyValue(value);
      }

      return {
        id: pageId,
        properties,
        url: (page as any).url
      };
    } catch (error: any) {
      throw new Error(`Failed to fetch page: ${error.message}`);
    }
  }

  /**
   * Create a new page (record) in the database
   */
  async createPage(databaseId: string, properties: any): Promise<void> {
    try {
      await this.notion.pages.create({
        parent: { database_id: databaseId },
        properties
      });
    } catch (error: any) {
      throw new Error(`Failed to create page: ${error.message}`);
    }
  }

  /**
   * Get sample pages from a database for context analysis
   */
  async getSamplePages(databaseId: string, limit: number = 3): Promise<any[]> {
    try {
      const response = await this.notion.databases.query({
        database_id: databaseId,
        page_size: limit
      });

      return response.results.map(page => {
        const properties: any = {};
        for (const [key, value] of Object.entries((page as any).properties)) {
          properties[key] = this.extractPropertyValue(value);
        }
        return properties;
      });
    } catch (error: any) {
      return [];
    }
  }

  /**
   * Extract simple value from Notion property
   */
  private extractPropertyValue(property: any): any {
    switch (property.type) {
      case 'title':
        return property.title?.[0]?.plain_text || '';
      case 'rich_text':
        return property.rich_text?.[0]?.plain_text || '';
      case 'number':
        return property.number;
      case 'select':
        return property.select?.name;
      case 'multi_select':
        return property.multi_select?.map((s: any) => s.name) || [];
      case 'date':
        return property.date?.start;
      case 'checkbox':
        return property.checkbox;
      case 'url':
        return property.url;
      case 'email':
        return property.email;
      case 'phone_number':
        return property.phone_number;
      case 'status':
        return property.status?.name;
      default:
        return null;
    }
  }

  /**
   * Find relation property that links to a specific database
   */
  findRelationToDatabase(properties: PropertySchema[], targetDatabaseId: string): PropertySchema | null {
    for (const prop of properties) {
      if (prop.type === 'relation' && prop.config?.relation?.database_id) {
        const relatedDbId = prop.config.relation.database_id.replace(/-/g, '');
        const targetDbId = targetDatabaseId.replace(/-/g, '');
        if (relatedDbId === targetDbId) {
          return prop;
        }
      }
    }
    return null;
  }

  /**
   * Get the database ID that a page belongs to
   */
  async getPageDatabaseId(pageId: string): Promise<string> {
    try {
      const page = await this.notion.pages.retrieve({ page_id: pageId });
      if ((page as any).parent.type === 'database_id') {
        return (page as any).parent.database_id;
      }
      throw new Error('Page does not belong to a database');
    } catch (error: any) {
      throw new Error(`Failed to get page database: ${error.message}`);
    }
  }

  /**
   * Convert generated data to Notion property format
   */
  formatPropertyValue(propertyType: string, value: any): any {
    switch (propertyType) {
      case 'title':
        return {
          title: [{ text: { content: String(value || 'Untitled') } }]
        };
      case 'rich_text':
        return {
          rich_text: [{ text: { content: String(value || '') } }]
        };
      case 'number':
        return {
          number: typeof value === 'number' ? value : parseFloat(value) || 0
        };
      case 'select':
        return {
          select: value ? { name: String(value) } : null
        };
      case 'multi_select':
        return {
          multi_select: Array.isArray(value) 
            ? value.map(v => ({ name: String(v) }))
            : []
        };
      case 'date':
        if (!value) return { date: null };
        
        // Handle if AI generates date as object with start/end
        if (typeof value === 'object' && !Array.isArray(value)) {
          // If it has start property, use it
          if (value.start) {
            const dateObj: any = { start: String(value.start) };
            if (value.end) {
              dateObj.end = String(value.end);
            }
            return { date: dateObj };
          }
          // If object but no start, stringify the whole object and use as start
          console.warn(`Date property received object without start: ${JSON.stringify(value)}`);
          return { date: { start: JSON.stringify(value) } };
        }
        
        // Handle simple string/number date
        return {
          date: { start: String(value) }
        };
      case 'checkbox':
        return {
          checkbox: Boolean(value)
        };
      case 'url':
        return {
          url: value ? String(value) : null
        };
      case 'email':
        return {
          email: value ? String(value) : null
        };
      case 'phone_number':
        return {
          phone_number: value ? String(value) : null
        };
      case 'status':
        return {
          status: value ? { name: String(value) } : null
        };
      case 'relation':
        // Handle relation - value should be page ID or array of page IDs
        if (Array.isArray(value)) {
          return {
            relation: value.map(id => ({ id: String(id) }))
          };
        } else if (value) {
          return {
            relation: [{ id: String(value) }]
          };
        }
        return { relation: [] };
      default:
        return null;
    }
  }
}
