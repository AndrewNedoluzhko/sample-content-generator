# Notion Sample Content Generator

Generate realistic sample records for your Notion databases using AI (Google Gemini or OpenAI ChatGPT).

## Features

- 🤖 **AI-Powered Generation**: Uses Gemini or ChatGPT to create realistic sample data
- 📊 **Automatic Schema Detection**: Reads your database structure automatically
- 🎯 **Type-Aware**: Generates appropriate data for each Notion property type
- 💬 **Interactive CLI**: Simple console interface to guide you through the process
- 🆓 **Free Options**: Works with free tier APIs (Gemini recommended)

## Supported Property Types

- Title
- Rich Text
- Number
- Select
- Multi-select
- Date
- Checkbox
- URL
- Email
- Phone Number
- Status

## Prerequisites

1. **Node.js** (v16 or higher)
2. **Notion Integration** with access to your database
3. **AI API Key** (either Gemini or OpenAI)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Get Your API Keys

#### Notion Integration Token

1. Go to [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Click "+ New integration"
3. Give it a name and select your workspace
4. Copy the "Internal Integration Token"
5. Go to your database in Notion → Click "..." → Add connections → Select your integration

#### Gemini API Key (Recommended - Free Tier Available)

1. Go to [https://makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)
2. Click "Create API Key"
3. Copy the key

#### OpenAI API Key (Alternative)

1. Go to [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Click "Create new secret key"
3. Copy the key
4. Note: Requires payment setup, but gpt-3.5-turbo is inexpensive

### 3. Configure Environment (Optional)

Copy `.env.example` to `.env` and add your keys to avoid entering them each time:

```bash
cp .env.example .env
```

Edit `.env`:
```
NOTION_API_KEY=your_notion_integration_token
GEMINI_API_KEY=your_gemini_api_key
OPENAI_API_KEY=your_openai_api_key
```

## Usage

### Run the Application

```bash
npm run dev
```

Or build and run:

```bash
npm run build
npm start
```

### Follow the Prompts

1. Enter your Notion integration token
2. Enter your database ID or paste the database URL
3. Specify how many records to generate (1-100)
4. Choose AI provider (Gemini or ChatGPT)
5. Enter the appropriate API key
6. Review the database structure
7. Confirm to start generation

### Getting Database ID

**Option 1: From URL**
- Open your database in Notion
- Copy the URL (e.g., `https://www.notion.so/myworkspace/a8aec43384f447ed84390e8e42c2e089?v=...`)
- Use the entire URL or just the ID part: `a8aec43384f447ed84390e8e42c2e089`

**Option 2: Copy Link**
- Right-click your database
- Select "Copy link"
- Paste the entire URL

## Example

```
🚀 Notion Sample Content Generator

✔ Enter your Notion integration token: secret_***************
✔ Enter Notion database ID or URL: a8aec43384f447ed84390e8e42c2e089
✔ How many sample records to generate? 10
✔ Select AI provider: Google Gemini (Free tier)
✔ Enter your Gemini API key: AIza***************

🔍 Fetching database structure...

📋 Database Properties:
   • Name (title)
   • Status (status)
   • Priority (select)
   • Tags (multi_select)
   • Due Date (date)
   • Description (rich_text)

📊 Database: Project Tasks
📝 Properties: 6
🔢 Records to generate: 10
🤖 AI Provider: GEMINI

✔ Proceed with generation? yes

🤖 Generating sample data using AI...
✓ Generated 10 records

📝 Inserting records into Notion...

⏳ Progress: 10/10 (100%)

✅ Successfully created 10 sample records in Notion!
```

## Project Structure

```
src/
├── index.ts          # Main entry point
├── cli.ts            # Console interface
├── notionHandler.ts  # Notion API integration
└── aiGenerator.ts    # AI providers (Gemini & ChatGPT)
```

## Troubleshooting

### "Failed to fetch database"
- Verify your Notion integration token
- Make sure the integration is connected to the database
- Check that the database ID is correct

### "Gemini/ChatGPT API error"
- Verify your API key is correct
- Check you haven't exceeded rate limits
- For Gemini: Ensure you're in a supported region

### Invalid property values
- The AI generates data based on your schema
- For select/multi-select, ensure options exist in your database
- Some properties may be skipped if incompatible

## Cost Considerations

### Gemini (Recommended)
- **Free tier**: 60 requests per minute
- Perfect for this use case
- No credit card required

### ChatGPT (gpt-3.5-turbo)
- ~$0.001 per generation (10 records)
- Very affordable but requires payment setup
- More consistent output format

## License

MIT

## Contributing

Issues and pull requests welcome!
