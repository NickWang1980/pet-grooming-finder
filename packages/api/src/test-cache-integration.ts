/**
 * Integration test for cache functionality
 * This demonstrates how the cache integrates with the scraping aggregator
 */

// Mock the scraper modules to avoid actual web scraping during tests
const mockScrapers = {
  googleReviewsScraper: {
    scrapeReviews: async (placeId: string, limit: number) => {
      console.log(`🔍 Mock: Scraping ${limit} Google reviews for ${placeId}`);
      return [
        {
          id: 'review-1',
          author: 'John Doe',
          rating: 5,
          text: 'Excellent service!',
          timestamp: new Date()
        }
      ];
    }
  },
  
  facebookScraper: {
    scrapeFacebookPosts: async ({ businessName }: { businessName: string }) => {
      console.log(`📘 Mock: Scraping Facebook posts for ${businessName}`);
      return [
        {
          id: 'post-1',
          text: 'Latest grooming techniques!',
          timestamp: new Date(),
          likes: 25,
          comments: 5,
          shares: 2
        }
      ];
    }
  },
  
  instagramScraper: {
    scrapeInstagramPosts: async ({ businessName }: { businessName: string }) => {
      console.log(`📸 Mock: Scraping Instagram posts for ${businessName}`);
      return [
        {
          id: 'insta-1',
          imageUrl: 'https://example.com/image.jpg',
          caption: 'Beautiful dog after grooming!',
          timestamp: new Date(),
          likes: 50,
          comments: 10
        }
      ];
    }
  },
  
  mediaScraper: {
    scrapeMediaMentions: async ({ businessName, location }: { businessName: string, location?: string }) => {
      console.log(`🌐 Mock: Scraping media mentions for ${businessName} in ${location || 'unknown location'}`);
      return [
        {
          id: 'mention-1',
          source: 'Yelp',
          title: 'Top Pet Groomers in London',
          snippet: 'Highly rated grooming service...',
          url: 'https://example.com/review',
          timestamp: new Date(),
          domain: 'yelp.com'
        }
      ];
    }
  }
};

// Simple cache implementation for testing
class TestCache {
  private cache = new Map<string, any>();
  
