import { Client } from '@googlemaps/google-maps-services-js';
import { Business } from '@pet-grooming-finder/shared';
import { googleMapsScraper } from '../scraper/google-maps-scraper.js';
import { postcodesIoService } from './postcodes-io.js';
import { logger } from '../utils/logger.js';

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
      logger.warn('Google Maps API key not found - will use scraping fallback');
    } else {
      logger.info('Google Maps API key found');
    }
  }

  /**
   * Geocode a postcode to get lat/lng coordinates
   */
  async geocodePostcode(postcode: string): Promise<GeocodeResult> {
    // Try Google API first if available
    if (this.useApiKey) {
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
        }
      } catch (error) {
        logger.warn('Google geocoding failed, trying postcodes.io:', error);
      }
    }

    // Try postcodes.io (free, no API key)
    try {
      return await postcodesIoService.geocodePostcode(postcode);
    } catch (error) {
      logger.warn('postcodes.io geocoding failed, using static fallback:', error);
    }

    // Last resort: static fallback
    return this.approximateGeocodeUK(postcode);
  }

  /**
   * Search for pet grooming businesses near a location
   */
  async searchPetGroomers(params: PlacesSearchParams): Promise<Business[]> {
    if (!this.useApiKey) {
      logger.info('Using scraping fallback for Google Maps search');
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
        logger.warn(`Places API returned status: ${response.data.status}, falling back to scraping`);
        return await googleMapsScraper.searchPetGroomers(params);
      }
    } catch (error) {
      logger.error('Places search error:', error);
      logger.info('Falling back to scraping due to API error');
      return await googleMapsScraper.searchPetGroomers(params);
    }
  }

  /**
   * Get details for a specific place
   */
  async getPlaceDetails(placeId: string): Promise<Partial<Business> | null> {
    if (!this.useApiKey) {
      logger.info('Using scraping fallback for place details');
      return await googleMapsScraper.getPlaceDetails(placeId);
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
      logger.error('Place details error:', error);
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
    const normalized = postcode.toUpperCase().replace(/\s+/g, '');

    const postcodeAreas: { [key: string]: { lat: number; lng: number } } = {
      'AB': { lat: 57.1497, lng: -2.0943 }, // Aberdeen
      'B': { lat: 52.4862, lng: -1.8904 },  // Birmingham
      'BA': { lat: 51.3751, lng: -2.3617 }, // Bath
      'BB': { lat: 53.7554, lng: -2.4761 }, // Blackburn
      'BD': { lat: 53.7960, lng: -1.7594 }, // Bradford
      'BH': { lat: 50.7192, lng: -1.8808 }, // Bournemouth
      'BL': { lat: 53.5785, lng: -2.4299 }, // Bolton
      'BN': { lat: 50.8225, lng: -0.1372 }, // Brighton
      'BR': { lat: 51.4039, lng: 0.0136 },  // Bromley
      'BS': { lat: 51.4545, lng: -2.5879 }, // Bristol
      'CA': { lat: 54.8951, lng: -2.9382 }, // Carlisle
      'CB': { lat: 52.2053, lng: 0.1218 },  // Cambridge
      'CF': { lat: 51.4816, lng: -3.1791 }, // Cardiff
      'CH': { lat: 53.1905, lng: -2.8908 }, // Chester
      'CM': { lat: 51.7343, lng: 0.4691 },  // Chelmsford
      'CO': { lat: 51.8959, lng: 0.8919 },  // Colchester
      'CR': { lat: 51.3762, lng: -0.0982 }, // Croydon
      'CT': { lat: 51.2802, lng: 1.0789 },  // Canterbury
      'CV': { lat: 52.4068, lng: -1.5197 }, // Coventry
      'CW': { lat: 53.0988, lng: -2.4418 }, // Crewe
      'DA': { lat: 51.4463, lng: 0.2089 },  // Dartford
      'DD': { lat: 56.4620, lng: -2.9707 }, // Dundee
      'DE': { lat: 52.9225, lng: -1.4746 }, // Derby
      'DN': { lat: 53.5228, lng: -1.1285 }, // Doncaster
      'DT': { lat: 50.7136, lng: -2.4376 }, // Dorchester
      'DY': { lat: 52.5086, lng: -2.0817 }, // Dudley
      'E': { lat: 51.5470, lng: -0.0555 },  // East London
      'EC': { lat: 51.5155, lng: -0.0922 }, // East Central London
      'EH': { lat: 55.9533, lng: -3.1883 }, // Edinburgh
      'EN': { lat: 51.6522, lng: -0.0808 }, // Enfield
      'EX': { lat: 50.7184, lng: -3.5339 }, // Exeter
      'FK': { lat: 56.1165, lng: -3.9369 }, // Falkirk
      'FY': { lat: 53.8142, lng: -3.0503 }, // Blackpool
      'G': { lat: 55.8642, lng: -4.2518 },  // Glasgow
      'GL': { lat: 51.8642, lng: -2.2382 }, // Gloucester
      'GU': { lat: 51.2362, lng: -0.5704 }, // Guildford
      'HA': { lat: 51.5802, lng: -0.3372 }, // Harrow
      'HD': { lat: 53.6450, lng: -1.7798 }, // Huddersfield
      'HG': { lat: 53.9921, lng: -1.5418 }, // Harrogate
      'HP': { lat: 51.7523, lng: -0.7475 }, // Hemel Hempstead
      'HR': { lat: 52.0567, lng: -2.7160 }, // Hereford
      'HU': { lat: 53.7457, lng: -0.3367 }, // Hull
      'HX': { lat: 53.7254, lng: -1.8579 }, // Halifax
      'IG': { lat: 51.5587, lng: 0.0705 },  // Ilford
      'IP': { lat: 52.0567, lng: 1.1482 },  // Ipswich
      'KT': { lat: 51.3782, lng: -0.2952 }, // Kingston upon Thames
      'KY': { lat: 56.1110, lng: -3.1593 }, // Kirkcaldy
      'L': { lat: 53.4084, lng: -2.9916 },  // Liverpool
      'LA': { lat: 54.0466, lng: -2.7996 }, // Lancaster
      'LD': { lat: 52.2563, lng: -3.3799 }, // Llandrindod Wells
      'LE': { lat: 52.6369, lng: -1.1398 }, // Leicester
      'LL': { lat: 53.2274, lng: -3.8285 }, // Llandudno
      'LN': { lat: 53.2307, lng: -0.5406 }, // Lincoln
      'LS': { lat: 53.8008, lng: -1.5491 }, // Leeds
      'LU': { lat: 51.8787, lng: -0.4200 }, // Luton
      'M': { lat: 53.4808, lng: -2.2426 },  // Manchester
      'ME': { lat: 51.3886, lng: 0.5474 },  // Medway
      'MK': { lat: 52.0406, lng: -0.7594 }, // Milton Keynes
      'ML': { lat: 55.7749, lng: -3.9992 }, // Motherwell
      'N': { lat: 51.5574, lng: -0.1278 },  // North London
      'NE': { lat: 54.9783, lng: -1.6178 }, // Newcastle
      'NG': { lat: 52.9548, lng: -1.1581 }, // Nottingham
      'NN': { lat: 52.2405, lng: -0.9027 }, // Northampton
      'NP': { lat: 51.5842, lng: -2.9977 }, // Newport
      'NR': { lat: 52.6309, lng: 1.2974 },  // Norwich
      'NW': { lat: 51.5574, lng: -0.1778 }, // Northwest London
      'OL': { lat: 53.5409, lng: -2.1114 }, // Oldham
      'OX': { lat: 51.7520, lng: -1.2577 }, // Oxford
      'PA': { lat: 55.8456, lng: -4.4239 }, // Paisley
      'PE': { lat: 52.5695, lng: -0.2405 }, // Peterborough
      'PH': { lat: 56.3950, lng: -3.4308 }, // Perth
      'PL': { lat: 50.3755, lng: -4.1427 }, // Plymouth
      'PO': { lat: 50.7989, lng: -1.0912 }, // Portsmouth
      'PR': { lat: 53.7632, lng: -2.7031 }, // Preston
      'RG': { lat: 51.4543, lng: -0.9781 }, // Reading
      'RH': { lat: 51.1171, lng: -0.1884 }, // Redhill
      'RM': { lat: 51.5747, lng: 0.1839 },  // Romford
      'S': { lat: 53.3811, lng: -1.4701 },  // Sheffield
      'SA': { lat: 51.6214, lng: -3.9436 }, // Swansea
      'SE': { lat: 51.4574, lng: -0.0778 }, // Southeast London
      'SG': { lat: 51.9032, lng: -0.1975 }, // Stevenage
      'SK': { lat: 53.3915, lng: -2.0940 }, // Stockport
      'SL': { lat: 51.5105, lng: -0.5950 }, // Slough
      'SM': { lat: 51.3618, lng: -0.1945 }, // Sutton
      'SN': { lat: 51.5558, lng: -1.7797 }, // Swindon
      'SO': { lat: 50.9097, lng: -1.4044 }, // Southampton
      'SP': { lat: 51.0688, lng: -1.7945 }, // Salisbury
      'SR': { lat: 54.9069, lng: -1.3838 }, // Sunderland
      'SS': { lat: 51.5405, lng: 0.7077 },  // Southend-on-Sea
      'ST': { lat: 52.9877, lng: -2.1794 }, // Stoke-on-Trent
      'SW': { lat: 51.4574, lng: -0.1778 }, // Southwest London
      'SY': { lat: 52.7078, lng: -2.7536 }, // Shrewsbury
      'TA': { lat: 51.0215, lng: -3.1028 }, // Taunton
      'TD': { lat: 55.5999, lng: -2.4341 }, // Galashiels
      'TF': { lat: 52.6778, lng: -2.4486 }, // Telford
      'TN': { lat: 51.1320, lng: 0.2633 },  // Tunbridge Wells
      'TQ': { lat: 50.4619, lng: -3.5253 }, // Torquay
      'TR': { lat: 50.2632, lng: -5.0510 }, // Truro
      'TS': { lat: 54.5753, lng: -1.2350 }, // Cleveland
      'TW': { lat: 51.4484, lng: -0.3251 }, // Twickenham
      'UB': { lat: 51.5468, lng: -0.4404 }, // Southall
      'W': { lat: 51.5074, lng: -0.1778 },  // West London
      'WA': { lat: 53.3900, lng: -2.5970 }, // Warrington
      'WC': { lat: 51.5178, lng: -0.1180 }, // West Central London
      'WD': { lat: 51.6565, lng: -0.3903 }, // Watford
      'WF': { lat: 53.6833, lng: -1.4977 }, // Wakefield
      'WN': { lat: 53.5440, lng: -2.6325 }, // Wigan
      'WR': { lat: 52.1936, lng: -2.2216 }, // Worcester
      'WS': { lat: 52.5859, lng: -1.9822 }, // Walsall
      'WV': { lat: 52.5870, lng: -2.1288 }, // Wolverhampton
      'YO': { lat: 53.9591, lng: -1.0815 }, // York
    };

    // Try 2-char area first, then 1-char
    const area2 = normalized.substring(0, 2);
    const area1 = normalized.substring(0, 1);
    const coords = postcodeAreas[area2] || postcodeAreas[area1] || { lat: 52.3555, lng: -1.1743 };

    return {
      lat: coords.lat,
      lng: coords.lng,
      formatted_address: `${postcode}, UK`,
    };
  }
}

export const googlePlacesService = new GooglePlacesService();