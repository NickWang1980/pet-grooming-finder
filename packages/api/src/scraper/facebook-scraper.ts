import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { FacebookPost, ScrapeResult, ScrapingErrorType, PartialScrapeResult } from '@pet-grooming-finder/shared';
import { ScrapingErrorHandler } from './error-handler.js';

export interface FacebookScrapingParams {
  businessName: string;
}

export class FacebookScraper {
  async scrapeFacebookPosts(params: FacebookScrapingParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    let page: Page | null = null;
    const warnings: string[] = [];
    
    try {
      console.log(`🕷️ Starting Facebook scraping for: ${params.businessName}`);
      page = await browserManager.createPage();
      
      // Set a longer timeout for Facebook
      page.setDefaultTimeout(45000);
      
      // Search for the business page
      const searchResult = await this.searchForBusinessPageSafely(page, params.businessName);
      
      if (!searchResult.success) {
        return {
          success: false,
          error: searchResult.error,
          source: 'facebook',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      if (!searchResult.pageUrl) {
        return {
          success: false,
          error: ScrapingErrorHandler.createScrapingError(
            ScrapingErrorType.CONTENT_NOT_FOUND,
            `No Facebook page found for: ${params.businessName}`,
            { businessName: params.businessName }
          ),
          source: 'facebook',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      console.log(`📄 Found Facebook page: ${searchResult.pageUrl}`);
      
      // Navigate to the business page with error handling
      const navResult = await ScrapingErrorHandler.safeNavigate(page, searchResult.pageUrl);
      if (!navResult.success) {
        return {
          success: false,
          error: navResult.error,
          source: 'facebook',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      // Attempt to bypass common Facebook blocking mechanisms
      await ScrapingErrorHandler.attemptBypass(page);
      await this.handleFacebookSpecificBlocking(page);
      
      // Check for blocking after navigation
      const pageAnalysis = await ScrapingErrorHandler.analyzePage(page, 'Facebook');
      if (pageAnalysis && !pageAnalysis.recoverable) {
        return {
          success: false,
          error: pageAnalysis,
          source: 'facebook',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      if (pageAnalysis) {
        warnings.push(ScrapingErrorHandler.getUserFriendlyMessage(pageAnalysis));
      }
      
      // Scrape posts from the page with partial results support
      const postsResult = await this.scrapePagePostsSafely(page);
      
      const duration = Date.now() - startTime;
      
      if (postsResult.data.length === 0 && postsResult.errors.length > 0) {
        return {
          success: false,
          error: postsResult.errors[0],
          source: 'facebook',
          timestamp: new Date(),
          duration,
          warnings: [...warnings, ...postsResult.warnings]
        };
      }
      
      const success = postsResult.errors.length === 0;
      console.log(`${success ? '✅' : '⚠️'} Scraped ${postsResult.data.length} Facebook posts ${success ? 'successfully' : 'with warnings'}`);
      
      return {
        success: true,
        data: postsResult.data,
        source: 'facebook',
        timestamp: new Date(),
        duration,
        partialResults: !success || postsResult.data.length === 0,
        warnings: [...warnings, ...postsResult.warnings]
      };
      
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Facebook scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          `Facebook scraping failed for ${params.businessName}: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { businessName: params.businessName }
        ),
        source: 'facebook',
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

  private async searchForBusinessPageSafely(
    page: Page, 
    businessName: string
  ): Promise<{ success: boolean; pageUrl?: string; error?: any }> {
    try {
      const searchUrl = `https://www.facebook.com/search/pages/?q=${encodeURIComponent(businessName)}`;
      console.log(`🔍 Searching Facebook for: ${businessName}`);
      
      const navResult = await ScrapingErrorHandler.safeNavigate(page, searchUrl);
      if (!navResult.success) {
        return { success: false, error: navResult.error };
      }
      
      // Wait for search results to load
      await page.waitForTimeout(3000);
      
      // Check for blocking on search page
      const searchPageAnalysis = await ScrapingErrorHandler.analyzePage(page, 'Facebook search');
      if (searchPageAnalysis && !searchPageAnalysis.recoverable) {
        return { success: false, error: searchPageAnalysis };
      }
      
      // Look for the first page result
      const pageSelectors = [
        'a[href*="/"][aria-label*="profile"]',
        'a[href*="/"][role="link"]:has([data-visualcompletion="ignore"])',
        'a[href*="/pages/"]',
        'a[href*="/business/"]'
      ];
      
      for (const selector of pageSelectors) {
        try {
          const firstPageLink = await page.locator(selector).first();
          
          if (await firstPageLink.count() > 0) {
            const href = await firstPageLink.getAttribute('href');
            if (href) {
              const fullUrl = href.startsWith('/') ? `https://www.facebook.com${href}` : href;
              return { success: true, pageUrl: fullUrl };
            }
          }
        } catch (error) {
          console.log(`Could not find page with selector: ${selector}`);
        }
      }
      
      // Alternative search approach - look for any link that might be a page
      try {
        const pageLinks = await page.locator('a[href*="/"][role="link"]').all();
        
        for (const link of pageLinks) {
          const href = await link.getAttribute('href');
          const text = await link.textContent();
          
          if (href && text && 
              text.toLowerCase().includes(businessName.toLowerCase().split(' ')[0]) &&
              !href.includes('/search/') &&
              !href.includes('/groups/') &&
              !href.includes('/events/') &&
              !href.includes('/marketplace/')) {
            const fullUrl = href.startsWith('/') ? `https://www.facebook.com${href}` : href;
            return { success: true, pageUrl: fullUrl };
          }
        }
      } catch (error) {
        console.warn('Error in alternative page search:', error);
      }
      
      return { 
        success: false, 
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.CONTENT_NOT_FOUND,
          `No Facebook page found for "${businessName}"`,
          { businessName, searchUrl }
        )
      };
      
    } catch (error) {
      return { 
        success: false, 
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.NETWORK_ERROR,
          `Error searching for Facebook page: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { businessName }
        )
      };
    }
  }

  private async handleFacebookSpecificBlocking(page: Page): Promise<void> {
    try {
      // Handle login prompts
      const loginPrompts = [
        'input[name="email"]',
        'input[type="email"]',
        'button:has-text("Log In")',
        'button:has-text("Sign Up")'
      ];

      let loginPromptFound = false;
      for (const selector of loginPrompts) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 2000 })) {
            loginPromptFound = true;
            console.log('⚠️ Facebook login prompt detected');
            break;
          }
        } catch {
          // Continue checking
        }
      }

      if (loginPromptFound) {
        // Try to find and click "Not now" or similar buttons
        const bypassButtons = [
          'button:has-text("Not Now")',
          'button:has-text("Not now")',
          'button:has-text("Skip")',
          'button:has-text("Maybe Later")',
          '[data-testid="close_button"]',
          '[aria-label="Close"]',
          '.layerCancel'
        ];

        for (const selector of bypassButtons) {
          try {
            const button = page.locator(selector).first();
            if (await button.isVisible({ timeout: 2000 })) {
              await button.click();
              console.log(`🔓 Bypassed login prompt with: ${selector}`);
              await page.waitForTimeout(2000);
              break;
            }
          } catch {
            // Continue trying other selectors
          }
        }
      }

      // Handle notification permission requests
      const notificationPrompts = [
        'button:has-text("Block")',
        'button:has-text("Not Now")',
        '[data-testid="notification_decline_button"]'
      ];

      for (const selector of notificationPrompts) {
        try {
          const button = page.locator(selector).first();
          if (await button.isVisible({ timeout: 1000 })) {
            await button.click();
            console.log(`🔕 Declined notifications with: ${selector}`);
            await page.waitForTimeout(1000);
            break;
          }
        } catch {
          // Continue checking
        }
      }

    } catch (error) {
      console.warn('Error handling Facebook specific blocking:', error);
    }
  }

  private async scrapePagePostsSafely(page: Page): Promise<PartialScrapeResult<FacebookPost>> {
    try {
      console.log('📱 Scraping Facebook posts...');
      
      // Wait for posts to load
      await page.waitForTimeout(5000);
      
      // Scroll down to load more posts
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => window.scrollBy(0, 1000));
        await page.waitForTimeout(2000);
      }
      
      // Extract posts using multiple selectors to handle different Facebook layouts
      const result = await page.evaluate(() => {
        const extractedPosts: FacebookPost[] = [];
        const errors: string[] = [];
        const warnings: string[] = [];
        
        // Try different selectors for posts
        const postSelectors = [
          '[data-pagelet^="FeedUnit"]',
          '[data-testid="story-subtitle"]',
          '.userContentWrapper',
          '[role="article"]',
          '.story_body_container',
          '[data-testid="fbfeed_story"]'
        ];
        
        let postElements: NodeListOf<Element> | null = null;
        let usedSelector = '';
        
        // Find posts using any available selector
        for (const selector of postSelectors) {
          postElements = document.querySelectorAll(selector);
          if (postElements.length > 0) {
            console.log(`Found ${postElements.length} posts with selector: ${selector}`);
            usedSelector = selector;
            break;
          }
        }
        
        if (!postElements || postElements.length === 0) {
          errors.push('No posts found with any selector - page structure may have changed');
          return { posts: extractedPosts, errors, warnings, totalAttempted: 0 };
        }
        
        // Process up to 3 posts
        const postsToProcess = Math.min(postElements.length, 3);
        
        for (let i = 0; i < postsToProcess; i++) {
          const postElement = postElements[i];
          
          try {
            // Extract post text
            let postText = '';
            const textSelectors = [
              '[data-testid="post_message"]',
              '.userContent',
              '[data-ft*="top_level_post_id"]',
              'p',
              'span[data-testid="post_message"]',
              '.x11i5rnm.xat24cr.x1mh8g0r'
            ];
            
            for (const selector of textSelectors) {
              const textElement = postElement.querySelector(selector);
              if (textElement && textElement.textContent) {
                postText = textElement.textContent.trim();
                if (postText.length > 10) break; // Found meaningful text
              }
            }
            
            // Extract image URL
            let imageUrl: string | undefined;
            const imageSelectors = [
              'img[src*="scontent"]',
              'img[data-src*="scontent"]',
              '.spotlight img',
              '[role="img"] img',
              'img[src*="fbcdn"]'
            ];
            
            for (const selector of imageSelectors) {
              const imgElement = postElement.querySelector(selector) as HTMLImageElement;
              if (imgElement && (imgElement.src || imgElement.dataset.src)) {
                const src = imgElement.src || imgElement.dataset.src;
                if (src && (src.includes('scontent') || src.includes('fbcdn'))) {
                  imageUrl = src;
                  break;
                }
              }
            }
            
            // Extract timestamp
            let timestamp = new Date();
            const timeSelectors = [
              'a[href*="/posts/"] abbr',
              '[data-testid="story-subtitle"] a',
              'abbr[data-utime]',
              'time',
              'a[href*="story_fbid"] abbr'
            ];
            
            for (const selector of timeSelectors) {
              const timeElement = postElement.querySelector(selector);
              if (timeElement) {
                const timeText = timeElement.textContent;
                const utime = timeElement.getAttribute('data-utime');
                
                if (utime) {
                  timestamp = new Date(parseInt(utime) * 1000);
                  break;
                } else if (timeText) {
                  // Parse relative time (e.g., "2h", "3d", "1w")
                  const now = new Date();
                  const timeMatch = timeText.match(/(\d+)([hdwy])/);
                  if (timeMatch) {
                    const value = parseInt(timeMatch[1]);
                    const unit = timeMatch[2];
                    
                    switch (unit) {
                      case 'h':
                        timestamp = new Date(now.getTime() - value * 60 * 60 * 1000);
                        break;
                      case 'd':
                        timestamp = new Date(now.getTime() - value * 24 * 60 * 60 * 1000);
                        break;
                      case 'w':
                        timestamp = new Date(now.getTime() - value * 7 * 24 * 60 * 60 * 1000);
                        break;
                      case 'y':
                        timestamp = new Date(now.getTime() - value * 365 * 24 * 60 * 60 * 1000);
                        break;
                    }
                    break;
                  }
                }
              }
            }
            
            // Extract engagement metrics
            let likes = 0;
            let comments = 0;
            
            // Look for like counts
            const likeSelectors = [
              '[aria-label*="reaction"]',
              '[data-testid="like_count"]',
              'span[data-ft*="feedback"]',
              '[aria-label*="like"]'
            ];
            
            for (const selector of likeSelectors) {
              const likeElement = postElement.querySelector(selector);
              if (likeElement) {
                const likeText = likeElement.textContent || likeElement.getAttribute('aria-label') || '';
                const likeMatch = likeText.match(/(\d+)/);
                if (likeMatch) {
                  likes = parseInt(likeMatch[1]);
                  break;
                }
              }
            }
            
            // Look for comment counts
            const commentSelectors = [
              '[data-testid="comments_count"]',
              'a[href*="/posts/"] span',
              'span[data-ft*="comments"]',
              '[aria-label*="comment"]'
            ];
            
            for (const selector of commentSelectors) {
              const commentElement = postElement.querySelector(selector);
              if (commentElement && commentElement.textContent) {
                const commentMatch = commentElement.textContent.match(/(\d+)/);
                if (commentMatch) {
                  comments = parseInt(commentMatch[1]);
                  break;
                }
              }
            }
            
            // Only add posts with meaningful content
            if (postText.length > 5 || imageUrl) {
              const post: FacebookPost = {
                id: `fb-post-${Date.now()}-${i}`,
                text: postText || '',
                imageUrl,
                timestamp,
                likes,
                comments,
                shares: 0 // Difficult to extract reliably
              };
              
              extractedPosts.push(post);
            } else {
              warnings.push(`Post ${i + 1}: Insufficient content (text: ${postText.length} chars, image: ${imageUrl ? 'yes' : 'no'})`);
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            errors.push(`Post ${i + 1}: Failed to extract - ${errorMessage}`);
          }
        }
        
        if (extractedPosts.length === 0 && errors.length === 0) {
          warnings.push('No meaningful content found in posts');
        }
        
        return { 
          posts: extractedPosts, 
          errors, 
          warnings, 
          totalAttempted: postsToProcess,
          selectorUsed: usedSelector
        };
      });
      
      // Convert to proper error objects
      const scrapingErrors = result.errors.map(error => 
        ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          error,
          { context: 'Facebook posts extraction' }
        )
      );

      console.log(`✅ Successfully processed ${result.totalAttempted} posts, extracted ${result.posts.length} valid posts`);
      
      return {
        data: result.posts,
        errors: scrapingErrors,
        warnings: result.warnings,
        totalAttempted: result.totalAttempted,
        successfullyScraped: result.posts.length
      };
      
    } catch (error) {
      return {
        data: [],
        errors: [ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          `Failed to extract Facebook posts: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { context: 'Facebook posts extraction' }
        )],
        warnings: [],
        totalAttempted: 3,
        successfullyScraped: 0
      };
    }
  }
}

export const facebookScraper = new FacebookScraper();