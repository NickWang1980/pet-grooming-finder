import { InMemoryCache } from './cache.js';

/**
 * Simple test suite for the InMemoryCache
 * This validates the core functionality of the cache service
 */
async function runCacheTests() {
  console.log('🧪 Starting InMemoryCache tests...\n');

  // Test 1: Basic set and get
  console.log('📝 Test 1: Basic set and get');
  const cache = new InMemoryCache(60); // 1 minute TTL for tests
  
  cache.set('test-key', { message: 'Hello World' });
  const result = cache.get('test-key');
  
  if (result && result.message === 'Hello World') {
    console.log('✅ Test 1 PASSED: Basic set/get works');
  } else {
    console.log('❌ Test 1 FAILED: Expected { message: "Hello World" }, got:', result);
  }

  // Test 2: Cache key generation
  console.log('\n📝 Test 2: Cache key generation');
  const businessName = "Fluffy Paws Grooming & Spa";
  const postcode = "SW1A 1AA";
  const expectedKey = "fluffypawsgroomingspa_sw1a1aa";
  const actualKey = cache.generateKey(businessName, postcode);
  
  if (actualKey === expectedKey) {
    console.log('✅ Test 2 PASSED: Key generation normalizes correctly');
  } else {
    console.log(`❌ Test 2 FAILED: Expected "${expectedKey}", got "${actualKey}"`);
  }

  // Test 3: Business caching methods
  console.log('\n📝 Test 3: Business caching methods');
  const businessData = {
    name: "Test Groomer",
    reviews: [{ id: '1', text: 'Great service!' }]
  };
  
  cache.cacheBusinessResult(businessName, postcode, businessData);
  const cachedBusiness = cache.getCachedBusinessResult(businessName, postcode);
  
  if (cachedBusiness && cachedBusiness.name === "Test Groomer") {
    console.log('✅ Test 3 PASSED: Business caching methods work');
  } else {
    console.log('❌ Test 3 FAILED: Business caching failed:', cachedBusiness);
  }

  // Test 4: Cache expiry with short TTL
  console.log('\n📝 Test 4: Cache expiry (short TTL)');
  cache.set('expiry-test', { data: 'temporary' }, 0.1); // 0.1 seconds
  
  // Should exist immediately
  const immediateResult = cache.get('expiry-test');
  if (immediateResult && immediateResult.data === 'temporary') {
    console.log('✅ Test 4a PASSED: Item exists immediately after set');
  } else {
    console.log('❌ Test 4a FAILED: Item should exist immediately');
  }

  // Wait for expiry
  await new Promise(resolve => setTimeout(resolve, 150)); // 150ms
  
  const expiredResult = cache.get('expiry-test');
  if (expiredResult === null) {
    console.log('✅ Test 4b PASSED: Item expires correctly');
  } else {
    console.log('❌ Test 4b FAILED: Item should have expired:', expiredResult);
  }

  // Test 5: Cache statistics
  console.log('\n📝 Test 5: Cache statistics');
  cache.clear(); // Start fresh
  cache.set('stat1', { data: 1 });
  cache.set('stat2', { data: 2 });
  cache.set('expired', { data: 3 }, 0.01); // Expire immediately
  
  await new Promise(resolve => setTimeout(resolve, 50)); // Wait for expiry
  
  const stats = cache.getStats();
  if (stats.totalItems >= 2 && stats.expiredItems >= 1) {
    console.log('✅ Test 5 PASSED: Statistics are tracked correctly');
    console.log(`   Total: ${stats.totalItems}, Valid: ${stats.validItems}, Expired: ${stats.expiredItems}`);
  } else {
    console.log('❌ Test 5 FAILED: Statistics incorrect:', stats);
  }

  // Test 6: Cache cleanup
  console.log('\n📝 Test 6: Cache cleanup');
  const removedCount = cache.cleanup();
  const postCleanupStats = cache.getStats();
  
  if (postCleanupStats.expiredItems === 0) {
    console.log(`✅ Test 6 PASSED: Cleanup removed ${removedCount} expired items`);
  } else {
    console.log('❌ Test 6 FAILED: Cleanup should remove all expired items');
  }

  // Test 7: Cache has method
  console.log('\n📝 Test 7: Cache has method');
  cache.set('has-test', { exists: true });
  
  if (cache.has('has-test') && !cache.has('does-not-exist')) {
    console.log('✅ Test 7 PASSED: has() method works correctly');
  } else {
    console.log('❌ Test 7 FAILED: has() method incorrect results');
  }

  // Test 8: Cache delete method
  console.log('\n📝 Test 8: Cache delete method');
  cache.set('delete-test', { willBeDeleted: true });
  const beforeDelete = cache.has('delete-test');
  const deleted = cache.delete('delete-test');
  const afterDelete = cache.has('delete-test');
  
  if (beforeDelete && deleted && !afterDelete) {
    console.log('✅ Test 8 PASSED: delete() method works correctly');
  } else {
    console.log('❌ Test 8 FAILED: delete() method failed', { beforeDelete, deleted, afterDelete });
  }

  // Stop cleanup timer
  cache.stopCleanupTimer();
  
  console.log('\n🏁 Cache tests completed!');
  console.log(`📊 Final cache stats:`, cache.getStats());
}

// Auto-run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runCacheTests().catch(console.error);
}

export { runCacheTests };