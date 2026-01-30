import axios from 'axios';
import { PropertySchema } from './notionHandler';

export class GeminiProvider {
  private apiKey: string;
  private maxRetries: number = 3;
  private retryDelay: number = 2000; // 2 seconds

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateRecords(databaseStructure: { title: string; properties: PropertySchema[] }, count: number, workspaceContext?: string, parentRecord?: any, customConstraints?: string): Promise<any[]> {
    const prompt = this.buildPrompt(databaseStructure, count, workspaceContext, parentRecord, customConstraints);
    
    let lastError: any;
    
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        // Use REST API directly instead of SDK
        const response = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${this.apiKey}`,
          {
            contents: [{
              parts: [{
                text: prompt
              }]
            }]
          },
          {
            headers: {
              'Content-Type': 'application/json'
            }
          }
        );
        
        const text = response.data.candidates[0].content.parts[0].text;
        return this.parseResponse(text);
      } catch (error: any) {
        lastError = error;
        
        // Check if it's a network error, 503 (overloaded), or 429 (rate limit)
        const isRetryableError = 
          error.code === 'EAI_AGAIN' ||
          error.code === 'ENOTFOUND' ||
          error.code === 'ETIMEDOUT' ||
          error.code === 'ECONNRESET' ||
          (error.response && (error.response.status === 503 || error.response.status === 429));
        
        if (isRetryableError && attempt < this.maxRetries) {
          const delay = this.retryDelay * attempt; // Exponential backoff
          const reason = error.code ? `Network error (${error.code})` : 'API temporarily overloaded';
          console.log(`⚠️  ${reason}. Retrying in ${delay/1000} seconds... (Attempt ${attempt}/${this.maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
        
        // For other errors or last attempt, throw
        if (error.response) {
          throw new Error(`Gemini API error: ${error.response.status} - ${error.response.data.error?.message || error.message}`);
        }
        throw new Error(`Gemini API error: ${error.message}`);
      }
    }
    
    // If we get here, all retries failed
    throw new Error(`Gemini API error after ${this.maxRetries} attempts: ${lastError.response?.data?.error?.message || lastError.message}`);
  }

  private buildPrompt(databaseStructure: { title: string; properties: PropertySchema[] }, count: number, workspaceContext?: string, parentRecord?: any, customConstraints?: string): string {
    // Filter out relation properties from generation
    const propertiesDesc = databaseStructure.properties
      .filter(p => p.type !== 'relation') // Don't ask AI to generate relation values
      .map(p => {
        let desc = `- ${p.name} (${p.type})`;
        
        // Add options for select/multi_select
        if (p.type === 'select' && p.config?.select?.options) {
          const options = p.config.select.options.map((o: any) => o.name).join(', ');
          desc += ` [options: ${options}]`;
        }
        if (p.type === 'multi_select' && p.config?.multi_select?.options) {
          const options = p.config.multi_select.options.map((o: any) => o.name).join(', ');
          desc += ` [options: ${options}]`;
        }
        if (p.type === 'status' && p.config?.status?.options) {
          const options = p.config.status.options.map((o: any) => o.name).join(', ');
          desc += ` [options: ${options}]`;
        }
        
        return desc;
      })
      .join('\n');

    let prompt = workspaceContext ? `${workspaceContext}\n\n---\n\n` : '';

    if (parentRecord) {
      prompt += `## Parent Record Context\n\n`;
      prompt += `The generated records should be related to this parent record:\n`;
      prompt += `Parent Record Properties:\n`;
      for (const [key, value] of Object.entries(parentRecord.properties)) {
        if (value !== null && value !== undefined) {
          const displayValue = Array.isArray(value) ? value.join(', ') : String(value);
          prompt += `- ${key}: ${displayValue}\n`;
        }
      }
      prompt += `\n**CRITICAL**: All generated records MUST be contextually related to this parent record. `;
      prompt += `They should logically belong to or be associated with the parent. Think of them as child items, `;
      prompt += `sub-tasks, related entries, or dependent records of the parent.\n\n---\n\n`;
    }

    prompt += `Generate ${count} realistic sample records for a Notion database titled "${databaseStructure.title}".

Database Properties:
${propertiesDesc}

Requirements:
1. Return ONLY a valid JSON array of objects
2. Each object should have keys matching the property names exactly
3. Generate realistic, diverse data appropriate for each property type
4. For select/multi_select/status properties, use ONLY the options provided
5. For dates, use ISO 8601 format (YYYY-MM-DD) as a STRING, not an object. Example: "2024-03-15"
6. For multi_select, return an array of strings
7. For checkbox, return true or false
8. Make the data varied and realistic
9. IMPORTANT: Date properties MUST be simple strings in YYYY-MM-DD format, NOT objects`;

    if (workspaceContext) {
      prompt += `\n9. Generate data that fits naturally within the workspace context described above`;
    }

    if (parentRecord) {
      prompt += `\n10. **MOST IMPORTANT**: ALL generated records MUST be contextually related and relevant to the parent record described above`;
    }

    if (customConstraints && customConstraints.trim()) {
      const constraintNumber = parentRecord ? 11 : (workspaceContext ? 10 : 9);
      prompt += `\n${constraintNumber}. **REQUIRED CONSTRAINTS**: Generate records that meet these specific requirements: ${customConstraints.trim()}`;
    }

    prompt += `

Example format:
[
  {
    "Title": "Sample Item",
    "Status": "In Progress",
    "Date": "2024-03-15",
    "Tags": ["tag1", "tag2"]
  }
]

CRITICAL: Date values must be simple strings like "2024-03-15", not objects.

Generate ${count} records now:`;

    return prompt;
  }

  private parseResponse(text: string): any[] {
    try {
      // Remove markdown code blocks if present
      let cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      
      return JSON.parse(cleaned);
    } catch (error) {
      throw new Error(`Failed to parse AI response as JSON: ${text.substring(0, 200)}...`);
    }
  }
}
