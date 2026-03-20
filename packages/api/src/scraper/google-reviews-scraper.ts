import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { GoogleReview, ScrapeResult, ScrapingErrorType, PartialScrapeResult } from '@pet-grooming-finder/shared';
import { ScrapingErrorHandler } from './error-handler.js';

export class GoogleReviewsScraper {
  /**
   * Scrape Google Maps reviews for a business by placeId with enhanced error handling
   */
  async scrapeReviews(placeId: string, maxReviews: number = 5): Promise<ScrapeResult> {
    const startTime = Date.now();
    let page: Page | null = null;
    const warnings: string[] = [];
    
    try {
      console.log(`🕷️ Starting Google Maps review scraping for place: ${placeId}`);
      page = await browserManager.createPage();
      
      // Navigate to Google Maps place page with enhanced error handling
      const placeUrl = `https://www.google.com/maps/place/?q=place_id:${placeId}`;
      const navResult = await ScrapingErrorHandler.safeNavigate(page, placeUrl);
      
      if (!navResult.success) {
        return {
          success: false,
          error: navResult.error,
          source: 'google',
          timestamp: new Date(),
          duration: Date.now() - startTime
        };
      }
      
      // Wait for the page to load and attempt bypass
      await page.waitForTimeout(3000);
      await ScrapingErrorHandler.attemptBypass(page);
      
      // Check for any blocking after navigation
      const pageAnalysis = await ScrapingErrorHandler.analyzePage(page, 'Google Maps');
      if (pageAnalysis && !pageAnalysis.recoverable) {
        return {
          success: false,
          error: pageAnalysis,
          source: 'google',
          timestamp: new Date(),
          duration: Date.now() - startTime
        };
      }
      
      if (pageAnalysis) {
        warnings.push(ScrapingErrorHandler.getUserFriendlyMessage(pageAnalysis));
      }
      
      // Look for and click the reviews section
      const reviewsNavigated = await this.navigateToReviewsSection(page);
      if (!reviewsNavigated.success) {
        warnings.push('Could not find reviews section, trying alternative methods');
      }
      
      // Wait for reviews to load
      await page.waitForTimeout(2000);
      
      // Scroll to load more reviews if needed
      await this.scrollToLoadReviews(page, maxReviews);
      
      // Extract review data with partial results support
      const reviewsResult = await this.extractReviewDataSafely(page, maxReviews);
      
      const duration = Date.now() - startTime;
      
      if (reviewsResult.data.length === 0 && reviewsResult.errors.length > 0) {
        // No reviews extracted and there were errors
        return {
          success: false,
          error: reviewsResult.errors[0],
          source: 'google',
          timestamp: new Date(),
          duration,
          warnings
        };
      }
      
      // Return partial or full success
      const success = reviewsResult.errors.length === 0;
      console.log(`${success ? '✅' : '⚠️'} Scraped ${reviewsResult.data.length} reviews for place ${placeId} ${success ? 'successfully' : 'with warnings'}`);
      
      return {
        success: true,
        data: reviewsResult.data,
        source: 'google',
        timestamp: new Date(),
        duration,
        partialResults: !success || reviewsResult.data.length < maxReviews,
        warnings: [...warnings, ...reviewsResult.warnings]
      };
      
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Google Maps review scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          `Failed to scrape reviews for place ${placeId}: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { placeId, url: page?.url() }
        ),
        source: 'google',
        timestamp: new Date(),
        duration,
        warnings
      };
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }

  private async navigateToReviewsSection(page: Page): Promise<{ success: boolean; error?: string }> {
    try {
      // Try different selectors for reviews section/button
      const reviewSelectors = [
        'button[data-value="Reviews"]',
        '[data-tab-index="1"]',
        'button:has-text("Reviews")',
        '[role="tab"]:has-text("Reviews")',
        '.RWPxGd button:has-text("reviews")',
        '[data-testid*="review"]',
        'button[aria-label*="review"]'
      ];

      for (const selector of reviewSelectors) {
        try {
          await page.waitForSelector(selector, { timeout: 5000 });
          await page.click(selector);
          console.log(`✅ Clicked reviews section with selector: ${selector}`);
          return { success: true };
        } catch (error) {
          console.log(`⚠️ Could not find reviews with selector: ${selector}`);
          continue;
        }
      }

      // Check if reviews are already visible without clicking
      const reviewsVisible = await page.locator('[data-review-id]').count();
      if (reviewsVisible > 0) {
        console.log('✅ Reviews already visible on page');
        return { success: true };
      }

      console.log('⚠️ Could not navigate to reviews section');
      return { success: false, error: 'Reviews section not found' };

    } catch (error) {
      console.warn('Error navigating to reviews section:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Navigation failed' };
    }
  }

  private async scrollToLoadReviews(page: Page, targetCount: number): Promise<void> {
    try {
      // Find the reviews container
      const reviewsContainer = await page.locator('[data-review-id]').first();
      
      if (!await reviewsContainer.isVisible()) {
        console.log('⚠️ No reviews container found for scrolling');
        return;
      }

      // Scroll to load more reviews
      for (let i = 0; i < 3; i++) {
        const currentReviewCount = await page.locator('[data-review-id]').count();
        
        if (currentReviewCount >= targetCount) {
          console.log(`✅ Found ${currentReviewCount} reviews, sufficient for target of ${targetCount}`);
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

  private async extractReviewDataSafely(page: Page, maxReviews: number): Promise<PartialScrapeResult<GoogleReview>> {
    try {
      const result = await page.evaluate((maxCount) => {
        const reviews: GoogleReview[] = [];
        const errors: string[] = [];
        const warnings: string[] = [];
        
        // Find all review elements
        const reviewElements = document.querySelectorAll('[data-review-id]');
        
        if (reviewElements.length === 0) {
          errors.push('No review elements found on page');
          return { reviews: [], errors, warnings, totalAttempted: 0 };
        }
        
        const totalAttempted = Math.min(reviewElements.length, maxCount);
        
        for (let i = 0; i < totalAttempted; i++) {
          const reviewElement = reviewElements[i];
          
          try {
            // Extract review ID
            const reviewId = reviewElement.getAttribute('data-review-id');
            if (!reviewId) {
              warnings.push(`Review ${i + 1}: Missing review ID`);
              continue;
            }

            // Extract author name
            const authorElement = reviewElement.querySelector('.d4r55');
            const author = authorElement?.textContent?.trim() || 'Anonymous';
            if (author === 'Anonymous') {
              warnings.push(`Review ${i + 1}: Author name not found`);
            }

            // Extract rating
            let rating = 0;
            const ratingElement = reviewElement.querySelector('.kvMYJc');
            if (ratingElement) {
              const ratingMatch = ratingElement.getAttribute('aria-label')?.match(/(\d+)/);
              if (ratingMatch) {
                rating = parseInt(ratingMatch[1]);
              } else {
                warnings.push(`Review ${i + 1}: Could not parse rating`);
              }
            } else {
              warnings.push(`Review ${i + 1}: Rating element not found`);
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
                const parsedTime = parseRelativeTime(timeText);
                if (parsedTime) {
                  timestamp = parsedTime;
                } else {
                  warnings.push(`Review ${i + 1}: Could not parse timestamp "${timeText}"`);
                }
              }
            } else {
              warnings.push(`Review ${i + 1}: Timestamp not found`);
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
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            errors.push(`Review ${i + 1}: Failed to extract - ${errorMessage}`);
          }
        }

        // Helper function to parse relative time
        function parseRelativeTime(timeText: string): Date | null {
          const now = new Date();
          const lowerText = timeText.toLowerCase();

          try {
            if (lowerText.includes('minute')) {
              const minutes = parseInt(lowerText.match(/(\d+)/)?.[1] || '1');
              return new Date(now.getTime() - (minutes * 60 * 1000));
            }
            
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

        return { reviews, errors, warnings, totalAttempted };
      }, maxReviews);

      // Convert to proper error objects
      const scrapingErrors = result.errors.map(error => 
        ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          error,
          { context: 'Google Reviews extraction' }
        )
      );

      return {
        data: result.reviews,
        errors: scrapingErrors,
        warnings: result.warnings,
        totalAttempted: result.totalAttempted,
        successfullyScraped: result.reviews.length
      };

    } catch (error) {
      return {
        data: [],
        errors: [ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          `Failed to extract review data: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { context: 'Google Reviews extraction' }
        )],
        warnings: [],
        totalAttempted: maxReviews,
        successfullyScraped: 0
      };
    }
  }
}

export const googleReviewsScraper = new GoogleReviewsScraper();