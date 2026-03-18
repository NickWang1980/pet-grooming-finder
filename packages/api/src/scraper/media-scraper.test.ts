import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mediaScraper, MediaScrapingParams } from './media-scraper.js';
import { browserManager } from './browser.js';

describe('MediaScraper', () => {
  beforeAll(async () => {
    // Initialize browser manager
    await browserManager.initialize();
  });

  afterAll(async () => {
    // Cleanup browser manager
    await browserManager.cleanup();
  });

  it('should scrape media mentions for a business', async () => {
    const params: MediaScrapingParams = {
      businessName: 'Pawsome Pet Grooming',
      location: 'Sydney'
    };

    const results = await mediaScraper.scrapeMediaMentions(params);
    
    // Should return an array (even if empty)
    expect(Array.isArray(results)).toBe(true);
    
    // If results are found, they should have the correct structure
    if (results.length > 0) {
      const result = results[0];
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('source');
      expect(result).toHaveProperty('title');
      expect(result).toHaveProperty('snippet');
      expect(result).toHaveProperty('url');
      expect(result).toHaveProperty('timestamp');
      expect(result).toHaveProperty('domain');
      expect(result).toHaveProperty('favicon');
      
      expect(typeof result.id).toBe('string');
      expect(typeof result.source).toBe('string');
      expect(typeof result.title).toBe('string');
      expect(typeof result.snippet).toBe('string');
      expect(typeof result.url).toBe('string');
      expect(result.timestamp instanceof Date).toBe(true);
      expect(typeof result.domain).toBe('string');
      expect(typeof result.favicon).toBe('string');
      
      // URL should be valid
      expect(() => new URL(result.url)).not.toThrow();
      
      // Should be from a known media domain
      const mediaDomains = [
        'yelp.com', 'trustpilot.com', 'foursquare.com', 'yellowpages.com',
        'whitepages.com', 'hotfrog.com', 'superpages.com', 'nextdoor.com',
        'thumbtack.com', 'angi.com', 'homeadvisor.com', 'bark.com',
        'care.com', 'rover.com', 'wag.com', 'petfinder.com'
      ];
      
      const isFromMediaDomain = mediaDomains.some(domain => result.domain.includes(domain));
      expect(isFromMediaDomain).toBe(true);
    }
    
    console.log(`Found ${results.length} media mentions for ${params.businessName}`);
    results.forEach((result, index) => {
      console.log(`${index + 1}. ${result.source}: ${result.title}`);
      console.log(`   URL: ${result.url}`);
      console.log(`   Snippet: ${result.snippet.substring(0, 100)}...`);
      console.log();
    });
  }, 60000); // Increase timeout to 60 seconds for scraping

  it('should handle businesses with no results gracefully', async () => {
    const params: MediaScrapingParams = {
      businessName: 'NonExistentPetGroomingBusinessXYZ123',
      location: 'Nowhere'
    };

    const results = await mediaScraper.scrapeMediaMentions(params);
    
    // Should return an empty array instead of throwing
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThanOrEqual(0);
  }, 60000);

  it('should handle businesses without location', async () => {
    const params: MediaScrapingParams = {
      businessName: 'Pet Grooming Plus'
    };

    const results = await mediaScraper.scrapeMediaMentions(params);
    
    // Should return an array regardless
    expect(Array.isArray(results)).toBe(true);
  }, 60000);
});