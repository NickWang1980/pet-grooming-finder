# In-Memory Cache Implementation

## Overview

This cache implementation provides a robust in-memory caching solution for the Pet Grooming Finder application with the following key features:

- **1-hour TTL**: Default time-to-live of 3600 seconds (1 hour)
- **Business-specific keying**: Cache keys generated from business name + postcode
- **Automatic cleanup**: Expired entries are automatically removed every 15 minutes
- **Cache statistics**: Monitoring and health check capabilities
- **Multiple cache types**: Search results (15 min TTL) and business data (1 hour TTL)

## Cache Key Generation

The cache generates normalized keys to ensure consistency:

```javascript
// Input: "Fluffy Paws Grooming & Spa", "SW1A 1AA"
// Output: "fluffypawsgroomingspa_sw1a1aa"
```

The normalization process:
1. Converts to lowercase
2. Removes all non-alphanumeric characters
3. Combines with underscore separator

## Usage Examples

### Basic Cache Operations

```javascript
import { scrapingCache } from '../services/cache.js';

// Set data with default 1-hour TTL
scrapingCache.set('my-key', { data: 'value' });

// Set data with custom TTL (in seconds)
scrapingCache.set('my-key', { data: 'value' }, 1800); // 30 minutes

// Get data (returns null if expired or not found)
const data = scrapingCache.get('my-key');

// Check if key exists and is valid
const exists = scrapingCache.has('my-key');

// Delete specific key
scrapingCache.delete('my-key');

// Clear all cache
scrapingCache.clear();
```

### Business-Specific Caching

```javascript
import { scrapingCache } from '../services/cache.js';

// Cache business scraping results
const businessData = {
  googleReviews: [...],
  facebookPosts: [...],
  instagramPosts: [...],
  mediaMentions: [...]
};

scrapingCache.cacheBusinessResult(
  "Fluffy Paws Grooming", 
  "SW1A 1AA", 
  businessData
);

// Retrieve cached business results
const cached = scrapingCache.getCachedBusinessResult(
  "Fluffy Paws Grooming", 
  "SW1A 1AA"
);

// Check if business data is cached
const isCached = scrapingCache.hasValidBusinessCache(
  "Fluffy Paws Grooming", 
  "SW1A 1AA"
);
```

### Using with Scraping Aggregator

```javascript
import { scrapingAggregator } from '../scraper/aggregator.js';

// Normal scraping (uses cache if available)
const result = await scrapingAggregator.scrapeAllSources({
  business: {
    name: "Fluffy Paws Grooming",
    address: "123 Dog Street, London",
    placeId: "ChIJ..."
  },
  postcode: "SW1A 1AA" // Required for caching
});

// Force fresh scraping (bypasses cache)
const freshResult = await scrapingAggregator.forceFreshScrape({
  business: {
    name: "Fluffy Paws Grooming",
    address: "123 Dog Street, London",
    placeId: "ChIJ..."
  },
  postcode: "SW1A 1AA"
});

// Check if business is cached
const isCached = scrapingAggregator.isCached("Fluffy Paws Grooming", "SW1A 1AA");

// Clear cache for specific business
scrapingAggregator.clearBusinessCache("Fluffy Paws Grooming", "SW1A 1AA");
```

## Cache Statistics and Management

### API Endpoints

#### GET /api/business/cache/stats
Returns comprehensive cache statistics:
```json
{
  "success": true,
  "data": {
    "cache": {
      "totalItems": 15,
      "validItems": 12,
      "expiredItems": 3,
      "memoryUsage": "45.2 KB"
    },
    "health": {
      "isHealthy": true,
      "hitRatio": 0.8
    },
    "validKeys": ["fluffypaws_sw1a1aa", "..."],
    "totalKeys": 12
  }
}
```

#### POST /api/business/cache/clear
Clears all cache entries:
```json
{
  "success": true,
  "data": { "message": "Cache cleared successfully" }
}
```

#### POST /api/business/cache/cleanup
Manually triggers cleanup of expired entries:
```json
{
  "success": true,
  "data": { "removedCount": 3 }
}
```

### Programmatic Access

