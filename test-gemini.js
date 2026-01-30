const { GoogleGenerativeAI } = require('@google/generative-ai');

async function testGemini() {
  const apiKey = process.argv[2];
  
  if (!apiKey) {
    console.log('Usage: node test-gemini.js YOUR_GEMINI_API_KEY');
    process.exit(1);
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  
  console.log('Testing Gemini API...\n');
  
  // Try to list available models
  try {
    console.log('Attempting to list models...');
    const models = await genAI.listModels();
    console.log('\nAvailable models:');
    for await (const model of models) {
      console.log(`- ${model.name}`);
    }
  } catch (error) {
    console.error('Error listing models:', error.message);
  }
  
  // Try different model names
  const modelsToTry = [
    'gemini-pro',
    'gemini-1.5-pro',
    'gemini-1.5-flash',
    'models/gemini-pro',
    'models/gemini-1.5-pro',
    'models/gemini-1.5-flash'
  ];
  
  console.log('\n\nTrying different model names...\n');
  
  for (const modelName of modelsToTry) {
    try {
      console.log(`Testing: ${modelName}...`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent('Say hello');
      const response = await result.response;
      console.log(`✅ SUCCESS with ${modelName}`);
      console.log(`Response: ${response.text().substring(0, 50)}...\n`);
      break;
    } catch (error) {
      console.log(`❌ Failed: ${error.message}\n`);
    }
  }
}

testGemini();
