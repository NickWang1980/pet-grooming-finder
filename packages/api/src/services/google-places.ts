import { Client } from '@googlemaps/google-maps-services-js';
import { Business } from '@pet-grooming-finder/shared';
import { googleMapsScraper } from '../scraper/google-maps-scraper.js';

export interface PlacesSearchParams {
  query?: string;
  postcode: string;
  radius?: number; // in meters, max 50000
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  formatted_address: string;
}

class GooglePlacesService {
  private client: Client;
  private apiKey: string;
  private useApiKey: boolean;

  constructor() {
    this.client = new Client({});
    this.apiKey = process.env.GOOGLE_MAPS_API_KEY || '';
    this.useApiKey = !!this.apiKey;
    
    if (!this.apiKey) {
      console.warn('⚠️ Google Maps API key not found - will use scraping fallback');
    } else {
      console.log('✅ Google Maps API key found');
    }
  }

  /**
   * Geocode a postcode to get lat/lng coordinates
   */
  async geocodePostcode(postcode: string): Promise<GeocodeResult> {
    if (!this.useApiKey) {
      // Fallback: return approximate coordinates for UK postcodes
      return this.approximateGeocodeUK(postcode);
    }

    try {
      const response = await this.client.geocode({
        params: {
          address: postcode,
          key: this.apiKey,
        },
      });

      if (response.data.status === 'OK' && response.data.results.length > 0) {
        const result = response.data.results[0];
        return {
          lat: result.geometry.location.lat,
          lng: result.geometry.location.lng,
          formatted_address: result.formatted_address,
        };
      } else {
        throw new Error(`Geocoding failed: ${response.data.status}`);
      }
    } catch (error) {
      console.error('Geocoding error:', error);
      // Fallback to approximate geocoding
      return this.approximateGeocodeUK(postcode);
    }
  }

  /**
   * Search for pet grooming businesses near a location
   */
  async searchPetGroomers(params: PlacesSearchParams): Promise<Business[]> {
    if (!this.useApiKey) {
      console.log('🕷️ Using scraping fallback for Google Maps search');
      return await googleMapsScraper.searchPetGroomers(params);
    }

    try {
      // First, geocode the postcode
      const location = await this.geocodePostcode(params.postcode);
      
      // Build search query
      const query = params.query 
        ? `${params.query} pet grooming` 
        : 'pet grooming dog grooming cat grooming';

      // Search for places
      const response = await this.client.textSearch({
        params: {
          query,
          location: `${location.lat},${location.lng}`,
          radius: params.radius || 10000, // Default 10km radius
          type: 'establishment' as any,
          key: this.apiKey,
        },
      });

      if (response.data.status === 'OK') {
        const businesses: Business[] = [];
        
        for (const place of response.data.results) {
          // Filter for pet grooming related businesses
          if (this.isPetGroomingBusiness(place)) {
            const business: Business = {
              id: place.place_id || `temp-${Date.now()}-${Math.random()}`,
              placeId: place.place_id,
              name: place.name || 'Unknown Business',
              address: place.formatted_address || 'Address not available',
              rating: place.rating,
              totalReviews: place.user_ratings_total,
              priceLevel: place.price_level,
              location: {
                lat: place.geometry?.location?.lat || 0,
                lng: place.geometry?.location?.lng || 0,
              },
              photoUrl: place.photos?.[0] ? this.getPhotoUrl(place.photos[0].photo_reference) : undefined,
              isOpen: place.opening_hours?.open_now,
            };
            
            businesses.push(business);
          }
        }

        return businesses.sort((a, b) => (b.rating || 0) - (a.rating || 0));
      } else {
        console.warn(`Places API returned status: ${response.data.status}, falling back to scraping`);
        return await googleMapsScraper.searchPetGroomers(params);
      }
    } catch (error) {
      console.error('Places search error:', error);
      console.log('🕷️ Falling back to scraping due to API error');
      return await googleMapsScraper.searchPetGroomers(params);
    }
  }

