import {
  Business,
  BusinessDetail,
  GoogleReview,
  FacebookPost,
  InstagramPost,
  MediaMention,
  ScrapeResult,
  ScrapingErrorType
} from '@pet-grooming-finder/shared';
import { googleReviewsScraper } from './google-reviews-scraper.js';
import { facebookScraper } from './facebook-scraper.js';
import { instagramScraper } from './instagram-scraper.js';
import { mediaScraper } from './media-scraper.js';
import { scrapingCache, CACHE_TTL_SECONDS } from '../services/cache.js';
import { rateLimitedScraper } from '../services/rate-limiter.js';
import { ScrapingErrorHandler } from './error-handler.js';
import { logger } from '../utils/logger.js';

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
    partialScrapes: number; // New: count of partial results
    totalDuration: number;
    warnings: string[]; // New: aggregated warnings
  };
  timestamp: Date;
  fromCache?: boolean; // Indicates if result was served from cache
}

export class ScrapingAggregator {
  /**
   * Run all scrapers with rate limiting and retry logic for a given business
   * Uses cache if available and not bypassed
   * Enhanced with graceful error handling and partial results
   */
  async scrapeAllSources(params: AggregatorParams): Promise<AggregatedResult> {
    logger.info(`Starting enhanced rate-limited aggregated scraping for: ${params.business.name}`);
    const startTime = Date.now();
    
    // Check cache first (if postcode is provided and cache is not bypassed)
    if (params.postcode && !params.bypassCache) {
      const cachedResult = scrapingCache.getCachedBusinessResult<AggregatedResult>(
        params.business.name,
        params.postcode
      );

      if (cachedResult) {
        logger.debug(`Serving cached result for ${params.business.name} in ${params.postcode}`);
        return {
          ...cachedResult,
          fromCache: true
        };
      }
    }

    // No cache hit, proceed with fresh scraping
    logger.debug(`No cache hit, performing fresh scraping for ${params.business.name}`);
    
    // Initialize result structure with enhanced error tracking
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
        partialScrapes: 0,
        totalDuration: 0,
        warnings: []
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

    logger.debug('Running all scrapers with rate limiting...');
    logger.debug(`Rate limiter config: ${JSON.stringify(rateLimitedScraper.getConfig())}`);
    logger.debug(`Rate limiter status: ${JSON.stringify(rateLimitedScraper.getStatus())}`);
    
    // Execute all scrapers with rate limiting
    const results = await rateLimitedScraper.executeAll(scrapingFunctions);
    
    // Process results with enhanced error handling
    this.processScrapingResults(results, result);

    // Calculate summary statistics
    const endTime = Date.now();
    this.calculateSummaryStatistics(result, endTime - startTime);

    // Log comprehensive results
    this.logScrapingResults(result);

    // Cache the result if postcode is provided (even if partial)
    if (params.postcode) {
      try {
        scrapingCache.cacheBusinessResult(
          params.business.name,
          params.postcode,
          result,
          CACHE_TTL_SECONDS
        );
        logger.debug(`Cached result for ${params.business.name} in ${params.postcode} (${result.summary.successfulScrapes + result.summary.partialScrapes}/${scrapingFunctions.length} sources successful)`);
      } catch (error) {
        logger.warn('Failed to cache result:', error);
      }
    }

    return result;
  }

  private processScrapingResults(
    results: Array<{ name: string; result?: ScrapeResult; error?: Error }>,
    aggregatedResult: AggregatedResult
  ): void {
    // Process Google Reviews result
    const googleResult = results.find(r => r.name === 'Google Reviews');
    if (googleResult?.result) {
      aggregatedResult.googleReviews = googleResult.result.data || [];
      aggregatedResult.scrapeResults.google = googleResult.result;
      
      if (googleResult.result.warnings) {
        aggregatedResult.summary.warnings.push(...googleResult.result.warnings.map(w => `Google: ${w}`));
      }
    } else if (googleResult?.error) {
      logger.error('Google Reviews scraping failed:', googleResult.error.message);
      aggregatedResult.scrapeResults.google = {
        success: false,
        source: 'google',
        timestamp: new Date(),
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          googleResult.error.message,
          { context: 'Rate limited execution' }
        )
      };
    }

