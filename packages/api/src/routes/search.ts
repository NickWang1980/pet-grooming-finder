import express from 'express';
import { z } from 'zod';
import { googlePlacesService } from '../services/google-places.js';
import { SearchResult, ApiResponse } from '@pet-grooming-finder/shared';

const router = express.Router();

// Validation schema
const searchSchema = z.object({
  query: z.string().optional(),
  postcode: z.string().min(1, 'Postcode is required'),
  radius: z.number().min(100).max(50000).optional().default(10000), // 100m to 50km
});

/**
 * POST /api/search
 * Search for pet grooming businesses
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

    const { query, postcode, radius } = validationResult.data;

    console.log(`🔍 Searching for pet groomers near ${postcode}`, { query, radius });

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

    const response: ApiResponse<SearchResult> = {
      success: true,
      data: searchResult,
      timestamp: new Date(),
    };

    console.log(`✅ Found ${businesses.length} businesses near ${postcode}`);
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

export default router;