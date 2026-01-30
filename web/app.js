// API Configuration
const API_BASE_URL = 'http://localhost:3000/api';

// DOM Elements
let form;
let progressSection;
let resultsSection;
let errorSection;
let submitBtn;
let contextOptions;

// Progress tracking
let currentProgress = {
    connecting: 'pending',
    fetchingDatabase: 'pending',
    buildingContext: 'pending',
    generating: 'pending',
    inserting: 'pending'
};

// Initialize event listeners
document.addEventListener('DOMContentLoaded', () => {
    // Initialize DOM elements
    form = document.getElementById('generatorForm');
    progressSection = document.getElementById('progressSection');
    resultsSection = document.getElementById('resultsSection');
    errorSection = document.getElementById('errorSection');
    submitBtn = document.getElementById('submitBtn');
    contextOptions = document.getElementById('contextOptions');
    
    initializeForm();
});

function initializeForm() {
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await handleFormSubmit();
    });

    // Show/hide context options
    document.getElementById('setupContext').addEventListener('change', (e) => {
        contextOptions.style.display = e.target.checked ? 'block' : 'none';
    });
}

async function handleFormSubmit() {
    // Validate form
    const formData = getFormData();
    if (!validateFormData(formData)) {
        return;
    }

    // Reset UI
    resetProgress();
    showProgress();
    hideResults();
    hideError();
    setButtonLoading(true);

    try {
        // Step 1: Connect to Notion API
        updateProgress('connecting', 'active');
        await testConnection(formData.notionApiKey);
        updateProgress('connecting', 'success');
        
        // Step 2: Fetch target database structure
        updateProgress('fetchingDatabase', 'active');
        const dbStructure = await fetchDatabaseStructure({
            notionApiKey: formData.notionApiKey,
            databaseId: formData.databaseId
        });
        updateProgress('fetchingDatabase', 'success');
        updateProgressDetails(`Database: ${dbStructure.title} with ${dbStructure.properties.length} properties`);
        
        // Step 3: Build context if requested
        let contextSummary = null;
        if (formData.setupContext && formData.contextDatabases) {
            document.getElementById('contextProgress').style.display = 'flex';
            updateProgress('buildingContext', 'active');
            
            const contextData = await buildContext({
                notionApiKey: formData.notionApiKey,
                databaseIds: formData.contextDatabases,
                workspaceName: formData.workspaceName
            });
            contextSummary = contextData.summary;
            updateProgress('buildingContext', 'success');
            updateProgressDetails(`Analyzed ${contextData.databaseCount} database(s) for context`);
        }
        
        // Step 4: Generate sample data
        updateProgress('generating', 'active');
        const generatedRecords = await generateRecords({
            geminiApiKey: formData.geminiApiKey,
            databaseStructure: dbStructure,
            recordCount: formData.recordCount,
            contextSummary: contextSummary,
            parentRecordId: formData.parentRecordId,
            customConstraints: formData.customConstraints,
            notionApiKey: formData.notionApiKey
        });
        updateProgress('generating', 'success');
        updateProgressDetails(`Generated ${generatedRecords.length} records`);
        
        // Step 5: Insert records
        updateProgress('inserting', 'active');
        const result = await insertRecords({
            notionApiKey: formData.notionApiKey,
            databaseId: formData.databaseId,
            databaseStructure: dbStructure,
            records: generatedRecords,
            parentRecordId: formData.parentRecordId
        });
        updateProgress('inserting', 'success');
        
        // Show results
        displayResults(result, dbStructure);
        
    } catch (error) {
        handleError(error);
    } finally {
        setButtonLoading(false);
    }
}

function getFormData() {
    const formElement = document.getElementById('generatorForm');
    const formDataObj = new FormData(formElement);
    
    // Parse context databases
    let contextDatabases = null;
    const contextDbsValue = formDataObj.get('contextDatabases');
    if (contextDbsValue && contextDbsValue.trim()) {
        contextDatabases = contextDbsValue
            .split(/[\n,]/)
            .map(id => id.trim())
            .filter(id => id.length > 0);
    }
    
    return {
        setupContext: document.getElementById('setupContext').checked,
        workspaceName: formDataObj.get('workspaceName'),
        contextDatabases: contextDatabases,
        databaseId: formDataObj.get('databaseId'),
        parentRecordId: formDataObj.get('parentRecordId'),
        customConstraints: formDataObj.get('customConstraints'),
        recordCount: parseInt(formDataObj.get('recordCount')),
        notionApiKey: formDataObj.get('notionApiKey'),
        geminiApiKey: formDataObj.get('geminiApiKey')
    };
}

function validateFormData(data) {
    if (!data.databaseId || data.databaseId.trim().length === 0) {
        showError('Please provide a target database ID or URL.');
        return false;
    }

    if (!data.recordCount || data.recordCount < 1 || data.recordCount > 100) {
        showError('Record count must be between 1 and 100.');
        return false;
    }

    if (!data.notionApiKey || data.notionApiKey.trim().length < 10) {
        showError('Please provide a valid Notion API key.');
        return false;
    }

    if (!data.geminiApiKey || data.geminiApiKey.trim().length < 10) {
        showError('Please provide a valid Gemini API key.');
        return false;
    }

    if (data.setupContext && (!data.contextDatabases || data.contextDatabases.length === 0)) {
        showError('Please provide at least one context database ID or disable workspace context.');
        return false;
    }

    return true;
}

