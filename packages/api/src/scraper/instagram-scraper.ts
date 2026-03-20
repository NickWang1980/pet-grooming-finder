import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { InstagramPost, ScrapeResult, ScrapingErrorType, PartialScrapeResult } from '@pet-grooming-finder/shared';
import { ScrapingErrorHandler } from './error-handler.js';

export interface InstagramScrapingParams {
  businessName: string;
}

export class InstagramScraper {
  async scrapeInstagramPosts(params: InstagramScrapingParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    let page: Page | null = null;
    const warnings: string[] = [];
    
    try {
      console.log(`🕷️ Starting Instagram scraping for: ${params.businessName}`);
      page = await browserManager.createPage();
      
      // Set a longer timeout for Instagram
      page.setDefaultTimeout(30000);
      
      // Set Instagram user agent
      await page.setExtraHTTPHeaders({
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      });
      
      // Search for the business profile
      const searchResult = await this.searchForBusinessProfileSafely(page, params.businessName);
      
      if (!searchResult.success) {
        return {
          success: false,
          error: searchResult.error,
          source: 'instagram',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      if (!searchResult.profileUrl) {
        return {
          success: false,
          error: ScrapingErrorHandler.createScrapingError(
            ScrapingErrorType.CONTENT_NOT_FOUND,
            `No Instagram profile found for: ${params.businessName}`,
            { businessName: params.businessName }
          ),
          source: 'instagram',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      console.log(`📄 Found Instagram profile: ${searchResult.profileUrl}`);
      
      // Navigate to the business profile (if not already there)
      if (page.url() !== searchResult.profileUrl) {
        const navResult = await ScrapingErrorHandler.safeNavigate(page, searchResult.profileUrl);
        if (!navResult.success) {
          return {
            success: false,
            error: navResult.error,
            source: 'instagram',
            timestamp: new Date(),
            duration: Date.now() - startTime,
            warnings
          };
        }
      }
      
      // Handle Instagram-specific blocking mechanisms
      await this.handleInstagramSpecificBlocking(page);
      
      // Check for blocking after navigation
      const pageAnalysis = await ScrapingErrorHandler.analyzePage(page, 'Instagram');
      if (pageAnalysis && !pageAnalysis.recoverable) {
        return {
          success: false,
          error: pageAnalysis,
          source: 'instagram',
          timestamp: new Date(),
          duration: Date.now() - startTime,
          warnings
        };
      }
      
      if (pageAnalysis) {
        warnings.push(ScrapingErrorHandler.getUserFriendlyMessage(pageAnalysis));
      }
      
      // Scrape posts from the profile with partial results support
      const postsResult = await this.scrapeProfilePostsSafely(page);
      
      const duration = Date.now() - startTime;
      
      if (postsResult.data.length === 0 && postsResult.errors.length > 0) {
        return {
          success: false,
          error: postsResult.errors[0],
          source: 'instagram',
          timestamp: new Date(),
          duration,
          warnings: [...warnings, ...postsResult.warnings]
        };
      }
      
      const success = postsResult.errors.length === 0;
      console.log(`${success ? '✅' : '⚠️'} Scraped ${postsResult.data.length} Instagram posts ${success ? 'successfully' : 'with warnings'}`);
      
      return {
        success: true,
        data: postsResult.data,
        source: 'instagram',
        timestamp: new Date(),
        duration,
        partialResults: !success || postsResult.data.length === 0,
        warnings: [...warnings, ...postsResult.warnings]
      };
      
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Instagram scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          `Instagram scraping failed for ${params.businessName}: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { businessName: params.businessName }
        ),
        source: 'instagram',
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

  private async searchForBusinessProfileSafely(
    page: Page, 
    businessName: string
  ): Promise<{ success: boolean; profileUrl?: string; error?: any }> {
    try {
      const searchUrl = `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(businessName)}`;
      console.log(`🔍 Searching Instagram for: ${businessName}`);
      
      const navResult = await ScrapingErrorHandler.safeNavigate(page, searchUrl);
      if (!navResult.success) {
        return { success: false, error: navResult.error };
      }
      
      // Wait for search results to load
      await page.waitForTimeout(3000);
      
      // Check for blocking on search page
      const searchPageAnalysis = await ScrapingErrorHandler.analyzePage(page, 'Instagram search');
      if (searchPageAnalysis && !searchPageAnalysis.recoverable) {
        return { success: false, error: searchPageAnalysis };
      }
      
      try {
        // Look for profile links in search results
        const profileLinks = await page.locator('a[href^="/"]').all();
        
        for (const link of profileLinks) {
          const href = await link.getAttribute('href');
          const text = await link.textContent();
          
          if (href && 
              href.match(/^\/[a-zA-Z0-9_.]+\/$/) && // Instagram username pattern
              !href.includes('/p/') && // Not a post
              !href.includes('/reel/') && // Not a reel
              !href.includes('/explore/') && // Not explore
              text && 
              text.toLowerCase().includes(businessName.toLowerCase().split(' ')[0])) {
            return { success: true, profileUrl: `https://www.instagram.com${href}` };
          }
        }
      } catch (error) {
        console.warn('Error searching in Instagram results:', error);
      }
      
      // Alternative: try direct username search approach
      const cleanBusinessName = businessName.toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .substring(0, 20); // Instagram username limits
      
      const possibleUsernames = [
        cleanBusinessName,
        `${cleanBusinessName}grooming`,
        `${cleanBusinessName}petgrooming`,
        `${cleanBusinessName}pets`,
        businessName.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '')
      ];
      
      // Try each possible username
      for (const username of possibleUsernames) {
        try {
          const profileUrl = `https://www.instagram.com/${username}/`;
          const response = await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
          
          if (response && response.status() === 200) {
            // Check if profile exists (not 404)
            const pageTitle = await page.title();
            if (!pageTitle.includes('Page Not Found') && !pageTitle.includes('404')) {
              console.log(`✅ Found potential Instagram profile: ${profileUrl}`);
              return { success: true, profileUrl };
            }
          }
        } catch (error) {
          // Continue to next username
          continue;
        }
      }
      
      return { 
        success: false, 
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.CONTENT_NOT_FOUND,
          `No Instagram profile found for "${businessName}"`,
          { businessName, searchUrl }
        )
      };
      
    } catch (error) {
      return { 
        success: false, 
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.NETWORK_ERROR,
          `Error searching for Instagram profile: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { businessName }
        )
      };
    }
  }

  private async handleInstagramSpecificBlocking(page: Page): Promise<void> {
    try {
      // Handle login prompts
      const loginPrompts = [
        'input[name="username"]',
        'input[type="text"][placeholder*="username"]',
        'button:has-text("Log In")',
        'button:has-text("Sign Up")'
      ];

      let loginPromptFound = false;
      for (const selector of loginPrompts) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 2000 })) {
            loginPromptFound = true;
            console.log('⚠️ Instagram login prompt detected');
            break;
          }
        } catch {
          // Continue checking
        }
      }

      if (loginPromptFound) {
        // Try to find and click close buttons
        const bypassButtons = [
          'button[aria-label="Close"]',
          'button:has-text("Not Now")',
          'svg[aria-label="Close"]',
          '[data-testid="close-button"]'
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
        'button:has-text("Not Now")',
        'button[aria-label="Cancel"]',
        'button[data-testid="turnOnNotifications"]'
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
      console.warn('Error handling Instagram specific blocking:', error);
    }
  }

  private async scrapeProfilePostsSafely(page: Page): Promise<PartialScrapeResult<InstagramPost>> {
    try {
      console.log('📱 Scraping Instagram posts...');
      
      // Wait for profile to load
      await page.waitForTimeout(5000);
      
      // Check if profile is private
      const privateProfile = await page.locator('h2:has-text("This Account is Private")').count();
      if (privateProfile > 0) {
        console.log('🔒 Instagram profile is private - cannot access posts');
        return {
          data: [],
          errors: [ScrapingErrorHandler.createScrapingError(
            ScrapingErrorType.ACCESS_BLOCKED,
            'Instagram profile is private',
            { context: 'Instagram profile access' },
            false
          )],
          warnings: ['Profile is private - posts are not accessible'],
          totalAttempted: 0,
          successfullyScraped: 0
        };
      }
      
      // Scroll down to ensure posts are loaded
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => window.scrollBy(0, 800));
        await page.waitForTimeout(1500);
      }
      
      // Extract basic post information
      const basicPostsResult = await page.evaluate(() => {
        const extractedPosts: Array<{
          postUrl: string;
          imageUrl: string;
          postId: string;
        }> = [];
        const errors: string[] = [];
        const warnings: string[] = [];
        
        // Look for post links in the profile grid
        const postLinks = document.querySelectorAll('a[href*="/p/"]');
        
        if (postLinks.length === 0) {
          errors.push('No posts found on profile - profile may be empty or structure changed');
          return { posts: extractedPosts, errors, warnings, totalAttempted: 0 };
        }
        
        // Process up to 3 posts
        const postsToProcess = Math.min(postLinks.length, 3);
        
        for (let i = 0; i < postsToProcess; i++) {
          const linkElement = postLinks[i] as HTMLAnchorElement;
          
          try {
            // Extract post URL
            const postUrl = linkElement.href;
            
            // Extract image from the link's img tag
            const imgElement = linkElement.querySelector('img');
            const imageUrl = imgElement?.src || imgElement?.getAttribute('data-src') || '';
            
            // Extract post ID
            const postId = postUrl.split('/p/')[1]?.split('/')[0] || `ig-post-${Date.now()}-${i}`;
            
            if (imageUrl && postUrl) {
              extractedPosts.push({
                postUrl,
                imageUrl,
                postId
              });
            } else {
              warnings.push(`Post ${i + 1}: Missing image or URL`);
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            errors.push(`Post ${i + 1}: Failed to extract basic info - ${errorMessage}`);
          }
        }
        
        return { posts: extractedPosts, errors, warnings, totalAttempted: postsToProcess };
      });

      if (basicPostsResult.posts.length === 0) {
        return {
          data: [],
          errors: basicPostsResult.errors.map(error => 
            ScrapingErrorHandler.createScrapingError(
              ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
              error,
              { context: 'Instagram posts extraction' }
            )
          ),
          warnings: basicPostsResult.warnings,
          totalAttempted: basicPostsResult.totalAttempted,
          successfullyScraped: 0
        };
      }
      
      // Get detailed information by visiting each post
      const detailedPosts: InstagramPost[] = [];
      const detailErrors: string[] = [];
      
      for (let i = 0; i < Math.min(basicPostsResult.posts.length, 3); i++) {
        const basicPost = basicPostsResult.posts[i];
        
        try {
          console.log(`📖 Getting details for post ${i + 1}/${basicPostsResult.posts.length}`);
          
          // Navigate to the individual post with error handling
          const navResult = await ScrapingErrorHandler.safeNavigate(page, basicPost.postUrl);
          if (!navResult.success) {
            detailErrors.push(`Post ${i + 1}: Failed to load details - ${navResult.error?.message}`);
            
            // Add basic post info even if we couldn't get details
            detailedPosts.push({
              id: basicPost.postId,
              imageUrl: basicPost.imageUrl,
              caption: '',
              timestamp: new Date(Date.now() - (i * 24 * 60 * 60 * 1000)),
              likes: 0,
              comments: 0,
              postUrl: basicPost.postUrl
            });
            continue;
          }
          
          await page.waitForTimeout(3000);
          
          // Extract detailed information
          const detailedInfo = await page.evaluate(() => {
            let caption = '';
            let likes = 0;
            let timestamp = new Date();
            
            // Extract caption
            const captionSelectors = [
              'meta[property="og:description"]',
              'article h1',
              'article span[dir="auto"]',
              '[data-testid="caption"] span'
            ];
            
            for (const selector of captionSelectors) {
              const element = document.querySelector(selector);
              if (element) {
                const content = element.getAttribute('content') || element.textContent || '';
                if (content && content.length > caption.length) {
                  caption = content.trim();
                }
              }
            }
            
            // Extract likes count
            const likeSelectors = [
              'button[aria-label*="like"] span',
              'section span:contains("likes")',
              'a[href*="/liked_by/"] span'
            ];
            
            for (const selector of likeSelectors) {
              const elements = document.querySelectorAll(selector);
              for (const element of elements) {
                const text = element.textContent || '';
                const likeMatch = text.match(/([0-9,]+)\s*likes?/i) || text.match(/^([0-9,]+)$/);
                if (likeMatch) {
                  likes = parseInt(likeMatch[1].replace(/,/g, ''));
                  break;
                }
              }
              if (likes > 0) break;
            }
            
            // Extract timestamp from meta tags or time elements
            const timeSelectors = [
              'time[datetime]',
              'meta[property="article:published_time"]'
            ];
            
            for (const selector of timeSelectors) {
              const element = document.querySelector(selector);
              if (element) {
                const datetime = element.getAttribute('datetime') || element.getAttribute('content');
                if (datetime) {
                  timestamp = new Date(datetime);
                  break;
                }
              }
            }
            
            return { caption, likes, timestamp };
          });
          
          // Create detailed post
          const detailedPost: InstagramPost = {
            id: basicPost.postId,
            imageUrl: basicPost.imageUrl,
            caption: detailedInfo.caption || '',
            likes: detailedInfo.likes,
            timestamp: detailedInfo.timestamp,
            comments: 0, // Comments are harder to extract reliably
            postUrl: basicPost.postUrl
          };
          
          detailedPosts.push(detailedPost);
          
          // Small delay between posts
          await page.waitForTimeout(1000);
          
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          detailErrors.push(`Post ${i + 1}: Error getting details - ${errorMessage}`);
          
          // Add basic post info even if we couldn't get details
          detailedPosts.push({
            id: basicPost.postId,
            imageUrl: basicPost.imageUrl,
            caption: '',
            timestamp: new Date(Date.now() - (i * 24 * 60 * 60 * 1000)),
            likes: 0,
            comments: 0,
            postUrl: basicPost.postUrl
          });
        }
      }
      
      // Combine all errors and warnings
      const allErrors = [...basicPostsResult.errors, ...detailErrors];
      const allWarnings = [...basicPostsResult.warnings];
      
      // Convert to proper error objects
      const scrapingErrors = allErrors.map(error => 
        ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          error,
          { context: 'Instagram posts extraction' }
        )
      );

      console.log(`✅ Successfully processed ${basicPostsResult.totalAttempted} posts, extracted ${detailedPosts.length} posts`);
      
      return {
        data: detailedPosts,
        errors: scrapingErrors,
        warnings: allWarnings,
        totalAttempted: basicPostsResult.totalAttempted,
        successfullyScraped: detailedPosts.length
      };
      
    } catch (error) {
      return {
        data: [],
        errors: [ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          `Failed to extract Instagram posts: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { context: 'Instagram posts extraction' }
        )],
        warnings: [],
        totalAttempted: 3,
        successfullyScraped: 0
      };
    }
  }
}

export const instagramScraper = new InstagramScraper();