    // Process Facebook result
    const facebookResult = results.find(r => r.name === 'Facebook Posts');
    if (facebookResult?.result) {
      aggregatedResult.facebookPosts = facebookResult.result.data || [];
      aggregatedResult.scrapeResults.facebook = facebookResult.result;
      
      if (facebookResult.result.warnings) {
        aggregatedResult.summary.warnings.push(...facebookResult.result.warnings.map(w => `Facebook: ${w}`));
      }
    } else if (facebookResult?.error) {
      logger.error('Facebook scraping failed:', facebookResult.error.message);
      aggregatedResult.scrapeResults.facebook = {
        success: false,
        source: 'facebook',
        timestamp: new Date(),
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          facebookResult.error.message,
          { context: 'Rate limited execution' }
        )
      };
    }

    // Process Instagram result
    const instagramResult = results.find(r => r.name === 'Instagram Posts');
    if (instagramResult?.result) {
      aggregatedResult.instagramPosts = instagramResult.result.data || [];
      aggregatedResult.scrapeResults.instagram = instagramResult.result;
      
      if (instagramResult.result.warnings) {
        aggregatedResult.summary.warnings.push(...instagramResult.result.warnings.map(w => `Instagram: ${w}`));
      }
    } else if (instagramResult?.error) {
      logger.error('Instagram scraping failed:', instagramResult.error.message);
      aggregatedResult.scrapeResults.instagram = {
        success: false,
        source: 'instagram',
        timestamp: new Date(),
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          instagramResult.error.message,
          { context: 'Rate limited execution' }
        )
      };
    }

    // Process Media result
    const mediaResult = results.find(r => r.name === 'Media Mentions');
    if (mediaResult?.result) {
      aggregatedResult.mediaMentions = mediaResult.result.data || [];
      aggregatedResult.scrapeResults.media = mediaResult.result;
      
      if (mediaResult.result.warnings) {
        aggregatedResult.summary.warnings.push(...mediaResult.result.warnings.map(w => `Media: ${w}`));
      }
    } else if (mediaResult?.error) {
      logger.error('Media scraping failed:', mediaResult.error.message);
      aggregatedResult.scrapeResults.media = {
        success: false,
        source: 'media',
        timestamp: new Date(),
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          mediaResult.error.message,
          { context: 'Rate limited execution' }
        )
      };
    }
  }

  private calculateSummaryStatistics(result: AggregatedResult, totalDuration: number): void {
    result.summary.totalReviews = result.googleReviews.length;
    result.summary.totalPosts = result.facebookPosts.length + result.instagramPosts.length;
    result.summary.totalMentions = result.mediaMentions.length;
    
    // Count successful, partial, and failed scrapes
    Object.values(result.scrapeResults).forEach(scrapeResult => {
      if (scrapeResult.success) {
        if (scrapeResult.partialResults) {
          result.summary.partialScrapes++;
        } else {
          result.summary.successfulScrapes++;
        }
      } else {
        result.summary.failedScrapes++;
      }
      
      // Set duration if not already provided
      if (!scrapeResult.duration) {
        scrapeResult.duration = Math.round(totalDuration / 4);
      }
    });

    result.summary.totalDuration = totalDuration;
  }

  private logScrapingResults(result: AggregatedResult): void {
    const { summary } = result;
    
    logger.info(`Aggregated scraping completed in ${summary.totalDuration}ms`);
    logger.info(`Results: ${summary.totalReviews} reviews, ${summary.totalPosts} posts, ${summary.totalMentions} mentions`);
    logger.debug(`Success rate: ${summary.successfulScrapes} successful, ${summary.partialScrapes} partial, ${summary.failedScrapes} failed`);

    if (summary.warnings.length > 0) {
      logger.warn(`Warnings (${summary.warnings.length}): ${summary.warnings.join('; ')}`);
    }

    Object.entries(result.scrapeResults).forEach(([source, scrapeResult]) => {
      if (!scrapeResult.success && scrapeResult.error) {
        const error = scrapeResult.error;
        const userFriendlyMsg = ScrapingErrorHandler.getUserFriendlyMessage(error);
        logger.warn(`${source} failed: ${error.message} (${userFriendlyMsg})`);
      }
    });

    logger.debug(`Final rate limiter status: ${JSON.stringify(rateLimitedScraper.getStatus())}`);
  }

  private async scrapeGoogleReviews(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      logger.debug('Scraping Google Reviews...');
      
      if (!params.business.placeId) {
        return {
          success: false,
          error: ScrapingErrorHandler.createScrapingError(
            ScrapingErrorType.INVALID_PARAMETERS,
            'Google Reviews scraping requires placeId',
            { businessName: params.business.name }
          ),
          source: 'google',
          timestamp: new Date(),
          duration: Date.now() - startTime
        };
      }

      return await googleReviewsScraper.scrapeReviews(
        params.business.placeId,
        params.maxReviews || 5
      );
      
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Google Reviews scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          error instanceof Error ? error.message : 'Unknown error',
          { businessName: params.business.name, placeId: params.business.placeId }
        ),
        source: 'google',
        timestamp: new Date(),
        duration
      };
    }
  }

  private async scrapeFacebookPosts(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      logger.debug('Scraping Facebook Posts...');
      
      return await facebookScraper.scrapeFacebookPosts({
        businessName: params.business.name
      });
      
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Facebook scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          error instanceof Error ? error.message : 'Unknown error',
          { businessName: params.business.name }
        ),
        source: 'facebook',
        timestamp: new Date(),
        duration
      };
    }
  }

  private async scrapeInstagramPosts(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      logger.debug('Scraping Instagram Posts...');
      
      return await instagramScraper.scrapeInstagramPosts({
        businessName: params.business.name
      });
      
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Instagram scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          error instanceof Error ? error.message : 'Unknown error',
          { businessName: params.business.name }
        ),
        source: 'instagram',
        timestamp: new Date(),
        duration
      };
    }
  }

  private async scrapeMediaMentions(params: AggregatorParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    
    try {
      logger.debug('Scraping Media Mentions...');
      
      return await mediaScraper.scrapeMediaMentions({
        businessName: params.business.name,
        location: params.location
      });
      
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Media scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          error instanceof Error ? error.message : 'Unknown error',
          { businessName: params.business.name, location: params.location }
        ),
        source: 'media',
        timestamp: new Date(),
        duration
      };
    }
  }

  /**
   * Convert aggregated result to BusinessDetail format
   * Enhanced to include error information in lastScraped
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
        google: aggregatedResult.scrapeResults.google.success || aggregatedResult.scrapeResults.google.partialResults
          ? aggregatedResult.scrapeResults.google.timestamp 
          : undefined,
        facebook: aggregatedResult.scrapeResults.facebook.success || aggregatedResult.scrapeResults.facebook.partialResults
          ? aggregatedResult.scrapeResults.facebook.timestamp 
          : undefined,
        instagram: aggregatedResult.scrapeResults.instagram.success || aggregatedResult.scrapeResults.instagram.partialResults
          ? aggregatedResult.scrapeResults.instagram.timestamp 
          : undefined,
        media: aggregatedResult.scrapeResults.media.success || aggregatedResult.scrapeResults.media.partialResults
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
   * Enhanced with error handling
   */
  async scrapeSelected(
    params: AggregatorParams,
    selectedSources: ('google' | 'facebook' | 'instagram' | 'media')[]
  ): Promise<Partial<AggregatedResult>> {
    logger.debug(`Running selective scraping for sources: ${selectedSources.join(', ')}`);
    
    const result: Partial<AggregatedResult> = {
      business: params.business,
      timestamp: new Date(),
      scrapeResults: {} as any,
      summary: {
        totalReviews: 0,
        totalPosts: 0,
        totalMentions: 0,
        successfulScrapes: 0,
        failedScrapes: 0,
        partialScrapes: 0,
        totalDuration: 0,
        warnings: []
      }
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

    // Process results with enhanced error handling
    const tempResult = {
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
      summary: result.summary!,
      timestamp: new Date(),
      fromCache: false
    };

    this.processScrapingResults(results, tempResult);

    // Copy relevant results back
    if (selectedSources.includes('google')) {
      result.googleReviews = tempResult.googleReviews;
      result.scrapeResults!.google = tempResult.scrapeResults.google;
    }
    if (selectedSources.includes('facebook')) {
      result.facebookPosts = tempResult.facebookPosts;
      result.scrapeResults!.facebook = tempResult.scrapeResults.facebook;
    }
    if (selectedSources.includes('instagram')) {
      result.instagramPosts = tempResult.instagramPosts;
      result.scrapeResults!.instagram = tempResult.scrapeResults.instagram;
    }
    if (selectedSources.includes('media')) {
      result.mediaMentions = tempResult.mediaMentions;
      result.scrapeResults!.media = tempResult.scrapeResults.media;
    }

    result.summary = tempResult.summary;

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

  /**
   * Get detailed error information for debugging
   */
  getErrorSummary(result: AggregatedResult): {
    hasErrors: boolean;
    hasWarnings: boolean;
    errorCount: number;
    warningCount: number;
    errors: Array<{ source: string; type: string; message: string; userFriendly: string }>;
    warnings: string[];
  } {
    const errors: Array<{ source: string; type: string; message: string; userFriendly: string }> = [];
    
    Object.entries(result.scrapeResults).forEach(([source, scrapeResult]) => {
      if (!scrapeResult.success && scrapeResult.error) {
        errors.push({
          source,
          type: scrapeResult.error.type,
          message: scrapeResult.error.message,
          userFriendly: ScrapingErrorHandler.getUserFriendlyMessage(scrapeResult.error)
        });
      }
    });

    return {
      hasErrors: errors.length > 0,
      hasWarnings: result.summary.warnings.length > 0,
      errorCount: errors.length,
      warningCount: result.summary.warnings.length,
      errors,
      warnings: result.summary.warnings
    };
  }
}

export const scrapingAggregator = new ScrapingAggregator();