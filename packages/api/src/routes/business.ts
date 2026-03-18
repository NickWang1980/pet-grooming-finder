import express from 'express';
import { z } from 'zod';
import { googleReviewsScraper } from '../scraper/google-reviews-scraper.js';
import { facebookScraper } from '../scraper/facebook-scraper.js';
import { instagramScraper } from '../scraper/instagram-scraper.js';
import { mediaScraper } from '../scraper/media-scraper.js';
import { scrapingAggregator } from '../scraper/aggregator.js';
import { googlePlacesService } from '../services/google-places.js';
import { scrapingCache, cacheManager } from '../services/cache.js';
import { GoogleReview, FacebookPost, InstagramPost, MediaMention, BusinessDetail, ApiResponse } from '@pet-grooming-finder/shared';

const router = express.Router();

// Validation schema for placeId
const placeIdSchema = z.object({
  placeId: z.string().min(1, 'Place ID is required'),
});

// Validation schema for business name
const businessNameSchema = z.object({
  businessName: z.string().min(1, 'Business name is required'),
  postcode: z.string().optional(), // For caching
});

// Validation schema for media scraping
const mediaScrapingSchema = z.object({
  businessName: z.string().min(1, 'Business name is required'),
  location: z.string().optional(),
  postcode: z.string().optional(), // For caching
});

// Query parameters schema for reviews
const reviewsQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(20).optional().default(5),
});

// Business detail query parameters
const businessDetailQuerySchema = z.object({
  postcode: z.string().optional(), // For caching
  bypassCache: z.coerce.boolean().optional().default(false), // Force fresh data
});

/**
 * GET /api/business/:placeId/reviews
 * Get Google Maps reviews for a business by placeId
 */
