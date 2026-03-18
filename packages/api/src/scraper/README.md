# Scraper Modules

This directory contains web scraping modules for collecting business data from various sources.

## Available Scrapers

### 1. Google Maps Scraper (`google-maps-scraper.ts`)
- Searches Google Maps for pet grooming businesses
- Extracts business information (name, address, rating, reviews)
- Fallback when Google Places API is unavailable

### 2. Google Reviews Scraper (`google-reviews-scraper.ts`)
- Scrapes Google Maps reviews for a specific business
- Returns reviewer name, rating, text, timestamp
- Limited to latest 5-20 reviews

### 3. Facebook Page Scraper (`facebook-scraper.ts`)
- **NEW**: Searches Facebook for business pages by name
- Scrapes latest 3 posts from found pages
- Returns post text, image URL, timestamp, likes/comments count
- Gracefully handles cases where no page exists

## Usage

### Facebook Scraper

```typescript
import { facebookScraper } from './scraper/facebook-scraper.js';

const posts = await facebookScraper.scrapeFacebookPosts({
  businessName: 'Pet Paradise Grooming'
});

// Returns FacebookPost[]
// Empty array if no page found or posts unavailable
```

### API Endpoint

```
POST /api/business/facebook-posts
Content-Type: application/json

{
  "businessName": "Pet Paradise Grooming"
}
```

Response:
```json
{
  "success": true,
  "data": [
    {
      "id": "fb-post-123-0",
      "text": "We're excited to announce...",
      "imageUrl": "https://scontent.facebook.com/...",
      "timestamp": "2026-03-18T07:00:00.000Z",
      "likes": 15,
      "comments": 3,
      "shares": 0
    }
  ],
  "timestamp": "2026-03-18T07:07:07.366Z"
}
```

## Error Handling

All scrapers implement graceful error handling:
- Return empty arrays instead of throwing errors
- Log warnings for partial failures
- Handle anti-bot measures (login walls, rate limits)
- Continue operation even if individual elements fail to parse

## Browser Management

Shared browser instance managed by `browser.ts`:
- Chromium with optimized settings
- Request blocking for faster loading
- Proper cleanup on process termination
- Configurable timeouts and concurrency limits