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
   * Run all scrapers in parallel for a given business
   * Uses cache if available and not bypassed
   */
  async scrapeAllSources(params: AggregatorParams): Promise<AggregatedResult> {
    console.log(`🚀 Starting aggregated scraping for: ${params.business.name}`);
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
    console.log(`⚡ No cache hit, performing fresh scraping for ${params.business.name}`);
    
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

    // Create scraping promises to run in parallel
    const scrapingPromises = [
      this.scrapeGoogleReviews(params),
      this.scrapeFacebookPosts(params),
      this.scrapeInstagramPosts(params),
      this.scrapeMediaMentions(params)
    ];

    console.log('📊 Running all scrapers in parallel...');
    
    // Wait for all scrapers to complete (or fail)
    const results = await Promise.allSettled(scrapingPromises);
    
    // Process Google Reviews result
    if (results[0].status === 'fulfilled') {
      const googleResult = results[0].value;
      result.googleReviews = googleResult.data || [];
      result.scrapeResults.google = googleResult;
    } else {
      console.error('❌ Google Reviews scraping failed:', results[0].reason);
      result.scrapeResults.google = {
        success: false,
        source: 'google',
        timestamp: new Date(),
        error: results[0].reason?.message || 'Unknown error'
      };
    }

    // Process Facebook result
    if (results[1].status === 'fulfilled') {
      const facebookResult = results[1].value;
      result.facebookPosts = facebookResult.data || [];
      result.scrapeResults.facebook = facebookResult;
    } else {
      console.error('❌ Facebook scraping failed:', results[1].reason);
      result.scrapeResults.facebook = {
        success: false,
        source: 'facebook',
        timestamp: new Date(),
        error: results[1].reason?.message || 'Unknown error'
      };
    }

    // Process Instagram result
    if (results[2].status === 'fulfilled') {
      const instagramResult = results[2].value;
      result.instagramPosts = instagramResult.data || [];
      result.scrapeResults.instagram = instagramResult;
    } else {
      console.error('❌ Instagram scraping failed:', results[2].reason);
      result.scrapeResults.instagram = {
        success: false,
        source: 'instagram',
        timestamp: new Date(),
        error: results[2].reason?.message || 'Unknown error'
      };
    }

    // Process Media result
    if (results[3].status === 'fulfilled') {
      const mediaResult = results[3].value;
      result.mediaMentions = mediaResult.data || [];
      result.scrapeResults.media = mediaResult;
    } else {
      console.error('❌ Media scraping failed:', results[3].reason);
      result.scrapeResults.media = {
        success: false,
        source: 'media',
        timestamp: new Date(),
        error: results[3].reason?.message || 'Unknown error'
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

    console.log(`✅ Aggregated scraping completed in ${result.summary.totalDuration}ms`);
    console.log(`📊 Results: ${result.summary.totalReviews} reviews, ${result.summary.totalPosts} posts, ${result.summary.totalMentions} mentions`);
    console.log(`📈 Success rate: ${result.summary.successfulScrapes}/${result.summary.successfulScrapes + result.summary.failedScrapes} scrapers`);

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
   * Selective scraping - only run specific scrapers
   */
  async scrapeSelected(
    params: AggregatorParams,
    selectedSources: ('google' | 'facebook' | 'instagram' | 'media')[]
  ): Promise<Partial<AggregatedResult>> {
    console.log(`🎯 Running selective scraping for sources: ${selectedSources.join(', ')}`);
    
    const promises: Promise<ScrapeResult>[] = [];
    const result: Partial<AggregatedResult> = {
      business: params.business,
      timestamp: new Date(),
      scrapeResults: {} as any
    };

    if (selectedSources.includes('google')) {
      promises.push(this.scrapeGoogleReviews(params));
    }
    if (selectedSources.includes('facebook')) {
      promises.push(this.scrapeFacebookPosts(params));
    }
    if (selectedSources.includes('instagram')) {
      promises.push(this.scrapeInstagramPosts(params));
    }
    if (selectedSources.includes('media')) {
      promises.push(this.scrapeMediaMentions(params));
    }

    const results = await Promise.allSettled(promises);
    let index = 0;

    // Process results in order
    selectedSources.forEach((source, sourceIndex) => {
      if (results[index] && results[index].status === 'fulfilled') {
        const scrapeResult = (results[index] as PromiseFulfilledResult<ScrapeResult>).value;
        
        switch (source) {
          case 'google':
            result.googleReviews = scrapeResult.data || [];
            result.scrapeResults!.google = scrapeResult;
            break;
          case 'facebook':
            result.facebookPosts = scrapeResult.data || [];
            result.scrapeResults!.facebook = scrapeResult;
            break;
          case 'instagram':
            result.instagramPosts = scrapeResult.data || [];
            result.scrapeResults!.instagram = scrapeResult;
            break;
          case 'media':
            result.mediaMentions = scrapeResult.data || [];
            result.scrapeResults!.media = scrapeResult;
            break;
        }
      }
      index++;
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
}

export const scrapingAggregator = new ScrapingAggregator();