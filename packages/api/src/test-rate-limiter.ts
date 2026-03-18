/**
 * Test script for Rate Limiter functionality
 * This validates that rate limiting and retry logic work correctly
 */

import { scrapingAggregator } from './scraper/aggregator.js';
import { rateLimitedScraper } from './services/rate-limiter.js';

async function testRateLimiter() {
  console.log('🧪 Testing Rate Limiter functionality...\n');

  // Display initial configuration
  console.log('📋 Initial Configuration:');
  console.log('- Rate Limiter Config:', JSON.stringify(rateLimitedScraper.getConfig(), null, 2));
  console.log('- Rate Limiter Status:', JSON.stringify(rateLimitedScraper.getStatus(), null, 2));
  console.log();

  // Test 1: Basic rate limiting
  console.log('🔬 Test 1: Basic Rate Limiting');
  console.log('Starting 5 mock operations with max 3 concurrent...');
  
  let operationCount = 0;
  let maxConcurrent = 0;
  let currentConcurrent = 0;
  
  const mockOperation = (id: number, delay: number = 1000) => async () => {
    currentConcurrent++;
    maxConcurrent = Math.max(maxConcurrent, currentConcurrent);
    operationCount++;
    
    console.log(`  📍 Operation ${id} started (concurrent: ${currentConcurrent})`);
    
    await new Promise(resolve => setTimeout(resolve, delay));
    
    currentConcurrent--;
    console.log(`  ✅ Operation ${id} completed (concurrent: ${currentConcurrent})`);
    
    return `Result from operation ${id}`;
  };

  const operations = [
    { fn: mockOperation(1, 500), name: 'Mock Operation 1' },
    { fn: mockOperation(2, 500), name: 'Mock Operation 2' },
    { fn: mockOperation(3, 500), name: 'Mock Operation 3' },
    { fn: mockOperation(4, 500), name: 'Mock Operation 4' },
    { fn: mockOperation(5, 500), name: 'Mock Operation 5' },
  ];

  const startTime = Date.now();
  const results = await rateLimitedScraper.executeAll(operations);
  const duration = Date.now() - startTime;

  console.log(`\n📊 Test 1 Results:`);
  console.log(`- Duration: ${duration}ms`);
  console.log(`- Max concurrent observed: ${maxConcurrent} (should be ≤ 3)`);
  console.log(`- Total operations: ${operationCount}`);
  console.log(`- Successful operations: ${results.filter(r => r.result).length}`);
  console.log(`- Failed operations: ${results.filter(r => r.error).length}`);
  console.log();

  // Test 2: Retry logic
  console.log('🔬 Test 2: Retry Logic');
  console.log('Testing operation that fails twice then succeeds...');
  
  let attemptCount = 0;
  const retryOperation = async () => {
    attemptCount++;
    console.log(`  🔄 Retry attempt ${attemptCount}`);
    
    if (attemptCount < 3) {
      throw new Error(`Attempt ${attemptCount} failed (intentional)`);
    }
    
    return `Success on attempt ${attemptCount}`;
  };

  try {
    const retryResult = await rateLimitedScraper.execute(retryOperation, 'Retry Test Operation');
    console.log(`  ✅ Retry test result: ${retryResult}`);
    console.log(`  📊 Total attempts made: ${attemptCount}`);
  } catch (error) {
    console.log(`  ❌ Retry test failed: ${error instanceof Error ? error.message : error}`);
  }
  console.log();

  // Test 3: Failure after max retries
  console.log('🔬 Test 3: Failure After Max Retries');
  console.log('Testing operation that always fails...');
  
  let failureAttempts = 0;
  const alwaysFailOperation = async () => {
    failureAttempts++;
    console.log(`  ❌ Failure attempt ${failureAttempts}`);
    throw new Error(`Always fails (attempt ${failureAttempts})`);
  };

  try {
    await rateLimitedScraper.execute(alwaysFailOperation, 'Always Fail Test Operation');
    console.log(`  ⚠️ Unexpected success!`);
  } catch (error) {
    console.log(`  ✅ Expected failure: ${error instanceof Error ? error.message : error}`);
    console.log(`  📊 Total failure attempts made: ${failureAttempts} (should equal max retries)`);
  }
  console.log();

  // Test 4: Timeout handling
  console.log('🔬 Test 4: Timeout Handling');
  console.log('Testing operation that takes too long...');
  
  // Update config for faster timeout test
  rateLimitedScraper.updateConfig({ timeoutMs: 1000 });
  
  const slowOperation = async () => {
    console.log(`  ⏱️ Starting slow operation...`);
    await new Promise(resolve => setTimeout(resolve, 2000)); // 2 seconds
    return 'Should not reach here';
  };

  try {
    await rateLimitedScraper.execute(slowOperation, 'Timeout Test Operation');
    console.log(`  ⚠️ Unexpected success - timeout didn't work!`);
  } catch (error) {
    console.log(`  ✅ Expected timeout: ${error instanceof Error ? error.message : error}`);
  }

  // Reset timeout
  rateLimitedScraper.updateConfig({ timeoutMs: 30000 });
  console.log();

  // Test 5: Status monitoring
  console.log('🔬 Test 5: Status Monitoring');
  const finalStatus = rateLimitedScraper.getStatus();
  const finalConfig = rateLimitedScraper.getConfig();
  
  console.log('📊 Final Status:', JSON.stringify(finalStatus, null, 2));
  console.log('⚙️ Final Config:', JSON.stringify(finalConfig, null, 2));
  console.log();

  console.log('✅ All Rate Limiter tests completed!');
  console.log();
}

