// Simple cache test without imports
class SimpleCache {
  private cache = new Map<string, any>();
  
  set(key: string, data: any, ttlSeconds: number = 3600): void {
    const entry = {
      data,
      timestamp: Date.now(),
      ttl: ttlSeconds * 1000
    };
    this.cache.set(key, entry);
  }

  get(key: string): any | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    const now = Date.now();
    if (now > entry.timestamp + entry.ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.data;
  }

  generateKey(businessName: string, postcode: string): string {
    const normalizedName = businessName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedPostcode = postcode.toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${normalizedName}_${normalizedPostcode}`;
  }
}

// Test the cache
console.log('🧪 Testing Simple Cache...');

const cache = new SimpleCache();

// Test 1: Basic functionality
console.log('\n📝 Test 1: Basic set/get');
cache.set('test', { message: 'Hello' });
const result = cache.get('test');
console.log(result?.message === 'Hello' ? '✅ PASS' : '❌ FAIL');

// Test 2: Key generation
console.log('\n📝 Test 2: Key generation');
const key = cache.generateKey('Fluffy Paws Grooming', 'SW1A 1AA');
console.log(`Generated key: ${key}`);
console.log(key === 'fluffypawsgrooming_sw1a1aa' ? '✅ PASS' : '❌ FAIL');

// Test 3: TTL expiry
console.log('\n📝 Test 3: TTL expiry');
cache.set('expire-test', { data: 'temp' }, 1); // 1 second TTL

// Should exist immediately
const immediate = cache.get('expire-test');
console.log(immediate?.data === 'temp' ? '✅ PASS (immediate)' : '❌ FAIL (immediate)');

// Wait and test expiry
setTimeout(() => {
  const expired = cache.get('expire-test');
  console.log(expired === null ? '✅ PASS (expired)' : '❌ FAIL (expired)');
  console.log('\n🏁 Cache tests completed!');
}, 1100);

console.log('⏰ Waiting for expiry test...');