```javascript
import { cacheManager } from '../services/cache.js';

// Get statistics
const stats = cacheManager.getStats();
console.log(`Cache contains ${stats.validItems} valid items using ${stats.memoryUsage}`);

// Manual cleanup
const removedCount = cacheManager.cleanup();
console.log(`Removed ${removedCount} expired entries`);

// Health check
const health = cacheManager.healthCheck();
if (health.isHealthy) {
  console.log(`Cache is healthy with ${health.hitRatio} hit ratio`);
}
```

## Integration Points

### 1. Business Detail Routes

The cache is integrated into the business detail endpoint:

- **Cache Hit**: Returns cached data with `X-Cache-Status: HIT` header
- **Cache Miss**: Performs fresh scraping and caches the result with `X-Cache-Status: MISS` header
- **Bypass Option**: `?bypassCache=true` forces fresh scraping

### 2. Individual Scraper Endpoints

Each scraper endpoint supports caching:

- Facebook posts: `/api/business/facebook-posts`
- Instagram posts: `/api/business/instagram-posts`
- Media mentions: `/api/business/media-mentions`

All accept optional `postcode` in request body for caching.

### 3. Search Results

Search results are cached with shorter TTL (15 minutes):

- Prevents repeated identical searches
- Fresh enough for dynamic business listings
- Cache key includes query parameters and postcode

## Performance Benefits

### Before Cache (Every Request)
```
Search Request → 4 Parallel Scrapers → Response (5-15 seconds)
- Google Reviews: 2-3 seconds
- Facebook Posts: 3-5 seconds
- Instagram Posts: 3-5 seconds  
- Media Mentions: 2-4 seconds
Total: 10-17 seconds per request
```

### After Cache (Cache Hit)
```
Search Request → Cache Lookup → Response (< 100ms)
- Cache key generation: < 1ms
- Memory lookup: < 1ms
- Response serialization: < 10ms
Total: < 100ms per request
```

### Performance Improvement
- **99%+ faster** for cache hits
- **Reduced server load** by avoiding repeated scraping
- **Better user experience** with instant results
- **API rate limit protection** by reducing external calls

## Cache Behavior

### TTL (Time To Live)
- **Business Data**: 3600 seconds (1 hour)
  - Google Reviews, Facebook Posts, Instagram Posts, Media Mentions
- **Search Results**: 900 seconds (15 minutes)
  - Business listings from Google Places API

### Automatic Cleanup
- Runs every 15 minutes
- Removes expired entries to free memory
- Prevents memory leaks in long-running processes

### Memory Management
- Estimates memory usage for monitoring
- Provides statistics for capacity planning
- No hard memory limits (relies on Node.js garbage collection)

## Cache Miss Scenarios

1. **First Request**: No data cached yet
2. **Expired Data**: TTL exceeded
3. **Cache Bypass**: `bypassCache=true` parameter
4. **Cache Clear**: Manual cache clearance
5. **Server Restart**: In-memory cache is reset

## Monitoring and Alerts

### Health Indicators
- **Hit Ratio**: Percentage of requests served from cache
- **Memory Usage**: Estimated cache memory consumption  
- **Valid vs Expired**: Ratio of valid to expired entries
- **Cleanup Frequency**: How often expired items are removed

### Recommended Monitoring
```javascript
// Check health every 5 minutes
setInterval(() => {
  const health = cacheManager.healthCheck();
  if (health.hitRatio < 0.3) {
    console.warn('Low cache hit ratio:', health.hitRatio);
  }
  if (health.memoryUsage > '100 MB') {
    console.warn('High memory usage:', health.memoryUsage);
  }
}, 5 * 60 * 1000);
```

## Future Enhancements

### Potential Improvements
1. **LRU Eviction**: Remove least recently used items when memory is full
2. **Persistent Cache**: Save cache to disk for server restarts
3. **Distributed Cache**: Share cache between multiple server instances
4. **Cache Warming**: Pre-populate cache with popular businesses
5. **Smart TTL**: Adjust TTL based on data freshness requirements
6. **Cache Compression**: Compress large cached objects
7. **Cache Tags**: Tag cached items for selective invalidation

### Configuration Options
```javascript
// Future configuration possibilities
const cache = new InMemoryCache({
  defaultTTL: 3600,
  maxMemoryMB: 100,
  evictionPolicy: 'LRU',
  persistToDisk: true,
  compressionLevel: 6
});
```

This cache implementation provides a solid foundation for improving application performance while maintaining data freshness and system reliability.