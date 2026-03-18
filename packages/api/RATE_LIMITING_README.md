# Rate Limiting and Retry Implementation

## Overview

This implementation adds comprehensive rate limiting and retry logic to the Pet Grooming Finder scrapers, meeting the requirements of feat-013:

- ✅ **Rate Limiting**: Max 3 concurrent scrapes
- ✅ **Retry Logic**: Exponential backoff with 3 attempts
- ✅ **Timeout Handling**: 30 seconds per scrape operation

## Architecture

### Core Components

1. **RateLimiter**: Semaphore-based concurrency control
2. **RetryHandler**: Exponential backoff retry logic with jitter
3. **RateLimitedScraper**: Wrapper combining rate limiting + retry logic
4. **Enhanced Aggregator**: Integrates rate limiting into existing scraping flow

### Configuration

Default settings (configurable via environment variables or runtime):

```javascript
{
  maxConcurrent: 3,        // SCRAPER_CONCURRENT_LIMIT
  timeoutMs: 30000,        // SCRAPER_TIMEOUT  
  retryAttempts: 3,        // SCRAPER_RETRY_ATTEMPTS
  baseDelayMs: 1000        // SCRAPER_RETRY_BASE_DELAY
}
```

## Key Features

### 1. Rate Limiting (Max 3 Concurrent)

```javascript
// Automatic queuing when limit exceeded
const rateLimitedScraper = new RateLimitedScraper({
  maxConcurrent: 3
});

// Operations beyond limit are queued
await rateLimitedScraper.executeAll([
  { fn: scraper1, name: 'Google' },
  { fn: scraper2, name: 'Facebook' }, 
  { fn: scraper3, name: 'Instagram' },
  { fn: scraper4, name: 'Media' },     // Queued
  { fn: scraper5, name: 'Extra' }      // Queued
]);
```

### 2. Exponential Backoff Retry

```javascript
// Retry with exponential backoff: 1s, 2s, 4s, etc.
await RetryHandler.withRetry(scraperFunction, {
  maxAttempts: 3,
  baseDelayMs: 1000,        // Base: 1s
  timeoutMs: 30000,         // Per-attempt timeout
  onRetry: (attempt, error) => {
    console.log(`Retry ${attempt}: ${error.message}`);
  }
});
```

Retry delays with 10% jitter:
- Attempt 1: Immediate
- Attempt 2: ~1000ms (1s * 2^0 + jitter)
- Attempt 3: ~2000ms (1s * 2^1 + jitter)

### 3. 30-Second Timeouts

Each scrape operation has a 30-second timeout:
- Individual operations timeout after 30s
- Retries get fresh 30s timeouts
- Browser operations respect the timeout

### 4. Comprehensive Error Handling

```javascript
// All errors are caught and categorized
const results = await scrapingAggregator.scrapeAllSources({
  business: { name: "Pet Spa", address: "123 Main St" },
  postcode: "SW1A"
});

// Check individual scraper results
console.log('Google Reviews:', results.scrapeResults.google.success);
console.log('Facebook Posts:', results.scrapeResults.facebook.success);
console.log('Success Rate:', results.summary.successfulScrapes + '/' + 
  (results.summary.successfulScrapes + results.summary.failedScrapes));
```

## API Endpoints

### Rate Limiter Status
```http
GET /api/business/rate-limiter/status
```
Response:
```json
{
  "success": true,
  "data": {
    "status": {
      "available": 2,
      "inUse": 1,
      "queued": 0,
      "maxConcurrent": 3
    },
    "config": {
      "maxConcurrent": 3,
      "timeoutMs": 30000,
      "retryAttempts": 3,
      "baseDelayMs": 1000
    }
  }
}
```

### Update Rate Limiter Config
```http
POST /api/business/rate-limiter/config
Content-Type: application/json

{
  "maxConcurrent": 5,
  "timeoutMs": 45000,
  "retryAttempts": 2
}
```

### Clear Rate Limiter
```http
POST /api/business/rate-limiter/clear
```
Cancels all pending operations and resets the queue.

## Integration with Existing System

### Aggregator Integration

The `ScrapingAggregator` now uses rate limiting automatically:

```javascript
// Before: Uncontrolled parallel execution
const results = await Promise.allSettled(scrapingPromises);

// After: Rate-limited execution with retry logic  
const results = await rateLimitedScraper.executeAll(scrapingFunctions);
```

### Browser Manager Enhancements

- Consistent 30s timeouts across all browser operations
- Better error handling for timeouts
- Stealth improvements to avoid detection

### Cache Integration

Rate limiting works seamlessly with the existing cache:
- Cache hits bypass rate limiting (instant response)
- Cache misses use rate-limited fresh scraping
- Results are cached after successful rate-limited scraping