  generateKey(businessName: string, postcode: string): string {
    const normalizedName = businessName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedPostcode = postcode.toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${normalizedName}_${normalizedPostcode}`;
  }
  
  set(key: string, data: any, ttlSeconds: number = 3600): void {
    const entry = {
      data,
      timestamp: Date.now(),
      ttl: ttlSeconds * 1000
    };
    this.cache.set(key, entry);
    console.log(`💾 Cache SET: ${key} (TTL: ${ttlSeconds}s)`);
  }
  
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      console.log(`🔍 Cache MISS: ${key}`);
      return null;
    }
    
    const now = Date.now();
    const expiryTime = entry.timestamp + entry.ttl;
    
    if (now > expiryTime) {
      console.log(`⏰ Cache EXPIRED: ${key}`);
      this.cache.delete(key);
      return null;
    }
    
    console.log(`🎯 Cache HIT: ${key}`);
    return entry.data as T;
  }
  
  cacheBusinessResult<T>(businessName: string, postcode: string, data: T, ttlSeconds?: number): void {
    const key = this.generateKey(businessName, postcode);
    this.set(key, data, ttlSeconds);
  }
  
  getCachedBusinessResult<T>(businessName: string, postcode: string): T | null {
    const key = this.generateKey(businessName, postcode);
    return this.get<T>(key);
  }
  
  getStats() {
    return {
      totalItems: this.cache.size,
      validItems: this.cache.size, // Simplified for test
      memoryUsage: '1 KB'
    };
  }
}

// Simple aggregator for testing
class TestAggregator {
  private cache = new TestCache();
  
  async scrapeAllSources(params: {
    business: { name: string; address: string; placeId?: string };
    postcode?: string;
    bypassCache?: boolean;
  }) {
    console.log(`🚀 Starting aggregated scraping for: ${params.business.name}`);
    const startTime = Date.now();
    
    // Check cache first
    if (params.postcode && !params.bypassCache) {
      const cachedResult = this.cache.getCachedBusinessResult(
        params.business.name,
        params.postcode
      );
      
      if (cachedResult) {
        console.log(`🎯 Serving cached result for ${params.business.name} in ${params.postcode}`);
        return {
          ...cachedResult,
          fromCache: true
        };
      }
    }
    
    console.log(`⚡ No cache hit, performing fresh scraping`);
    
    // Simulate scraping (using mock scrapers)
    const [googleReviews, facebookPosts, instagramPosts, mediaMentions] = await Promise.all([
      mockScrapers.googleReviewsScraper.scrapeReviews(params.business.placeId || 'test-place-id', 5),
      mockScrapers.facebookScraper.scrapeFacebookPosts({ businessName: params.business.name }),
      mockScrapers.instagramScraper.scrapeInstagramPosts({ businessName: params.business.name }),
      mockScrapers.mediaScraper.scrapeMediaMentions({ businessName: params.business.name })
    ]);
    
    const result = {
      business: params.business,
      googleReviews,
      facebookPosts,
      instagramPosts,
      mediaMentions,
      summary: {
        totalReviews: googleReviews.length,
        totalPosts: facebookPosts.length + instagramPosts.length,
        totalMentions: mediaMentions.length,
        totalDuration: Date.now() - startTime
      },
      timestamp: new Date(),
      fromCache: false
    };
    
    // Cache the result if postcode is provided
    if (params.postcode) {
      this.cache.cacheBusinessResult(
        params.business.name,
        params.postcode,
        result,
        3600 // 1 hour TTL
      );
    }
    
    return result;
  }
  
  getCacheStats() {
    return this.cache.getStats();
  }
}

// Run the integration test
async function runCacheIntegrationTest() {
  console.log('🧪 Starting Cache Integration Test\n');
  
  const aggregator = new TestAggregator();
  const businessParams = {
    business: {
      name: "Fluffy Paws Grooming",
      address: "123 Dog Street, London",
      placeId: "test-place-id"
    },
    postcode: "SW1A 1AA"
  };
  
  console.log('📝 Test 1: First request (should scrape and cache)');
  const startTime1 = Date.now();
  const result1 = await aggregator.scrapeAllSources(businessParams);
  const duration1 = Date.now() - startTime1;
  
  console.log(`⏱️ Duration: ${duration1}ms`);
  console.log(`📊 From cache: ${result1.fromCache}`);
  console.log(`📈 Results: ${result1.summary.totalReviews} reviews, ${result1.summary.totalPosts} posts, ${result1.summary.totalMentions} mentions\n`);
  
  console.log('📝 Test 2: Second request (should hit cache)');
  const startTime2 = Date.now();
  const result2 = await aggregator.scrapeAllSources(businessParams);
  const duration2 = Date.now() - startTime2;
  
  console.log(`⏱️ Duration: ${duration2}ms`);
  console.log(`📊 From cache: ${result2.fromCache}`);
  console.log(`📈 Results: ${result2.summary.totalReviews} reviews, ${result2.summary.totalPosts} posts, ${result2.summary.totalMentions} mentions\n`);
  
  console.log('📝 Test 3: Bypass cache request');
  const startTime3 = Date.now();
  const result3 = await aggregator.scrapeAllSources({ ...businessParams, bypassCache: true });
  const duration3 = Date.now() - startTime3;
  
  console.log(`⏱️ Duration: ${duration3}ms`);
  console.log(`📊 From cache: ${result3.fromCache}`);
  console.log(`📈 Results: ${result3.summary.totalReviews} reviews, ${result3.summary.totalPosts} posts, ${result3.summary.totalMentions} mentions\n`);
  
  console.log('📝 Test 4: Cache statistics');
  const stats = aggregator.getCacheStats();
  console.log(`📊 Cache stats:`, stats);
  
  console.log('\n🎯 Performance Comparison:');
  console.log(`   First request (cache miss): ${duration1}ms`);
  console.log(`   Second request (cache hit): ${duration2}ms`);
  console.log(`   Performance improvement: ${Math.round((duration1 - duration2) / duration1 * 100)}%`);
  
  // Validate results
  const success1 = !result1.fromCache && result1.summary.totalReviews > 0;
  const success2 = result2.fromCache && result2.summary.totalReviews > 0;
  const success3 = !result3.fromCache && result3.summary.totalReviews > 0;
  const speedImprovement = duration2 < duration1 / 2; // Cache should be much faster
  
  console.log('\n✅ Test Results:');
  console.log(`   Cache miss works: ${success1 ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`   Cache hit works: ${success2 ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`   Cache bypass works: ${success3 ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`   Speed improvement: ${speedImprovement ? '✅ PASS' : '❌ FAIL'} (${Math.round((duration1 - duration2) / duration1 * 100)}%)`);
  
  const allTestsPassed = success1 && success2 && success3 && speedImprovement;
  console.log(`\n🏁 Overall Result: ${allTestsPassed ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED'}`);
  
  return allTestsPassed;
}

// Run the test
runCacheIntegrationTest()
  .then(success => {
    console.log('\n🎉 Cache integration test completed!');
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('❌ Cache integration test failed:', error);
    process.exit(1);
  });