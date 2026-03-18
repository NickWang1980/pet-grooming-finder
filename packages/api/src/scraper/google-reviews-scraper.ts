import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { GoogleReview } from '@pet-grooming-finder/shared';

export class GoogleReviewsScraper {
  /**
   * Scrape Google Maps reviews for a business by placeId
   */
  async scrapeReviews(placeId: string, maxReviews: number = 5): Promise<GoogleReview[]> {
    let page: Page | null = null;
    
    try {
      console.log(`🕷️ Starting Google Maps review scraping for place: ${placeId}`);
      page = await browserManager.createPage();
      
      // Navigate to Google Maps place page
      const placeUrl = `https://www.google.com/maps/place/?q=place_id:${placeId}`;
      console.log(`📍 Navigating to: ${placeUrl}`);
      
      await page.goto(placeUrl, { waitUntil: 'networkidle' });
      
      // Wait for the page to load
      await page.waitForTimeout(3000);
      
      // Look for and click the reviews section
      await this.navigateToReviewsSection(page);
      
      // Wait for reviews to load
      await page.waitForTimeout(2000);
      
      // Scroll to load more reviews if needed
      await this.scrollToLoadReviews(page, maxReviews);
      
      // Extract review data
      const reviews = await this.extractReviewData(page, maxReviews);
      
      console.log(`✅ Scraped ${reviews.length} reviews for place ${placeId}`);
      return reviews;
      
    } catch (error) {
      console.error('Google Maps review scraping error:', error);
      throw new Error(`Failed to scrape reviews for place ${placeId}: ${error}`);
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }

  private async navigateToReviewsSection(page: Page): Promise<void> {
    try {
      // Try different selectors for reviews section/button
      const reviewSelectors = [
        'button[data-value="Reviews"]',
        '[data-tab-index="1"]',
        'button:has-text("Reviews")',
        '[role="tab"]:has-text("Reviews")',
        '.RWPxGd button:has-text("reviews")'
      ];

      let reviewsFound = false;

      for (const selector of reviewSelectors) {
        try {
          await page.waitForSelector(selector, { timeout: 5000 });
          await page.click(selector);
          console.log(`✅ Clicked reviews section with selector: ${selector}`);
          reviewsFound = true;
          break;
        } catch (error) {
          console.log(`⚠️ Could not find reviews with selector: ${selector}`);
          continue;
        }
      }

      if (!reviewsFound) {
        console.log('⚠️ Could not find reviews section button, checking if reviews are already visible');
        // Sometimes reviews are already visible without clicking
        await page.waitForTimeout(2000);
      }

    } catch (error) {
      console.warn('Could not navigate to reviews section:', error);
    }
  }

  private async scrollToLoadReviews(page: Page, targetCount: number): Promise<void> {
    try {
      // Find the reviews container
      const reviewsContainer = await page.locator('[data-review-id]').first();
      
      if (!await reviewsContainer.isVisible()) {
        console.log('⚠️ No reviews container found');
        return;
      }

      // Scroll to load more reviews
      for (let i = 0; i < 3; i++) {
        const currentReviewCount = await page.locator('[data-review-id]').count();
        
        if (currentReviewCount >= targetCount) {
          break;
        }

        // Scroll down in the reviews area
        await page.evaluate(() => {
          const reviewsArea = document.querySelector('.m6QErb.DxyBCb.kA9KIf.dS8AEf.ecceSd');
          if (reviewsArea) {
            reviewsArea.scrollTop += 1000;
          } else {
            window.scrollBy(0, 500);
          }
        });
        
        await page.waitForTimeout(2000);
      }
    } catch (error) {
      console.warn('Could not scroll to load more reviews:', error);
    }
  }

  private async extractReviewData(page: Page, maxReviews: number): Promise<GoogleReview[]> {
    return await page.evaluate((maxCount) => {
      const reviews: GoogleReview[] = [];
      
      // Find all review elements
      const reviewElements = document.querySelectorAll('[data-review-id]');
      
      for (let i = 0; i < Math.min(reviewElements.length, maxCount); i++) {
        const reviewElement = reviewElements[i];
        
        try {
          // Extract review ID
          const reviewId = reviewElement.getAttribute('data-review-id');
          if (!reviewId) continue;

          // Extract author name
          const authorElement = reviewElement.querySelector('.d4r55');
          const author = authorElement?.textContent?.trim() || 'Anonymous';

          // Extract rating
          const ratingElement = reviewElement.querySelector('.kvMYJc');
          let rating = 0;
          if (ratingElement) {
            const ratingMatch = ratingElement.getAttribute('aria-label')?.match(/(\d+)/);
            if (ratingMatch) {
              rating = parseInt(ratingMatch[1]);
            }
          }

          // Extract review text
          const textElement = reviewElement.querySelector('.wiI7pd');
          const text = textElement?.textContent?.trim() || '';

          // Extract timestamp
          const timeElement = reviewElement.querySelector('.rsqaWe');
          let timestamp = new Date();
          if (timeElement) {
            const timeText = timeElement.textContent?.trim();
            if (timeText) {
              // Parse relative time (e.g., "2 months ago", "3 weeks ago")
              timestamp = parseRelativeTime(timeText) || new Date();
            }
          }

          // Extract profile photo
          const photoElement = reviewElement.querySelector('.NBa7we img');
          const profilePhoto = photoElement?.getAttribute('src') || undefined;

          const review: GoogleReview = {
            id: reviewId,
            author,
            rating,
            text,
            timestamp,
            profilePhoto
          };

          reviews.push(review);
        } catch (error) {
          console.warn('Error extracting review data:', error);
        }
      }

      // Helper function to parse relative time
      function parseRelativeTime(timeText: string): Date | null {
        const now = new Date();
        const lowerText = timeText.toLowerCase();

        try {
          if (lowerText.includes('hour')) {
            const hours = parseInt(lowerText.match(/(\d+)/)?.[1] || '1');
            return new Date(now.getTime() - (hours * 60 * 60 * 1000));
          }
          
          if (lowerText.includes('day')) {
            const days = parseInt(lowerText.match(/(\d+)/)?.[1] || '1');
            return new Date(now.getTime() - (days * 24 * 60 * 60 * 1000));
          }
          
          if (lowerText.includes('week')) {
            const weeks = parseInt(lowerText.match(/(\d+)/)?.[1] || '1');
            return new Date(now.getTime() - (weeks * 7 * 24 * 60 * 60 * 1000));
          }
          
          if (lowerText.includes('month')) {
            const months = parseInt(lowerText.match(/(\d+)/)?.[1] || '1');
            return new Date(now.getTime() - (months * 30 * 24 * 60 * 60 * 1000));
          }
          
          if (lowerText.includes('year')) {
            const years = parseInt(lowerText.match(/(\d+)/)?.[1] || '1');
            return new Date(now.getTime() - (years * 365 * 24 * 60 * 60 * 1000));
          }
        } catch (error) {
          console.warn('Error parsing relative time:', error);
        }
        
        return null;
      }

      return reviews;
    }, maxReviews);
  }
}

export const googleReviewsScraper = new GoogleReviewsScraper();