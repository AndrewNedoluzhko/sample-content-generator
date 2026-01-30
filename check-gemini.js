const axios = require('axios');

async function checkGeminiKey() {
  const apiKey = process.argv[2];
  
  if (!apiKey) {
    console.log('Usage: node check-gemini.js YOUR_GEMINI_API_KEY');
    process.exit(1);
  }

  console.log('Testing Gemini API key validity...\n');
  
  // Try to list models using REST API
  try {
    console.log('Attempting to list available models...');
    const response = await axios.get(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
    );
    
    console.log('✅ API Key is VALID!\n');
    console.log('Available models:');
    response.data.models.forEach(model => {
      console.log(`- ${model.name} (${model.displayName})`);
      if (model.supportedGenerationMethods) {
        console.log(`  Supported methods: ${model.supportedGenerationMethods.join(', ')}`);
      }
    });
    
    // Find a model that supports generateContent
    const contentModel = response.data.models.find(m => 
      m.supportedGenerationMethods && 
      m.supportedGenerationMethods.includes('generateContent')
    );
    
    if (contentModel) {
      console.log(`\n✅ Recommended model to use: ${contentModel.name}`);
      
      // Test generation
      console.log('\nTesting content generation...');
      const testResponse = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/${contentModel.name}:generateContent?key=${apiKey}`,
        {
          contents: [{
            parts: [{
              text: 'Say hello in 5 words or less'
            }]
          }]
        }
      );
      
      const text = testResponse.data.candidates[0].content.parts[0].text;
      console.log(`✅ Generation test successful!`);
      console.log(`Response: ${text}`);
      console.log(`\n🎯 Use this model in your app: ${contentModel.name}`);
    }
    
  } catch (error) {
    if (error.response) {
      console.error('❌ API Key Error:');
      console.error(`Status: ${error.response.status}`);
      console.error(`Message: ${error.response.data.error?.message || error.message}`);
      
      if (error.response.status === 400) {
        console.error('\n⚠️  Your API key appears to be invalid or disabled.');
        console.error('Please check:');
        console.error('1. The API key is correct');
        console.error('2. The Generative Language API is enabled in your Google Cloud project');
        console.error('3. Visit: https://makersuite.google.com/app/apikey');
      }
    } else {
      console.error('❌ Error:', error.message);
    }
  }
}

checkGeminiKey();
