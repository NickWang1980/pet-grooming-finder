import express from 'express';
import { z } from 'zod';
import { googleReviewsScraper } from '../scraper/google-reviews-scraper.js';
import { facebookScraper } from '../scraper/facebook-scraper.js';
import { instagramScraper } from '../scraper/instagram-scraper.js';
import { GoogleReview, FacebookPost, InstagramPost, ApiResponse } from '@pet-grooming-finder/shared';

const router = express.Router();

// Validation schema for placeId
const placeIdSchema = z.object({
  placeId: z.string().min(1, 'Place ID is required'),
});

// Validation schema for business name
const businessNameSchema = z.object({
  businessName: z.string().min(1, 'Business name is required'),
});

// Query parameters schema for reviews
const reviewsQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(20).optional().default(5),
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

    const { businessName } = bodyValidation.data;

    console.log(`🔍 Fetching Facebook posts for business: ${businessName}`);

    // Scrape Facebook posts using Playwright
    const posts = await facebookScraper.scrapeFacebookPosts({ businessName });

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

    const { businessName } = bodyValidation.data;

    console.log(`🔍 Fetching Instagram posts for business: ${businessName}`);

    // Scrape Instagram posts using Playwright
    const posts = await instagramScraper.scrapeInstagramPosts({ businessName });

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
 * GET /api/business/:placeId
 * Get business details by placeId (placeholder for future implementation)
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

    const { placeId } = paramValidation.data;

    // TODO: Implement business detail fetching
    const response: ApiResponse<null> = {
      success: false,
      error: 'Business detail endpoint not yet implemented',
      timestamp: new Date(),
    };

    res.status(501).json(response);

  } catch (error) {
    console.error('Business detail fetch error:', error);
    
    const response: ApiResponse<null> = {
      success: false,
      error: 'Internal server error',
      timestamp: new Date(),
    };

    res.status(500).json(response);
  }
});

export default router;