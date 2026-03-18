import {
  Business,
  BusinessDetail,
  GoogleReview,
  FacebookPost,
  InstagramPost,
  MediaMention,
  ScrapeResult
} from '@pet-grooming-finder/shared';
import { googleReviewsScraper } from './google-reviews-scraper.js';
import { facebookScraper } from './facebook-scraper.js';
import { instagramScraper } from './instagram-scraper.js';
import { mediaScraper } from './media-scraper.js';
import { scrapingCache } from '../services/cache.js';
import { rateLimitedScraper } from '../services/rate-limiter.js';

export interface AggregatorParams {
  business: {
    name: string;
    address: string;
    placeId?: string;
  };
  maxReviews?: number;
  location?: string;
  postcode?: string; // For cache key generation
  bypassCache?: boolean; // Force fresh scraping
}

export interface AggregatedResult {
  business: {
    name: string;
    address: string;
    placeId?: string;
  };
  googleReviews: GoogleReview[];
  facebookPosts: FacebookPost[];
  instagramPosts: InstagramPost[];
  mediaMentions: MediaMention[];
  scrapeResults: {
    google: ScrapeResult;
    facebook: ScrapeResult;
    instagram: ScrapeResult;
    media: ScrapeResult;
  };
  summary: {
    totalReviews: number;
    totalPosts: number;
    totalMentions: number;
    successfulScrapes: number;
    failedScrapes: number;
    totalDuration: number;
  };
  timestamp: Date;
  fromCache?: boolean; // Indicates if result was served from cache
}

export class ScrapingAggregator {
  /**
   * Run all scrapers with rate limiting and retry logic for a given business
   * Uses cache if available and not bypassed
   */
  async scrapeAllSources(params: AggregatorParams): Promise<AggregatedResult> {
    console.log(`🚀 Starting rate-limited aggregated scraping for: ${params.business.name}`);
    const startTime = Date.now();
    
    // Check cache first (if postcode is provided and cache is not bypassed)
    if (params.postcode && !params.bypassCache) {
      const cachedResult = scrapingCache.getCachedBusinessResult<AggregatedResult>(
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

    // No cache hit, proceed with fresh scraping
    console.log(`⚡ No cache hit, performing rate-limited fresh scraping for ${params.business.name}`);
    
    // Initialize result structure
    const result: AggregatedResult = {
      business: params.business,
      googleReviews: [],
      facebookPosts: [],
      instagramPosts: [],
      mediaMentions: [],
      scrapeResults: {
        google: { success: false, source: 'google', timestamp: new Date() },
        facebook: { success: false, source: 'facebook', timestamp: new Date() },
        instagram: { success: false, source: 'instagram', timestamp: new Date() },
        media: { success: false, source: 'media', timestamp: new Date() }
      },
      summary: {
        totalReviews: 0,
        totalPosts: 0,
        totalMentions: 0,
        successfulScrapes: 0,
        failedScrapes: 0,
        totalDuration: 0
      },
      timestamp: new Date(),
      fromCache: false
    };

    // Create rate-limited scraping functions
    const scrapingFunctions = [
      {
        fn: () => this.scrapeGoogleReviews(params),
        name: 'Google Reviews'
      },
      {
        fn: () => this.scrapeFacebookPosts(params),
        name: 'Facebook Posts'
      },
      {
        fn: () => this.scrapeInstagramPosts(params),
        name: 'Instagram Posts'
      },
      {
        fn: () => this.scrapeMediaMentions(params),
        name: 'Media Mentions'
      }
    ];

    console.log('📊 Running all scrapers with rate limiting and retry logic...');
    console.log(`🔧 Rate limiter config: ${JSON.stringify(rateLimitedScraper.getConfig())}`);
    console.log(`📈 Rate limiter status: ${JSON.stringify(rateLimitedScraper.getStatus())}`);
    
    // Execute all scrapers with rate limiting
    const results = await rateLimitedScraper.executeAll(scrapingFunctions);
    
    // Process Google Reviews result
    const googleResult = results.find(r => r.name === 'Google Reviews');
    if (googleResult?.result) {
      result.googleReviews = googleResult.result.data || [];
      result.scrapeResults.google = googleResult.result;
    } else if (googleResult?.error) {
      console.error('❌ Google Reviews scraping failed:', googleResult.error.message);
      result.scrapeResults.google = {
        success: false,
        source: 'google',
        timestamp: new Date(),
        error: googleResult.error.message
      };
    }

    // Process Facebook result
    const facebookResult = results.find(r => r.name === 'Facebook Posts');
    if (facebookResult?.result) {
      result.facebookPosts = facebookResult.result.data || [];
      result.scrapeResults.facebook = facebookResult.result;
    } else if (facebookResult?.error) {
      console.error('❌ Facebook scraping failed:', facebookResult.error.message);
      result.scrapeResults.facebook = {
        success: false,
        source: 'facebook',
        timestamp: new Date(),
        error: facebookResult.error.message
      };
    }

    // Process Instagram result
    const instagramResult = results.find(r => r.name === 'Instagram Posts');
    if (instagramResult?.result) {
      result.instagramPosts = instagramResult.result.data || [];
      result.scrapeResults.instagram = instagramResult.result;
    } else if (instagramResult?.error) {
      console.error('❌ Instagram scraping failed:', instagramResult.error.message);
      result.scrapeResults.instagram = {
        success: false,
        source: 'instagram',
        timestamp: new Date(),
        error: instagramResult.error.message
      };
    }

    // Process Media result
    const mediaResult = results.find(r => r.name === 'Media Mentions');
    if (mediaResult?.result) {
      result.mediaMentions = mediaResult.result.data || [];
      result.scrapeResults.media = mediaResult.result;
    } else if (mediaResult?.error) {
      console.error('❌ Media scraping failed:', mediaResult.error.message);
      result.scrapeResults.media = {
        success: false,
        source: 'media',
        timestamp: new Date(),
        error: mediaResult.error.message
      };
    }

    // Calculate summary statistics
    const endTime = Date.now();
    result.summary.totalReviews = result.googleReviews.length;
    result.summary.totalPosts = result.facebookPosts.length + result.instagramPosts.length;
    result.summary.totalMentions = result.mediaMentions.length;
    result.summary.successfulScrapes = Object.values(result.scrapeResults)
      .filter(r => r.success).length;
    result.summary.failedScrapes = Object.values(result.scrapeResults)
      .filter(r => !r.success).length;
    result.summary.totalDuration = endTime - startTime;

    // Calculate individual durations
    Object.values(result.scrapeResults).forEach(scrapeResult => {
      if (scrapeResult.duration) {
        // Duration already set by individual scrapers
      } else {
        // Estimate duration if not provided
        scrapeResult.duration = Math.round(result.summary.totalDuration / 4);
      }
    });

    console.log(`✅ Rate-limited aggregated scraping completed in ${result.summary.totalDuration}ms`);
    console.log(`📊 Results: ${result.summary.totalReviews} reviews, ${result.summary.totalPosts} posts, ${result.summary.totalMentions} mentions`);
    console.log(`📈 Success rate: ${result.summary.successfulScrapes}/${result.summary.successfulScrapes + result.summary.failedScrapes} scrapers`);
    console.log(`🔧 Final rate limiter status: ${JSON.stringify(rateLimitedScraper.getStatus())}`);

    // Cache the result if postcode is provided
    if (params.postcode) {
      try {
        scrapingCache.cacheBusinessResult(
          params.business.name,
          params.postcode,
          result,
          3600 // 1 hour TTL
        );
        console.log(`💾 Cached result for ${params.business.name} in ${params.postcode}`);
      } catch (error) {
        console.warn('⚠️ Failed to cache result:', error);
      }
    }

    return result;
  }

  private async scrapeGoogleReviews(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      console.log('🔍 Scraping Google Reviews...');
      
      if (!params.business.placeId) {
        throw new Error('Google Reviews scraping requires placeId');
      }

      const reviews = await googleReviewsScraper.scrapeReviews(
        params.business.placeId,
        params.maxReviews || 5
      );

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data: reviews,
        source: 'google',
        timestamp: new Date(),
        duration
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Google Reviews scraping error:', error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        source: 'google',
        timestamp: new Date(),
        duration
      };
    }
  }

