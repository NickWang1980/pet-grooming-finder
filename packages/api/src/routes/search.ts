import express from 'express';
import { z } from 'zod';
import { googlePlacesService } from '../services/google-places.js';
import { scrapingCache } from '../services/cache.js';
import { SearchResult, ApiResponse } from '@pet-grooming-finder/shared';
import { logger } from '../utils/logger.js';

const router = express.Router();

// Validation schema
const searchSchema = z.object({
  query: z.string().optional(),
  postcode: z.string().min(1, 'Postcode is required'),
  radius: z.number().min(100).max(50000).optional().default(10000), // 100m to 50km
  bypassCache: z.boolean().optional().default(false), // Force fresh search
});

/**
 * POST /api/search
 * Search for pet grooming businesses
 * Uses cache for search results to avoid repeated Google Places API calls
 */
router.post('/', async (req, res) => {
  try {
    // Validate request body
    const validationResult = searchSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      const response: ApiResponse<null> = {
        success: false,
        error: `Validation error: ${validationResult.error.errors.map(e => e.message).join(', ')}`,
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const { query, postcode, radius, bypassCache } = validationResult.data;

    logger.debug(`Searching for pet groomers near ${postcode}`, { query, radius, bypassCache });

    // Generate cache key for the search
    const searchCacheKey = scrapingCache.generateKey(
      `search_${query || 'pet-groomers'}_${radius}`,
      postcode
    );

    // Check cache first (unless bypassed)
    if (!bypassCache) {
      const cachedSearch = scrapingCache.get<SearchResult>(`search_${searchCacheKey}`);
      
      if (cachedSearch) {
        logger.debug(`Serving cached search results for ${postcode}`);
        
        const response: ApiResponse<SearchResult> = {
          success: true,
          data: cachedSearch,
          timestamp: new Date(),
        };

        res.set('X-Cache-Status', 'HIT');
        res.json(response);
        return;
      }
    }

    logger.debug(`No cache hit, performing fresh search for ${postcode}`);

    // Search for businesses using Google Places API
    const businesses = await googlePlacesService.searchPetGroomers({
      query,
      postcode,
      radius,
    });

    // Get geocoded postcode location for search center
    const postcodeLocation = await googlePlacesService.geocodePostcode(postcode);

    const searchResult: SearchResult = {
      businesses,
      totalResults: businesses.length,
      searchRadius: radius,
      searchCenter: {
        lat: postcodeLocation.lat,
        lng: postcodeLocation.lng,
      },
      timestamp: new Date(),
    };

    // Cache the search result for 15 minutes (shorter than business data)
    // This prevents repeated identical searches while keeping data relatively fresh
    try {
      scrapingCache.set(`search_${searchCacheKey}`, searchResult, 900); // 15 minutes
      logger.debug(`Cached search results for ${postcode}`);
    } catch (error) {
      logger.warn('Failed to cache search result:', error);
    }

    const response: ApiResponse<SearchResult> = {
      success: true,
      data: searchResult,
      timestamp: new Date(),
    };

    res.set('X-Cache-Status', 'MISS');
    logger.info(`Found ${businesses.length} businesses near ${postcode}`);
    res.json(response);

  } catch (error) {
    console.error('Search error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Internal server error',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

/**
 * GET /api/search/cache/check/:postcode
 * Check if search results are cached for a specific postcode
 */
router.get('/cache/check/:postcode', (req, res) => {
  try {
    const { postcode } = req.params;
    const { query, radius } = req.query;

    if (!postcode) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Postcode is required',
        timestamp: new Date(),
      };
      return res.status(400).json(response);
    }

    const searchCacheKey = scrapingCache.generateKey(
      `search_${(query as string) || 'pet-groomers'}_${(radius as string) || '10000'}`,
      postcode
    );

    const isCached = scrapingCache.has(`search_${searchCacheKey}`);

    const response: ApiResponse<{ cached: boolean; key: string }> = {
      success: true,
      data: {
        cached: isCached,
        key: searchCacheKey
      },
      timestamp: new Date(),
    };

    res.json(response);
  } catch (error) {
    console.error('Cache check error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to check cache',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

export default router;