import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { Business } from '@pet-grooming-finder/shared';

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
      console.log('🕷️ Starting Google Maps scraping fallback');
      page = await browserManager.createPage();

      const searchUrl = await this.createSearchUrl(params);
      console.log(`📍 Navigating to: ${searchUrl}`);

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
          console.log(`✅ Found results with selector: ${selector}`);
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
          console.warn('⚠️ No search results found on Google Maps page');
          return [];
        }
      }

      // Scroll to load more results
      await this.scrollToLoadResults(page);

      // Extract business information
      const businesses = await this.extractBusinessData(page);

      console.log(`✅ Scraped ${businesses.length} businesses from Google Maps`);
      return businesses;

    } catch (error) {
      console.error('Google Maps scraping error:', error);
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
      console.warn('Could not scroll to load more results:', error);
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
   * Geocode addresses for scraped businesses
   */
  async geocodeBusinesses(businesses: Business[]): Promise<Business[]> {
    // This would require a separate geocoding service
    // For now, return businesses as-is
    console.log(`⚠️ Geocoding not implemented for ${businesses.length} scraped businesses`);
    return businesses;
  }
}

export const googleMapsScraper = new GoogleMapsScraper();