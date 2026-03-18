# Scraping Aggregator Service

The Scraping Aggregator Service combines all individual scrapers (Google Reviews, Facebook, Instagram, Media) into a single unified API that runs all scrapers in parallel for maximum efficiency.

## Features

- **Parallel Execution**: All scrapers run simultaneously for faster results
- **Error Resilience**: Individual scraper failures don't prevent other scrapers from completing
- **Comprehensive Results**: Returns structured data from all sources with metadata
- **Flexible Input**: Works with minimal business information
- **Performance Metrics**: Provides timing and success rate statistics

## Basic Usage

```typescript
import { scrapingAggregator } from './scraper/aggregator.js';

// Full scrape with all available data
const result = await scrapingAggregator.scrapeAllSources({
  business: {
    name: 'Paws & Claws Pet Grooming',
    address: '123 Main St, Melbourne VIC',
    placeId: 'ChIJ123456789' // Optional but required for Google Reviews
  },
  maxReviews: 10,
  location: 'Melbourne'
});

console.log(`Found ${result.summary.totalReviews} reviews`);
console.log(`Found ${result.summary.totalPosts} social media posts`);
console.log(`Found ${result.summary.totalMentions} online mentions`);
console.log(`Success rate: ${result.summary.successfulScrapes}/4 scrapers`);
```

## Quick Scrape

```typescript
// Minimal data scrape (useful for testing)
const quickResult = await scrapingAggregator.quickScrape(
  'Furry Friends Grooming', 
  'optional-place-id'
);
```

## Selective Scraping

```typescript
// Only run specific scrapers
const selectiveResult = await scrapingAggregator.scrapeSelected(
  {
    business: {
      name: 'Pet Paradise',
      address: '456 Oak Ave, Sydney NSW'
    }
  },
  ['facebook', 'instagram'] // Only run social media scrapers
);
```

## Convert to BusinessDetail

```typescript
// Convert aggregated results to standardized BusinessDetail format
const businessDetail = scrapingAggregator.toBusinessDetail(result, {
  phone: '+61 2 1234 5678',
  website: 'https://pawsandclaws.com',
  rating: 4.8,
  location: { lat: -37.8136, lng: 144.9631 }
});
```

## Result Structure

```typescript
interface AggregatedResult {
  business: {
    name: string;
    address: string;
    placeId?: string;
  };
  
  // Scraped data arrays
  googleReviews: GoogleReview[];
  facebookPosts: FacebookPost[];
  instagramPosts: InstagramPost[];
  mediaMentions: MediaMention[];
  
  // Individual scraper results with success/failure info
  scrapeResults: {
    google: ScrapeResult;
    facebook: ScrapeResult;
    instagram: ScrapeResult;
    media: ScrapeResult;
  };
  
  // Summary statistics
  summary: {
    totalReviews: number;
    totalPosts: number;
    totalMentions: number;
    successfulScrapes: number;
    failedScrapes: number;
    totalDuration: number;
  };
  
  timestamp: Date;
}
```

## Error Handling

The aggregator is designed to be resilient:

- **Individual failures**: If one scraper fails, others continue
- **Graceful degradation**: Returns partial results even if some scrapers fail
- **Detailed error info**: Each scraper result includes success status and error details
- **No exceptions**: The aggregator never throws, always returns a result object

## Performance

- **Parallel execution**: All scrapers run simultaneously
- **Timeout protection**: Individual scrapers have timeouts to prevent hanging
- **Resource management**: Browser instances are properly managed and cleaned up
- **Progress logging**: Detailed console output for monitoring

## Example Output

```
🚀 Starting aggregated scraping for: Paws & Claws Pet Grooming
📊 Running all scrapers in parallel...
🔍 Scraping Google Reviews...
📘 Scraping Facebook Posts...
📸 Scraping Instagram Posts...
🌐 Scraping Media Mentions...
✅ Aggregated scraping completed in 45231ms
📊 Results: 8 reviews, 3 posts, 2 mentions
📈 Success rate: 4/4 scrapers
```

This comprehensive service makes it easy to gather all available data about a pet grooming business from multiple online sources in a single API call.