router.get('/:placeId/reviews', async (req, res) => {
  try {
    // Validate path parameters
    const paramValidation = placeIdSchema.safeParse(req.params);
    if (!paramValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid place ID: ${paramValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    // Validate query parameters
    const queryValidation = reviewsQuerySchema.safeParse(req.query);
    if (!queryValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid query parameters: ${queryValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const { placeId } = paramValidation.data;
    const { limit } = queryValidation.data;

    console.log(`🔍 Fetching reviews for business with place ID: ${placeId} (limit: ${limit})`);

    // Scrape reviews using Playwright
    const reviews = await googleReviewsScraper.scrapeReviews(placeId, limit);

    const response: ApiResponse<GoogleReview[]> = {
      success: true,
      data: reviews,
      timestamp: new Date(),
    };

    console.log(`✅ Retrieved ${reviews.length} reviews for place ${placeId}`);
    res.json(response);

  } catch (error) {
    console.error('Reviews fetch error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch reviews',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/facebook-posts
 * Get Facebook posts for a business by business name
 */
router.post('/facebook-posts', async (req, res) => {
  try {
    // Validate request body
    const bodyValidation = businessNameSchema.safeParse(req.body);
    if (!bodyValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid request body: ${bodyValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const { businessName, postcode } = bodyValidation.data;

    console.log(`🔍 Fetching Facebook posts for business: ${businessName}${postcode ? ` in ${postcode}` : ''}`);

    // Check cache first if postcode is provided
    if (postcode) {
      const cacheKey = scrapingCache.generateKey(businessName, postcode);
      const cachedPosts = scrapingCache.get<FacebookPost[]>(`fb_${cacheKey}`);
      
      if (cachedPosts) {
        console.log(`🎯 Serving cached Facebook posts for ${businessName}`);
        const response: ApiResponse<FacebookPost[]> = {
          success: true,
          data: cachedPosts,
          timestamp: new Date(),
        };
        return res.json(response);
      }
    }

    // Scrape Facebook posts using Playwright
    const posts = await facebookScraper.scrapeFacebookPosts({ businessName });

    // Cache the result if postcode is provided
    if (postcode) {
      const cacheKey = scrapingCache.generateKey(businessName, postcode);
      scrapingCache.set(`fb_${cacheKey}`, posts, 3600); // 1 hour TTL
    }

    const response: ApiResponse<FacebookPost[]> = {
      success: true,
      data: posts,
      timestamp: new Date(),
    };

    console.log(`✅ Retrieved ${posts.length} Facebook posts for ${businessName}`);
    res.json(response);

  } catch (error) {
    console.error('Facebook posts fetch error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch Facebook posts',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/instagram-posts
 * Get Instagram posts for a business by business name
 */
router.post('/instagram-posts', async (req, res) => {
  try {
    // Validate request body
    const bodyValidation = businessNameSchema.safeParse(req.body);
    if (!bodyValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid request body: ${bodyValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const { businessName, postcode } = bodyValidation.data;

    console.log(`🔍 Fetching Instagram posts for business: ${businessName}${postcode ? ` in ${postcode}` : ''}`);

    // Check cache first if postcode is provided
    if (postcode) {
      const cacheKey = scrapingCache.generateKey(businessName, postcode);
      const cachedPosts = scrapingCache.get<InstagramPost[]>(`ig_${cacheKey}`);
      
      if (cachedPosts) {
        console.log(`🎯 Serving cached Instagram posts for ${businessName}`);
        const response: ApiResponse<InstagramPost[]> = {
          success: true,
          data: cachedPosts,
          timestamp: new Date(),
        };
        return res.json(response);
      }
    }

    // Scrape Instagram posts using Playwright
    const posts = await instagramScraper.scrapeInstagramPosts({ businessName });

    // Cache the result if postcode is provided
    if (postcode) {
      const cacheKey = scrapingCache.generateKey(businessName, postcode);
      scrapingCache.set(`ig_${cacheKey}`, posts, 3600); // 1 hour TTL
    }

    const response: ApiResponse<InstagramPost[]> = {
      success: true,
      data: posts,
      timestamp: new Date(),
    };

    console.log(`✅ Retrieved ${posts.length} Instagram posts for ${businessName}`);
    res.json(response);

  } catch (error) {
    console.error('Instagram posts fetch error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch Instagram posts',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/media-mentions
 * Get online media mentions for a business by business name
 */
router.post('/media-mentions', async (req, res) => {
  try {
    // Validate request body
    const bodyValidation = mediaScrapingSchema.safeParse(req.body);
    if (!bodyValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid request body: ${bodyValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const { businessName, location, postcode } = bodyValidation.data;

    console.log(`🔍 Fetching media mentions for business: ${businessName}${location ? ` in ${location}` : ''}${postcode ? ` (${postcode})` : ''}`);

    // Check cache first if postcode is provided
    if (postcode) {
      const cacheKey = scrapingCache.generateKey(businessName, postcode);
      const cachedMentions = scrapingCache.get<MediaMention[]>(`media_${cacheKey}`);
      
      if (cachedMentions) {
        console.log(`🎯 Serving cached media mentions for ${businessName}`);
        const response: ApiResponse<MediaMention[]> = {
          success: true,
          data: cachedMentions,
          timestamp: new Date(),
        };
        return res.json(response);
      }
    }

    // Scrape media mentions using Playwright
    const mentions = await mediaScraper.scrapeMediaMentions({ 
      businessName, 
      location 
    });

    // Cache the result if postcode is provided
    if (postcode) {
      const cacheKey = scrapingCache.generateKey(businessName, postcode);
      scrapingCache.set(`media_${cacheKey}`, mentions, 3600); // 1 hour TTL
    }

    const response: ApiResponse<MediaMention[]> = {
      success: true,
      data: mentions,
      timestamp: new Date(),
    };

    console.log(`✅ Retrieved ${mentions.length} media mentions for ${businessName}`);
    res.json(response);

  } catch (error) {
    console.error('Media mentions fetch error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch media mentions',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * GET /api/business/:placeId
 * Get full business details with aggregated social media data
 * Supports caching with postcode and bypass options
 * NOW WITH RATE LIMITING AND RETRY LOGIC!
 */
router.get('/:placeId', async (req, res) => {
  try {
    const paramValidation = placeIdSchema.safeParse(req.params);
    if (!paramValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid place ID: ${paramValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const queryValidation = businessDetailQuerySchema.safeParse(req.query);
    if (!queryValidation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid query parameters: ${queryValidation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const { placeId } = paramValidation.data;
    const { postcode, bypassCache } = queryValidation.data;

    console.log(`🔍 Fetching full business details for place ID: ${placeId}${postcode ? ` in ${postcode}` : ''}${bypassCache ? ' (bypassing cache)' : ''}`);

    // Get rate limiter status for logging
    const rateLimiterStatus = scrapingAggregator.getRateLimiterStatus();
    console.log(`📊 Rate limiter status before scraping: ${JSON.stringify(rateLimiterStatus)}`);

    // Get basic business info from Google Places
    const placeDetails = await googlePlacesService.getPlaceDetails(placeId);

    const businessName = placeDetails?.name || 'Unknown Business';
    const businessAddress = placeDetails?.address || '';

    // Extract postcode from address if not provided and address is available
    let effectivePostcode = postcode;
    if (!effectivePostcode && businessAddress) {
      const postcodeMatch = businessAddress.match(/\b([A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2})\b/i);
      if (postcodeMatch) {
        effectivePostcode = postcodeMatch[1];
        console.log(`📍 Extracted postcode from address: ${effectivePostcode}`);
      }
    }

    // Run all scrapers in parallel via the aggregator with RATE LIMITING
    const aggregatedResult = await scrapingAggregator.scrapeAllSources({
      business: {
        name: businessName,
        address: businessAddress,
        placeId,
      },
      postcode: effectivePostcode,
      bypassCache,
    });

    // Get final rate limiter status
    const finalRateLimiterStatus = scrapingAggregator.getRateLimiterStatus();
    console.log(`📊 Rate limiter status after scraping: ${JSON.stringify(finalRateLimiterStatus)}`);

    // Convert to BusinessDetail format
    const businessDetail = scrapingAggregator.toBusinessDetail(
      aggregatedResult,
      placeDetails || undefined
    );

    const response: ApiResponse<BusinessDetail> = {
      success: true,
      data: businessDetail,
      timestamp: new Date(),
    };

    // Add cache status and rate limiting info to response headers
    if (aggregatedResult.fromCache) {
      res.set('X-Cache-Status', 'HIT');
    } else {
      res.set('X-Cache-Status', 'MISS');
    }
    
    // Add rate limiting info to headers
    res.set('X-Rate-Limit-Max', rateLimiterStatus.maxConcurrent.toString());
    res.set('X-Rate-Limit-Used', finalRateLimiterStatus.inUse.toString());
    res.set('X-Rate-Limit-Available', finalRateLimiterStatus.available.toString());

    console.log(`✅ Retrieved full details for ${businessName}${aggregatedResult.fromCache ? ' (from cache)' : ' (fresh scraping with rate limiting)'}`);
    res.json(response);

  } catch (error) {
    console.error('Business detail fetch error:', error);

    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch business details',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * GET /api/business/rate-limiter/status
 * Get current rate limiter status for monitoring
 */
router.get('/rate-limiter/status', (req, res) => {
  try {
    const status = scrapingAggregator.getRateLimiterStatus();
    const config = scrapingAggregator.getRateLimiterConfig();
    
    const response: ApiResponse<any> = {
      success: true,
      data: {
        status,
        config,
        timestamp: new Date()
      },
      timestamp: new Date(),
    };

    res.json(response);
  } catch (error) {
    console.error('Rate limiter status error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get rate limiter status',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/rate-limiter/config
 * Update rate limiter configuration
 */
router.post('/rate-limiter/config', async (req, res) => {
  try {
    const configSchema = z.object({
      maxConcurrent: z.number().min(1).max(10).optional(),
      timeoutMs: z.number().min(1000).max(60000).optional(),
      retryAttempts: z.number().min(1).max(5).optional(),
      baseDelayMs: z.number().min(100).max(5000).optional(),
    });

    const validation = configSchema.safeParse(req.body);
    if (!validation.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Invalid configuration: ${validation.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const oldConfig = scrapingAggregator.getRateLimiterConfig();
    scrapingAggregator.updateRateLimiterConfig(validation.data);
    const newConfig = scrapingAggregator.getRateLimiterConfig();
    
    const response: ApiResponse<any> = {
      success: true,
      data: {
        message: 'Rate limiter configuration updated',
        oldConfig,
        newConfig,
        changes: validation.data
      },
      timestamp: new Date(),
    };

    console.log(`🔄 Rate limiter config updated: ${JSON.stringify(validation.data)}`);
    res.json(response);
  } catch (error) {
    console.error('Rate limiter config update error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update rate limiter configuration',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/rate-limiter/clear
 * Clear rate limiter (cancel all pending operations)
 */
router.post('/rate-limiter/clear', (req, res) => {
  try {
    scrapingAggregator.clearRateLimiter();
    
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: 'Rate limiter cleared successfully (all pending operations cancelled)' },
      timestamp: new Date(),
    };

    console.log('🧹 Rate limiter cleared');
    res.json(response);
  } catch (error) {
    console.error('Rate limiter clear error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to clear rate limiter',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * GET /api/business/cache/stats
 * Get cache statistics for monitoring
 */
router.get('/cache/stats', (req, res) => {
  try {
    const stats = cacheManager.getStats();
    const health = cacheManager.healthCheck();
    
    const response: ApiResponse<any> = {
      success: true,
      data: {
        cache: stats,
        health,
        validKeys: cacheManager.getValidKeys().slice(0, 20), // Show first 20 keys
        totalKeys: cacheManager.getValidKeys().length
      },
      timestamp: new Date(),
    };

    res.json(response);
  } catch (error) {
    console.error('Cache stats error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get cache stats',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/cache/clear
 * Clear all cache entries
 */
router.post('/cache/clear', (req, res) => {
  try {
    cacheManager.clear();
    
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: 'Cache cleared successfully' },
      timestamp: new Date(),
    };

    res.json(response);
  } catch (error) {
    console.error('Cache clear error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to clear cache',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * POST /api/business/cache/cleanup
 * Manually trigger cache cleanup
 */
router.post('/cache/cleanup', (req, res) => {
  try {
    const removedCount = cacheManager.cleanup();
    
    const response: ApiResponse<{ removedCount: number }> = {
      success: true,
      data: { removedCount },
      timestamp: new Date(),
    };

    res.json(response);
  } catch (error) {
    console.error('Cache cleanup error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to cleanup cache',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

export default router;