  /**
   * Get details for a specific place
   */
  async getPlaceDetails(placeId: string): Promise<Partial<Business> | null> {
    if (!this.useApiKey) {
      console.warn('Cannot get place details without API key');
      return null;
    }

    try {
      const response = await this.client.placeDetails({
        params: {
          place_id: placeId,
          fields: [
            'place_id',
            'name',
            'formatted_address',
            'formatted_phone_number',
            'website',
            'rating',
            'user_ratings_total',
            'price_level',
            'geometry',
            'photos',
            'opening_hours',
            'types'
          ],
          key: this.apiKey,
        },
      });

      if (response.data.status === 'OK' && response.data.result) {
        const place = response.data.result;
        
        return {
          id: place.place_id || `temp-${Date.now()}`,
          placeId: place.place_id,
          name: place.name,
          address: place.formatted_address,
          phone: place.formatted_phone_number,
          website: place.website,
          rating: place.rating,
          totalReviews: place.user_ratings_total,
          priceLevel: place.price_level,
          location: place.geometry?.location ? {
            lat: place.geometry.location.lat,
            lng: place.geometry.location.lng,
          } : { lat: 0, lng: 0 },
          photoUrl: place.photos?.[0] ? this.getPhotoUrl(place.photos[0].photo_reference) : undefined,
          isOpen: place.opening_hours?.open_now,
          hours: place.opening_hours?.weekday_text,
        };
      }

      return null;
    } catch (error) {
      console.error('Place details error:', error);
      return null;
    }
  }

  /**
   * Check if a place is likely a pet grooming business
   */
  private isPetGroomingBusiness(place: any): boolean {
    const name = place.name?.toLowerCase() || '';
    const types = place.types || [];
    
    // Check if name contains pet grooming keywords
    const groomingKeywords = [
      'pet grooming', 'dog grooming', 'cat grooming', 'pet salon',
      'dog wash', 'pet spa', 'grooming', 'pet care', 'dog salon',
      'mobile grooming', 'pet services', 'poodle', 'pet parlour',
      'pet parlor', 'dog day care', 'pet daycare'
    ];
    
    const hasGroomingKeyword = groomingKeywords.some(keyword => 
      name.includes(keyword)
    );
    
    // Check business types
    const relevantTypes = [
      'pet_store',
      'veterinary_care',
      'establishment'
    ];
    
    const hasRelevantType = types.some((type: string) => 
      relevantTypes.includes(type)
    );

    // Must have grooming keyword, or be a pet store with reasonable rating
    return hasGroomingKeyword || (hasRelevantType && (place.rating || 0) >= 3.0);
  }

  /**
   * Generate photo URL from photo reference
   */
  private getPhotoUrl(photoReference: string, maxWidth: number = 400): string {
    return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=${maxWidth}&photo_reference=${photoReference}&key=${this.apiKey}`;
  }

  /**
   * Approximate geocoding for UK postcodes (fallback when API not available)
   */
  private approximateGeocodeUK(postcode: string): GeocodeResult {
    // This is a very basic approximation - in a real app you'd want a proper geocoding service
    // For now, return coordinates roughly in the center of UK
    const normalized = postcode.toUpperCase().replace(/\s+/g, '');
    
    // Basic postcode area mapping (very rough approximation)
    const postcodeAreas: { [key: string]: { lat: number; lng: number } } = {
      'B': { lat: 52.4862, lng: -1.8904 }, // Birmingham
      'M': { lat: 53.4808, lng: -2.2426 }, // Manchester
      'L': { lat: 53.4084, lng: -2.9916 }, // Liverpool
      'LS': { lat: 53.8008, lng: -1.5491 }, // Leeds
      'S': { lat: 53.3811, lng: -1.4701 }, // Sheffield
      'E': { lat: 51.5074, lng: -0.1278 }, // East London
      'W': { lat: 51.5074, lng: -0.1778 }, // West London
      'N': { lat: 51.5574, lng: -0.1278 }, // North London
      'SW': { lat: 51.4574, lng: -0.1778 }, // Southwest London
      'SE': { lat: 51.4574, lng: -0.0778 }, // Southeast London
      'NW': { lat: 51.5574, lng: -0.1778 }, // Northwest London
    };

    const area = normalized.substring(0, 2);
    const coords = postcodeAreas[area] || 
                  postcodeAreas[normalized.substring(0, 1)] ||
                  { lat: 52.3555, lng: -1.1743 }; // Center of England

    return {
      lat: coords.lat + (Math.random() - 0.5) * 0.1, // Add some randomness
      lng: coords.lng + (Math.random() - 0.5) * 0.1,
      formatted_address: `${postcode}, UK`,
    };
  }
}

export const googlePlacesService = new GooglePlacesService();