  private async scrapeFacebookPosts(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      console.log('📘 Scraping Facebook Posts...');
      
      const posts = await facebookScraper.scrapeFacebookPosts({
        businessName: params.business.name
      });

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data: posts,
        source: 'facebook',
        timestamp: new Date(),
        duration
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Facebook scraping error:', error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        source: 'facebook',
        timestamp: new Date(),
        duration
      };
    }
  }

  private async scrapeInstagramPosts(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      console.log('📸 Scraping Instagram Posts...');
      
      const posts = await instagramScraper.scrapeInstagramPosts({
        businessName: params.business.name
      });

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data: posts,
        source: 'instagram',
        timestamp: new Date(),
        duration
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Instagram scraping error:', error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        source: 'instagram',
        timestamp: new Date(),
        duration
      };
    }
  }

  private async scrapeMediaMentions(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      console.log('🌐 Scraping Media Mentions...');
      
      const mentions = await mediaScraper.scrapeMediaMentions({
        businessName: params.business.name,
        location: params.location
      });

      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data: mentions,
        source: 'media',
        timestamp: new Date(),
        duration
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Media scraping error:', error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        source: 'media',
        timestamp: new Date(),
        duration
      };
    }
  }

  /**
   * Convert aggregated result to BusinessDetail format
   */
  toBusinessDetail(aggregatedResult: AggregatedResult, baseData?: Partial<Business>): BusinessDetail {
    const business = aggregatedResult.business;
    
    return {
      id: baseData?.id || `business-${Date.now()}`,
      placeId: business.placeId,
      name: business.name,
      address: business.address,
      phone: baseData?.phone,
      website: baseData?.website,
      rating: baseData?.rating,
      totalReviews: baseData?.totalReviews || aggregatedResult.summary.totalReviews,
      priceLevel: baseData?.priceLevel,
      location: baseData?.location || { lat: 0, lng: 0 },
      photoUrl: baseData?.photoUrl,
      isOpen: baseData?.isOpen,
      hours: baseData?.hours,
      googleReviews: aggregatedResult.googleReviews,
      facebookPosts: aggregatedResult.facebookPosts,
      instagramPosts: aggregatedResult.instagramPosts,
      mediaMentions: aggregatedResult.mediaMentions,
      lastScraped: {
        google: aggregatedResult.scrapeResults.google.success 
          ? aggregatedResult.scrapeResults.google.timestamp 
          : undefined,
        facebook: aggregatedResult.scrapeResults.facebook.success 
          ? aggregatedResult.scrapeResults.facebook.timestamp 
          : undefined,
        instagram: aggregatedResult.scrapeResults.instagram.success 
          ? aggregatedResult.scrapeResults.instagram.timestamp 
          : undefined,
        media: aggregatedResult.scrapeResults.media.success 
          ? aggregatedResult.scrapeResults.media.timestamp 
          : undefined
      }
    };
  }

  /**
   * Quick scrape with minimal data - useful for testing or lightweight operations
   */
  async quickScrape(businessName: string, placeId?: string, postcode?: string): Promise<AggregatedResult> {
    return this.scrapeAllSources({
      business: {
        name: businessName,
        address: 'Address not provided',
        placeId
      },
      maxReviews: 3, // Reduced for quick scrape
      postcode
    });
  }

  /**
   * Selective scraping - only run specific scrapers with rate limiting
   */
  async scrapeSelected(
    params: AggregatorParams,
    selectedSources: ('google' | 'facebook' | 'instagram' | 'media')[]
  ): Promise<Partial<AggregatedResult>> {
    console.log(`🎯 Running selective rate-limited scraping for sources: ${selectedSources.join(', ')}`);
    
    const result: Partial<AggregatedResult> = {
      business: params.business,
      timestamp: new Date(),
      scrapeResults: {} as any
    };

    const scrapingFunctions: Array<{ fn: () => Promise<ScrapeResult>; name: string }> = [];

    if (selectedSources.includes('google')) {
      scrapingFunctions.push({
        fn: () => this.scrapeGoogleReviews(params),
        name: 'Google Reviews'
      });
    }
    if (selectedSources.includes('facebook')) {
      scrapingFunctions.push({
        fn: () => this.scrapeFacebookPosts(params),
        name: 'Facebook Posts'
      });
    }
    if (selectedSources.includes('instagram')) {
      scrapingFunctions.push({
        fn: () => this.scrapeInstagramPosts(params),
        name: 'Instagram Posts'
      });
    }
    if (selectedSources.includes('media')) {
      scrapingFunctions.push({
        fn: () => this.scrapeMediaMentions(params),
        name: 'Media Mentions'
      });
    }

    // Execute selected scrapers with rate limiting
    const results = await rateLimitedScraper.executeAll(scrapingFunctions);

    // Process results
    results.forEach((scraperResult) => {
      const scrapeResult = scraperResult.result || {
        success: false,
        source: scraperResult.name.toLowerCase().replace(' ', ''),
        timestamp: new Date(),
        error: scraperResult.error?.message || 'Unknown error'
      };

      switch (scraperResult.name) {
        case 'Google Reviews':
          result.googleReviews = scrapeResult.data || [];
          result.scrapeResults!.google = scrapeResult;
          break;
        case 'Facebook Posts':
          result.facebookPosts = scrapeResult.data || [];
          result.scrapeResults!.facebook = scrapeResult;
          break;
        case 'Instagram Posts':
          result.instagramPosts = scrapeResult.data || [];
          result.scrapeResults!.instagram = scrapeResult;
          break;
        case 'Media Mentions':
          result.mediaMentions = scrapeResult.data || [];
          result.scrapeResults!.media = scrapeResult;
          break;
      }
    });

    return result;
  }

  /**
   * Check if business data is cached
   */
  isCached(businessName: string, postcode: string): boolean {
    return scrapingCache.hasValidBusinessCache(businessName, postcode);
  }

  /**
   * Clear cache for a specific business
   */
  clearBusinessCache(businessName: string, postcode: string): boolean {
    return scrapingCache.deleteBusinessCache(businessName, postcode);
  }

  /**
   * Force fresh scraping by bypassing cache
   */
  async forceFreshScrape(params: AggregatorParams): Promise<AggregatedResult> {
    return this.scrapeAllSources({
      ...params,
      bypassCache: true
    });
  }

  /**
   * Get rate limiter configuration
   */
  getRateLimiterConfig() {
    return rateLimitedScraper.getConfig();
  }

  /**
   * Get rate limiter status
   */
  getRateLimiterStatus() {
    return rateLimitedScraper.getStatus();
  }

  /**
   * Update rate limiter configuration
   */
  updateRateLimiterConfig(config: Partial<Parameters<typeof rateLimitedScraper.updateConfig>[0]>) {
    rateLimitedScraper.updateConfig(config);
  }

  /**
   * Clear rate limiter (cancel all pending operations)
   */
  clearRateLimiter() {
    rateLimitedScraper.clear();
  }
}

export const scrapingAggregator = new ScrapingAggregator();