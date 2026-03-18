// Simple test script to test the search API
import { spawn } from 'child_process';
import { setTimeout } from 'timers/promises';

let serverProcess = null;

async function startServer() {
  console.log('🚀 Starting API server...');
  
  serverProcess = spawn('npm', ['run', 'dev:api'], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe']
  });

  serverProcess.stdout.on('data', (data) => {
    console.log('Server:', data.toString());
  });

  serverProcess.stderr.on('data', (data) => {
    console.log('Server Error:', data.toString());
  });

  // Wait for server to start
  await setTimeout(5000);
}

async function testSearch() {
  try {
    console.log('🔍 Testing search endpoint...');
    
    const response = await fetch('http://localhost:3001/api/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        postcode: 'M1 1AA',
        query: '',
        radius: 5000
      })
    });

    if (response.ok) {
      const result = await response.json();
      console.log('✅ Search successful:', {
        success: result.success,
        businessCount: result.data?.businesses?.length || 0,
        center: result.data?.searchCenter
      });
      
      if (result.data?.businesses?.length > 0) {
        console.log('First business:', result.data.businesses[0]);
      }
    } else {
      console.log('❌ Search failed:', response.status, await response.text());
    }
  } catch (error) {
    console.error('❌ Error testing search:', error.message);
  }
}

async function testHealthCheck() {
  try {
    console.log('🏥 Testing health check...');
    
    const response = await fetch('http://localhost:3001/api/health');
    
    if (response.ok) {
      const result = await response.json();
      console.log('✅ Health check passed:', result);
    } else {
      console.log('❌ Health check failed:', response.status);
    }
  } catch (error) {
    console.error('❌ Error testing health check:', error.message);
  }
}

async function runTests() {
  try {
    await startServer();
    await testHealthCheck();
    await testSearch();
  } finally {
    console.log('🛑 Stopping server...');
    if (serverProcess) {
      serverProcess.kill('SIGINT');
    }
    process.exit(0);
  }
}

runTests().catch(console.error);