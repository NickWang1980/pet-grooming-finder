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
      
      await page.goto(searchUrl, { waitUntil: 'networkidle' });
      
      // Wait for search results to load
      await page.waitForSelector('[data-value="Search results"]', { timeout: 10000 });
      
      // Scroll to load more results
      await this.scrollToLoadResults(page);
      
      // Extract business information
      const businesses = await this.extractBusinessData(page);
      
      console.log(`✅ Scraped ${businesses.length} businesses from Google Maps`);
      return businesses;
      
    } catch (error) {
      console.error('Google Maps scraping error:', error);
      throw new Error('Failed to scrape Google Maps');
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }

  private async scrollToLoadResults(page: Page): Promise<void> {
    const resultsContainer = '[data-value="Search results"]';
    
    try {
      // Scroll down multiple times to load more results
      for (let i = 0; i < 3; i++) {
        await page.evaluate((selector) => {
          const container = document.querySelector(selector);
          if (container) {
            container.scrollTop = container.scrollHeight;
          }
        }, resultsContainer);
        
        // Wait for new content to load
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
      const resultElements = document.querySelectorAll('[data-result-index]');
      
      resultElements.forEach((element, index) => {
        try {
          const nameElement = element.querySelector('h3, .qBF1Pd');
          const addressElement = element.querySelector('.W4Efsd:last-child span, .W4Efsd span[title]');
          const ratingElement = element.querySelector('.MW4etd');
          const reviewCountElement = element.querySelector('.UY7F9');
          const imageElement = element.querySelector('img[data-src], img[src]');
          
          const name = nameElement?.textContent?.trim();
          const address = addressElement?.textContent?.trim();
          const ratingText = ratingElement?.textContent?.trim();
          const reviewText = reviewCountElement?.textContent?.trim();
          
          // Skip if no name (not a valid business)
          if (!name) return;
          
          // Filter for pet grooming businesses
          const lowerName = name.toLowerCase();
          const groomingKeywords = [
            'pet grooming', 'dog grooming', 'cat grooming', 'pet salon',
            'dog wash', 'pet spa', 'grooming', 'pet care', 'dog salon',
            'mobile grooming', 'pet services', 'grooming salon'
          ];
          
          const isGroomingBusiness = groomingKeywords.some(keyword => 
            lowerName.includes(keyword)
          ) || (address && groomingKeywords.some(keyword => 
            address.toLowerCase().includes(keyword)
          ));
          
          if (!isGroomingBusiness) return;
          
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