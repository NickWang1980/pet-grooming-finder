import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { Business } from '@pet-grooming-finder/shared';
import { postcodesIoService, PostcodesIoService } from '../services/postcodes-io.js';
import { logger } from '../utils/logger.js';

export interface GoogleMapsScrapingParams {
  query?: string;
  postcode: string;
  radius?: number;
}

export class GoogleMapsScraper {
  private async createSearchUrl(params: GoogleMapsScrapingParams): Promise<string> {
    const searchQuery = params.query 
      ? `${params.query} pet grooming near ${params.postcode}`
      : `pet grooming near ${params.postcode}`;
    
    return `https://www.google.com/maps/search/${encodeURIComponent(searchQuery)}`;
  }

  async searchPetGroomers(params: GoogleMapsScrapingParams): Promise<Business[]> {
    let page: Page | null = null;

    try {
      logger.info('Starting Google Maps scraping fallback');
      page = await browserManager.createPage();

      const searchUrl = await this.createSearchUrl(params);
      logger.debug(`Navigating to: ${searchUrl}`);

      await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Wait for search results to load - try multiple selectors
      const resultSelectors = [
        '[data-value="Search results"]',
        '[role="feed"]',
        '.Nv2PK',
        '[data-result-index]',
      ];

      let resultsFound = false;
      for (const selector of resultSelectors) {
        try {
          await page.waitForSelector(selector, { timeout: 15000 });
          logger.debug(`Found results with selector: ${selector}`);
          resultsFound = true;
          break;
        } catch {
          continue;
        }
      }

      if (!resultsFound) {
        // Last resort: wait and check if any results appeared
        await page.waitForTimeout(5000);
        const anyResults = await page.locator('[data-result-index]').count();
        if (anyResults === 0) {
          logger.warn('No search results found on Google Maps page');
          return [];
        }
      }

      // Scroll to load more results
      await this.scrollToLoadResults(page);

      // Extract business information
      const businesses = await this.extractBusinessData(page);

      // Geocode businesses that have addresses
      const geocoded = await this.geocodeBusinesses(businesses, params.postcode);

      logger.info(`Scraped ${geocoded.length} businesses from Google Maps`);
      return geocoded;

    } catch (error) {
      logger.error('Google Maps scraping error:', error);
      // Return empty array instead of throwing - allows graceful degradation
      return [];
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }

  private async scrollToLoadResults(page: Page): Promise<void> {
    const containerSelectors = [
      '[data-value="Search results"]',
      '[role="feed"]',
      '.m6QErb.DxyBCb',
    ];

    try {
      for (let i = 0; i < 3; i++) {
        await page.evaluate((selectors) => {
          for (const selector of selectors) {
            const container = document.querySelector(selector);
            if (container) {
              container.scrollTop = container.scrollHeight;
              return;
            }
          }
          // Fallback: scroll the window
          window.scrollBy(0, 1000);
        }, containerSelectors);

        await page.waitForTimeout(2000);
      }
    } catch (error) {
      logger.warn('Could not scroll to load more results:', error);
    }
  }

  private async extractBusinessData(page: Page): Promise<Business[]> {
    return await page.evaluate(() => {
      const businesses: Business[] = [];
      
      // Find all business result elements
      const resultElements = document.querySelectorAll('[data-result-index], .Nv2PK');

      resultElements.forEach((element, index) => {
        try {
          const nameElement = element.querySelector('h3, .qBF1Pd, .fontHeadlineSmall');
          const addressElement = element.querySelector('.W4Efsd:last-child span, .W4Efsd span[title], [data-value]');
          const ratingElement = element.querySelector('.MW4etd, .ZkP5Je');
          const reviewCountElement = element.querySelector('.UY7F9');
          const imageElement = element.querySelector('img[data-src], img[src]');

          const name = nameElement?.textContent?.trim();
          const address = addressElement?.textContent?.trim();
          const ratingText = ratingElement?.textContent?.trim();
          const reviewText = reviewCountElement?.textContent?.trim();

          // Skip if no name (not a valid business)
          if (!name) return;

          // Since we searched for "pet grooming near X", all results are relevant
          // No need for keyword filtering which was dropping valid results

          // Parse rating
          let rating: number | undefined;
          if (ratingText) {
            const ratingMatch = ratingText.match(/(\d+\.?\d*)/);
            if (ratingMatch) {
              rating = parseFloat(ratingMatch[1]);
            }
          }
          
          // Parse review count
          let totalReviews: number | undefined;
          if (reviewText) {
            const reviewMatch = reviewText.match(/\((\d+)\)/);
            if (reviewMatch) {
              totalReviews = parseInt(reviewMatch[1]);
            }
          }
          
          // Get image URL
          let photoUrl: string | undefined;
          if (imageElement) {
            photoUrl = imageElement.getAttribute('data-src') || 
                     imageElement.getAttribute('src') || undefined;
          }
          
          const business: Business = {
            id: `scraped-${Date.now()}-${index}`,
            name,
            address: address || 'Address not available',
            rating,
            totalReviews,
            location: {
              lat: 0, // Will need to be geocoded separately
              lng: 0
            },
            photoUrl,
          };
          
          businesses.push(business);
        } catch (error) {
          console.warn('Error extracting business data:', error);
        }
      });
      
      return businesses;
    });
  }

  /**
   * Geocode addresses for scraped businesses using postcodes.io
   */
  async geocodeBusinesses(businesses: Business[], searchPostcode?: string): Promise<Business[]> {
    if (businesses.length === 0) return businesses;

    // Extract postcodes from addresses
    const postcodeMap = new Map<number, string>();
    for (let i = 0; i < businesses.length; i++) {
      const extracted = PostcodesIoService.extractPostcode(businesses[i].address);
      if (extracted) {
        postcodeMap.set(i, extracted);
      }
    }

    // Collect unique postcodes to geocode (include the search postcode as fallback)
    const uniquePostcodes = [...new Set([...postcodeMap.values(), ...(searchPostcode ? [searchPostcode] : [])])];

    if (uniquePostcodes.length === 0) return businesses;

    try {
      const geocoded = await postcodesIoService.bulkGeocodePostcodes(uniquePostcodes);

      // Resolve search postcode coords as fallback
      const fallbackCoords = searchPostcode ? geocoded.get(searchPostcode) : undefined;

      for (let i = 0; i < businesses.length; i++) {
        const pc = postcodeMap.get(i);
        const coords = pc ? geocoded.get(pc) : undefined;
        if (coords) {
          businesses[i].location = coords;
        } else if (fallbackCoords) {
          businesses[i].location = fallbackCoords;
        }
      }

      logger.info(`Geocoded ${postcodeMap.size}/${businesses.length} businesses via postcodes.io`);
    } catch (error) {
      logger.warn('Geocoding via postcodes.io failed, businesses will have approximate coords:', error);
    }

    return businesses;
  }
  /**
   * Scrape place details from Google Maps as fallback when no API key
   */
  async getPlaceDetails(placeId: string): Promise<Partial<Business> | null> {
    let page: Page | null = null;

    try {
      page = await browserManager.createPage();

      const url = `https://www.google.com/maps/place/?q=place_id:${placeId}`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Wait for place details to load
      try {
        await page.waitForSelector('h1', { timeout: 15000 });
      } catch {
        return null;
      }

      const details = await page.evaluate(() => {
        const name = document.querySelector('h1')?.textContent?.trim();
        if (!name) return null;

        const addressEl = document.querySelector('[data-item-id="address"] .fontBodyMedium, button[data-item-id="address"]');
        const phoneEl = document.querySelector('[data-item-id^="phone"] .fontBodyMedium, button[data-item-id^="phone"]');
        const websiteEl = document.querySelector('[data-item-id="authority"] .fontBodyMedium, a[data-item-id="authority"]');
        const ratingEl = document.querySelector('.F7nice span[aria-hidden="true"]');
        const reviewCountEl = document.querySelector('.F7nice span[aria-label]');

        let rating: number | undefined;
        const ratingText = ratingEl?.textContent?.trim();
        if (ratingText) {
          const parsed = parseFloat(ratingText);
          if (!isNaN(parsed)) rating = parsed;
        }

        let totalReviews: number | undefined;
        const reviewLabel = reviewCountEl?.getAttribute('aria-label') || reviewCountEl?.textContent || '';
        const reviewMatch = reviewLabel.match(/(\d[\d,]*)/);
        if (reviewMatch) {
          totalReviews = parseInt(reviewMatch[1].replace(/,/g, ''));
        }

        return {
          name,
          address: addressEl?.textContent?.trim() || '',
          phone: phoneEl?.textContent?.trim(),
          website: websiteEl?.textContent?.trim(),
          rating,
          totalReviews,
        };
      });

      if (!details) return null;

      // Geocode the address
      let location = { lat: 0, lng: 0 };
      const extractedPc = PostcodesIoService.extractPostcode(details.address);
      if (extractedPc) {
        try {
          const geo = await postcodesIoService.geocodePostcode(extractedPc);
          location = { lat: geo.lat, lng: geo.lng };
        } catch { /* use default */ }
      }

      return {
        id: placeId,
        placeId,
        name: details.name,
        address: details.address,
        phone: details.phone,
        website: details.website,
        rating: details.rating,
        totalReviews: details.totalReviews,
        location,
      };
    } catch (error) {
      logger.error('Place details scraping error:', error);
      return null;
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }
}

export const googleMapsScraper = new GoogleMapsScraper();