async function testScrapingAggregatorRateLimiting() {
  console.log('🧪 Testing Scraping Aggregator with Rate Limiting...\n');

  // Test with a simple business query
  console.log('🔍 Testing aggregated scraping with rate limiting...');
  console.log('Note: This will attempt real scraping but may not find actual data');
  console.log('The important part is testing the rate limiting behavior.\n');

  try {
    const startTime = Date.now();
    
    // Get initial status
    const initialStatus = scrapingAggregator.getRateLimiterStatus();
    console.log('📊 Initial rate limiter status:', JSON.stringify(initialStatus, null, 2));
    
    // Test with a generic business name
    const result = await scrapingAggregator.quickScrape(
      'Test Pet Grooming Business',
      undefined, // No place ID
      'SW1A' // Test postcode
    );
    
    const duration = Date.now() - startTime;
    const finalStatus = scrapingAggregator.getRateLimiterStatus();
    
    console.log('\n📊 Aggregated Scraping Results:');
    console.log(`- Duration: ${duration}ms`);
    console.log(`- Google Reviews: ${result.googleReviews.length}`);
    console.log(`- Facebook Posts: ${result.facebookPosts.length}`);
    console.log(`- Instagram Posts: ${result.instagramPosts.length}`);
    console.log(`- Media Mentions: ${result.mediaMentions.length}`);
    console.log(`- Successful scrapes: ${result.summary.successfulScrapes}/${result.summary.successfulScrapes + result.summary.failedScrapes}`);
    console.log(`- From cache: ${result.fromCache ? 'Yes' : 'No'}`);
    
    console.log('\n📊 Final rate limiter status:', JSON.stringify(finalStatus, null, 2));
    
    console.log('\n✅ Scraping aggregator rate limiting test completed!');
    
  } catch (error) {
    console.error('❌ Scraping aggregator test failed:', error);
  }
}

// Run the tests
async function runAllTests() {
  try {
    await testRateLimiter();
    console.log('\n' + '='.repeat(60) + '\n');
    await testScrapingAggregatorRateLimiting();
  } catch (error) {
    console.error('🚨 Test suite failed:', error);
    process.exit(1);
  } finally {
    // Cleanup
    rateLimitedScraper.clear();
    scrapingAggregator.clearRateLimiter();
    console.log('\n🧹 Cleanup completed');
    process.exit(0);
  }
}

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Tests interrupted by user');
  rateLimitedScraper.clear();
  scrapingAggregator.clearRateLimiter();
  process.exit(0);
});

// Run tests
console.log('🚀 Starting Rate Limiter Test Suite...\n');
runAllTests();