## Monitoring & Observability

### HTTP Headers

Business detail responses include rate limiting info:
```http
X-Rate-Limit-Max: 3
X-Rate-Limit-Used: 1  
X-Rate-Limit-Available: 2
X-Cache-Status: MISS
```

### Logging

Comprehensive logging at each stage:
```
🚀 Starting rate-limited Google Reviews...
📊 Rate limiter status: 2/3 in use, 1 queued
✅ Acquired slot for Google Reviews
🔄 Google Reviews retry 1/3: Connection timeout
🔄 Retrying in 1024ms...
✅ Google Reviews completed successfully in 5432ms
🔓 Released slot for Google Reviews
```

### Statistics

Each scraping result includes timing and attempt info:
```json
{
  "scrapeResults": {
    "google": {
      "success": true,
      "duration": 5432,
      "timestamp": "2024-01-01T12:00:00Z",
      "data": [...],
      "source": "google"
    }
  },
  "summary": {
    "successfulScrapes": 3,
    "failedScrapes": 1,
    "totalDuration": 15678
  }
}
```

## Testing

### Unit Tests

Run the comprehensive test suite:
```bash
cd packages/api
npx tsx src/test-rate-limiter.ts
```

Tests cover:
- ✅ Concurrent operation limiting
- ✅ Queue management
- ✅ Exponential backoff retry
- ✅ Timeout handling  
- ✅ Status monitoring
- ✅ Configuration updates

### Integration Testing

The test demonstrates real scraping with rate limiting:
- All 4 scrapers (Google, Facebook, Instagram, Media) 
- Proper queueing when limit exceeded
- Retry behavior on timeouts/failures
- Cache integration

## Performance Impact

### Benefits
- **Prevents overloading** target sites (good citizenship)
- **Reduces bot detection** through controlled requests  
- **Improves reliability** with automatic retries
- **Better resource management** with concurrency limits

### Overhead
- **Minimal latency**: ~1-5ms per operation for rate limiting
- **Memory usage**: <100KB for rate limiter state
- **Retry delays**: 1-4s additional time on failures (expected)

## Configuration Examples

### Production (Conservative)
```javascript
{
  maxConcurrent: 2,      // Lower concurrency
  timeoutMs: 45000,      // Longer timeouts
  retryAttempts: 4,      // More retries
  baseDelayMs: 2000      // Longer delays
}
```

### Development (Faster)
```javascript  
{
  maxConcurrent: 5,      // Higher concurrency
  timeoutMs: 15000,      // Shorter timeouts
  retryAttempts: 2,      // Fewer retries
  baseDelayMs: 500       // Shorter delays
}
```

### Testing (Minimal Delays)
```javascript
{
  maxConcurrent: 10,     // No real limiting
  timeoutMs: 5000,       // Quick timeouts
  retryAttempts: 1,      // No retries
  baseDelayMs: 10        // Minimal delays
}
```

## Environment Variables

```bash
# Rate Limiter Configuration
SCRAPER_CONCURRENT_LIMIT=3        # Max concurrent scrapers
SCRAPER_TIMEOUT=30000             # Timeout per operation (ms)
SCRAPER_RETRY_ATTEMPTS=3          # Max retry attempts
SCRAPER_RETRY_BASE_DELAY=1000     # Base retry delay (ms)

# Browser Configuration  
NODE_ENV=production               # Headless browser mode
```

## Future Enhancements

Potential improvements:
1. **Adaptive rate limiting** based on response times
2. **Per-domain rate limiting** (different limits for different sites)
3. **Circuit breaker pattern** for consistently failing scrapers
4. **Metrics export** to monitoring systems (Prometheus, etc.)
5. **Priority queuing** for important vs background scraping

## Troubleshooting

### Common Issues

**"Rate limiter timeout"**
- Increase `timeoutMs` or reduce `maxConcurrent`
- Check if scrapers are hanging

**"Operation timeout"**  
- Increase per-operation timeout
- Check network connectivity
- Verify target sites are accessible

**"Too many retries"**
- Sites may be blocking requests
- Consider adding delays between requests
- Check for CAPTCHA/bot detection

### Debugging

Enable verbose logging:
```javascript
// Check rate limiter status
console.log(scrapingAggregator.getRateLimiterStatus());

// Monitor individual operations
const results = await rateLimitedScraper.executeAll([...], {
  onRetry: (attempt, error) => console.log(`Retry ${attempt}: ${error}`)
});
```

This implementation provides robust, production-ready rate limiting and retry logic that improves the reliability and efficiency of the scraping system while being respectful to target websites.