// API calls
async function testConnection(apiKey) {
    const response = await fetch(`${API_BASE_URL}/test-connection`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notionApiKey: apiKey })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to connect to Notion API');
    }

    return await response.json();
}

async function fetchDatabaseStructure(config) {
    const response = await fetch(`${API_BASE_URL}/database-structure`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(config)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to fetch database structure');
    }

    return await response.json();
}

async function buildContext(config) {
    const response = await fetch(`${API_BASE_URL}/build-context`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(config)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to build workspace context');
    }

    return await response.json();
}

async function generateRecords(config) {
    const response = await fetch(`${API_BASE_URL}/generate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(config)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to generate records');
    }

    return await response.json();
}

async function insertRecords(config) {
    const response = await fetch(`${API_BASE_URL}/insert`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(config)
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to insert records');
    }

    return await response.json();
}

// Progress management
function resetProgress() {
    currentProgress = {
        connecting: 'pending',
        fetchingDatabase: 'pending',
        buildingContext: 'pending',
        generating: 'pending',
        inserting: 'pending'
    };
    
    document.querySelectorAll('.progress-status').forEach(status => {
        status.className = 'progress-status status-pending';
        status.textContent = '○';
    });

    const details = document.getElementById('progressDetails');
    if (details) {
        details.innerHTML = '';
    }

    document.getElementById('contextProgress').style.display = 'none';
}

function updateProgress(step, status) {
    currentProgress[step] = status;
    
    const statusElement = document.getElementById(`status-${step}`);
    if (statusElement) {
        statusElement.className = `progress-status status-${status}`;
        
        if (status === 'active') {
            statusElement.textContent = '⟳';
        } else if (status === 'success') {
            statusElement.textContent = '✓';
        } else if (status === 'error') {
            statusElement.textContent = '✗';
        } else {
            statusElement.textContent = '○';
        }
    }
}

function updateProgressDetails(message) {
    const details = document.getElementById('progressDetails');
    if (details) {
        const timestamp = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.textContent = `[${timestamp}] ${message}`;
        details.appendChild(entry);
    }
}

function showProgress() {
    progressSection.style.display = 'block';
    progressSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideProgress() {
    progressSection.style.display = 'none';
}

// Results management
function displayResults(result, dbStructure) {
    const resultMessage = document.getElementById('resultMessage');
    const summaryBox = document.getElementById('summaryBox');

    resultMessage.textContent = `Successfully generated and inserted ${result.insertedCount} record(s) into "${dbStructure.title}"`;

    summaryBox.innerHTML = `
        <h4>Summary</h4>
        <div class="summary-grid">
            <div class="summary-item">
                <span class="summary-value">${result.insertedCount}</span>
                <span class="summary-label">Records Created</span>
            </div>
            <div class="summary-item">
                <span class="summary-value">${dbStructure.properties.length}</span>
                <span class="summary-label">Properties</span>
            </div>
            <div class="summary-item">
                <span class="summary-value">${dbStructure.title}</span>
                <span class="summary-label">Database</span>
            </div>
        </div>
    `;

    showResults();
}

function showResults() {
    resultsSection.style.display = 'block';
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideResults() {
    resultsSection.style.display = 'none';
}

// Error management
function handleError(error) {
    console.error('Error:', error);
    
    const errorMessage = document.getElementById('errorMessage');
    errorMessage.textContent = error.message || 'An unexpected error occurred. Please try again.';

    // Find the first active or pending step and mark it as error
    const steps = ['connecting', 'fetchingDatabase', 'buildingContext', 'generating', 'inserting'];
    let errorStepFound = false;
    
    for (const step of steps) {
        if (currentProgress[step] === 'active') {
            updateProgress(step, 'error');
            errorStepFound = true;
        } else if (errorStepFound || currentProgress[step] === 'pending') {
            updateProgress(step, 'pending');
        }
    }

    hideResults();
    showError();
}

function showError() {
    errorSection.style.display = 'block';
    errorSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideError() {
    errorSection.style.display = 'none';
}

function setButtonLoading(isLoading) {
    const spinner = submitBtn.querySelector('.spinner');
    const buttonText = submitBtn.querySelector('span:last-child');

    if (isLoading) {
        submitBtn.disabled = true;
        spinner.style.display = 'block';
        buttonText.textContent = 'Generating...';
    } else {
        submitBtn.disabled = false;
        spinner.style.display = 'none';
        buttonText.textContent = 'Generate Sample Records';
    }
}

function resetForm() {
    hideResults();
    hideError();
    hideProgress();
    
    form.reset();
    contextOptions.style.display = 'none';
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Export for use in HTML
window.resetForm = resetForm;
