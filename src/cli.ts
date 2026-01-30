import prompts from 'prompts';
import * as dotenv from 'dotenv';

dotenv.config();

export interface UserInputs {
  databaseId: string;
  recordCount: number;
  setupContext: boolean;
  contextDatabases?: string[];
  workspaceName?: string;
  parentRecordId?: string;
  customConstraints?: string;
}

export async function collectUserInputs(): Promise<UserInputs> {
  console.log('\n🚀 Notion Sample Content Generator\n');
  console.log('📝 Using Google Gemini (Free tier) for AI generation\n');

  const questions: prompts.PromptObject[] = [
    {
      type: 'confirm',
      name: 'setupContext',
      message: 'Do you want to set up workspace context for better data generation?',
      initial: false
    },
    {
      type: (prev) => prev ? 'text' : null,
      name: 'workspaceName',
      message: 'What is your workspace name/purpose? (e.g., "Project Management", "Marketing CRM"):',
      initial: ''
    },
    {
      type: (prev, values) => values.setupContext ? 'list' : null,
      name: 'contextDatabases',
      message: 'Enter database URLs/IDs to analyze (comma-separated):',
      separator: ',',
      validate: (value: string[]) => value && value.length > 0 ? true : 'At least one database is required for context'
    },
    {
      type: 'text',
      name: 'databaseId',
      message: 'Enter target database ID or URL (where to generate records):',
      validate: (value: string) => value.length > 0 ? true : 'Database ID/URL is required'
    },
    {
      type: 'text',
      name: 'parentRecordId',
      message: 'Enter parent record ID or URL (optional - to relate generated records):',
      initial: ''
    },
    {
      type: 'text',
      name: 'customConstraints',
      message: 'Enter custom constraints (optional - e.g., "Status: In Progress", "Priority: High"):',
      initial: ''
    },
    {
      type: 'number',
      name: 'recordCount',
      message: 'How many sample records to generate?',
      initial: 5,
      min: 1,
      max: 100,
      validate: (value: number) => value > 0 && value <= 100 ? true : 'Enter a number between 1 and 100'
    }
  ];

  const answers = await prompts(questions, {
    onCancel: () => {
      console.log('\n❌ Operation cancelled');
      process.exit(0);
    }
  });

  return {
    databaseId: answers.databaseId,
    recordCount: answers.recordCount,
    setupContext: answers.setupContext,
    contextDatabases: answers.contextDatabases,
    workspaceName: answers.workspaceName,
    parentRecordId: answers.parentRecordId,
    customConstraints: answers.customConstraints
  };
}

export async function confirmGeneration(
  databaseTitle: string,
  propertyCount: number,
  recordCount: number
): Promise<boolean> {
  console.log(`\n📊 Database: ${databaseTitle}`);
  console.log(`📝 Properties: ${propertyCount}`);
  console.log(`🔢 Records to generate: ${recordCount}`);
  console.log(`🤖 AI Provider: Google Gemini\n`);

  const { confirmed } = await prompts({
    type: 'confirm',
    name: 'confirmed',
    message: 'Proceed with generation?',
    initial: true
  });

  return confirmed;
}

export function displayProgress(current: number, total: number): void {
  const percentage = Math.round((current / total) * 100);
  process.stdout.write(`\r⏳ Progress: ${current}/${total} (${percentage}%)`);
}

export function displaySuccess(count: number): void {
  console.log(`\n\n✅ Successfully created ${count} sample records in Notion!\n`);
}

export function displayError(error: string): void {
  console.error(`\n❌ Error: ${error}\n`);
}
