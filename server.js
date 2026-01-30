import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { NotionHandler } from './dist/notionHandler.js';
import { GeminiProvider } from './dist/aiGenerator.js';
import { ContextManager } from './dist/contextManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(express.static(path.join(__dirname, 'web')));

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', version: '1.0.0' });
});

// Test Notion connection
app.post('/api/test-connection', async (req, res) => {
    try {
        const { notionApiKey } = req.body;

        if (!notionApiKey) {
            return res.status(400).json({ error: 'Notion API key is required' });
        }

        const notionHandler = new NotionHandler(notionApiKey);
        
        // Test connection by making a simple API call
        try {
            await notionHandler.client.search({
                page_size: 1
            });
        } catch (error) {
            throw new Error(`Notion API connection failed: ${error.message}`);
        }

        res.json({ success: true, message: 'Connected to Notion API successfully' });
    } catch (error) {
        console.error('Error testing connection:', error);
        res.status(500).json({ error: error.message || 'Failed to connect to Notion API' });
    }
});

// Fetch database structure
app.post('/api/database-structure', async (req, res) => {
    try {
        const { notionApiKey, databaseId } = req.body;

        if (!notionApiKey || !databaseId) {
            return res.status(400).json({ error: 'Notion API key and database ID are required' });
        }

        const notionHandler = new NotionHandler(notionApiKey);
        const dbId = notionHandler.extractDatabaseId(databaseId);
        const structure = await notionHandler.getDatabaseStructure(dbId);

        res.json(structure);
    } catch (error) {
        console.error('Error fetching database structure:', error);
        res.status(500).json({ error: error.message || 'Failed to fetch database structure' });
    }
});

// Build workspace context
app.post('/api/build-context', async (req, res) => {
    try {
        const { notionApiKey, databaseIds, workspaceName } = req.body;

        if (!notionApiKey || !databaseIds || !Array.isArray(databaseIds)) {
            return res.status(400).json({ error: 'Notion API key and database IDs array are required' });
        }

        const notionHandler = new NotionHandler(notionApiKey);
        const contextManager = new ContextManager(notionHandler);

        const context = await contextManager.buildContext(databaseIds, workspaceName);
        const summary = contextManager.generateContextSummary(context);

        res.json({
            success: true,
            summary: summary,
            databaseCount: context.databases.length
        });
    } catch (error) {
        console.error('Error building context:', error);
        res.status(500).json({ error: error.message || 'Failed to build workspace context' });
    }
});

// Generate sample records using AI
app.post('/api/generate', async (req, res) => {
    try {
        const { 
            geminiApiKey, 
            databaseStructure, 
            recordCount, 
            contextSummary, 
            parentRecordId,
            customConstraints,
            notionApiKey
        } = req.body;

        if (!geminiApiKey || !databaseStructure || !recordCount) {
            return res.status(400).json({ error: 'Gemini API key, database structure, and record count are required' });
        }

        const geminiProvider = new GeminiProvider(geminiApiKey);

        // Fetch parent record if provided
        let parentRecord = null;
        if (parentRecordId && parentRecordId.trim()) {
            const notionHandler = new NotionHandler(notionApiKey);
            const pageId = notionHandler.extractPageId(parentRecordId);
            parentRecord = await notionHandler.getPage(pageId);
        }

        const records = await geminiProvider.generateRecords(
            databaseStructure,
            recordCount,
            contextSummary,
            parentRecord,
            customConstraints
        );

        res.json(records);
    } catch (error) {
        console.error('Error generating records:', error);
        res.status(500).json({ error: error.message || 'Failed to generate records' });
    }
});

// Insert records into Notion
app.post('/api/insert', async (req, res) => {
    try {
        const { 
            notionApiKey, 
            databaseId, 
            databaseStructure,
            records,
            parentRecordId
        } = req.body;

        if (!notionApiKey || !databaseId || !records || !Array.isArray(records)) {
            return res.status(400).json({ error: 'Notion API key, database ID, and records array are required' });
        }

        const notionHandler = new NotionHandler(notionApiKey);
        const dbId = notionHandler.extractDatabaseId(databaseId);

        // Fetch parent record and determine relation property if provided
        let parentRecord = null;
        let parentDatabaseId = null;
        let relationProperty = null;

        if (parentRecordId && parentRecordId.trim()) {
            const pageId = notionHandler.extractPageId(parentRecordId);
            parentRecord = await notionHandler.getPage(pageId);
            parentDatabaseId = await notionHandler.getPageDatabaseId(pageId);

            if (parentDatabaseId) {
                relationProperty = notionHandler.findRelationToDatabase(
                    databaseStructure.properties,
                    parentDatabaseId
                );
            }
        }

        let insertedCount = 0;

        for (const record of records) {
            // Format properties according to Notion API requirements
            const formattedProperties = {};

            for (const property of databaseStructure.properties) {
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
            await notionHandler.createPage(dbId, formattedProperties);
            insertedCount++;

            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 300));
        }

        res.json({
            success: true,
            insertedCount: insertedCount,
            message: `Successfully inserted ${insertedCount} record(s)`
        });
    } catch (error) {
        console.error('Error inserting records:', error);
        res.status(500).json({ error: error.message || 'Failed to insert records' });
    }
});

// Serve web UI
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'web', 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 Notion Sample Content Generator Web Server`);
    console.log(`📍 Server running at: http://localhost:${PORT}`);
    console.log(`🌐 Open your browser and navigate to the URL above\n`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    process.exit(0);
});
