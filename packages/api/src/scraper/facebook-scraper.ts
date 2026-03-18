import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { FacebookPost } from '@pet-grooming-finder/shared';

export interface FacebookScrapingParams {
  businessName: string;
}

export class FacebookScraper {
  private async searchForBusinessPage(page: Page, businessName: string): Promise<string | null> {
    try {
      // Navigate to Facebook search
      const searchUrl = `https://www.facebook.com/search/pages/?q=${encodeURIComponent(businessName)}`;
      console.log(`🔍 Searching Facebook for: ${businessName}`);
      
      await page.goto(searchUrl, { waitUntil: 'networkidle', timeout: 30000 });
      
      // Wait for search results to load
      await page.waitForTimeout(3000);
      
      // Look for the first page result
      const firstPageLink = await page.locator('a[href*="/"][aria-label*="profile"]').first();
      
      if (await firstPageLink.count() > 0) {
        const href = await firstPageLink.getAttribute('href');
        if (href) {
          // Convert relative URLs to absolute
          return href.startsWith('/') ? `https://www.facebook.com${href}` : href;
        }
      }
      
      // Alternative search approach - look for any link that might be a page
      const pageLinks = await page.locator('a[href*="/"][role="link"]').all();
      
      for (const link of pageLinks) {
        const href = await link.getAttribute('href');
        const text = await link.textContent();
        
        if (href && text && 
            text.toLowerCase().includes(businessName.toLowerCase().split(' ')[0]) &&
            !href.includes('/search/') &&
            !href.includes('/groups/') &&
            !href.includes('/events/')) {
          return href.startsWith('/') ? `https://www.facebook.com${href}` : href;
        }
      }
      
      return null;
    } catch (error) {
      console.warn('Error searching for Facebook page:', error);
      return null;
    }
  }

  private async scrapePagePosts(page: Page): Promise<FacebookPost[]> {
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
      const posts = await page.evaluate(() => {
        const extractedPosts: FacebookPost[] = [];
        
        // Try different selectors for posts
        const postSelectors = [
          '[data-pagelet^="FeedUnit"]',
          '[data-testid="story-subtitle"]',
          '.userContentWrapper',
          '[role="article"]',
          '.story_body_container'
        ];
        
        let postElements: NodeListOf<Element> | null = null;
        
        // Find posts using any available selector
        for (const selector of postSelectors) {
          postElements = document.querySelectorAll(selector);
          if (postElements.length > 0) {
            console.log(`Found ${postElements.length} posts with selector: ${selector}`);
            break;
          }
        }
        
        if (!postElements || postElements.length === 0) {
          console.log('No posts found with any selector');
          return extractedPosts;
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
              'p, span'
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
              '[role="img"] img'
            ];
            
            for (const selector of imageSelectors) {
              const imgElement = postElement.querySelector(selector) as HTMLImageElement;
              if (imgElement && (imgElement.src || imgElement.dataset.src)) {
                imageUrl = imgElement.src || imgElement.dataset.src;
                if (imageUrl && imageUrl.includes('scontent')) break;
              }
            }
            
            // Extract timestamp
            let timestamp = new Date();
            const timeSelectors = [
              'a[href*="/posts/"] abbr',
              '[data-testid="story-subtitle"] a',
              'abbr[data-utime]',
              'time'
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
                  if (timeText.includes('h')) {
                    const hours = parseInt(timeText.match(/\d+/)?.[0] || '0');
                    timestamp = new Date(now.getTime() - hours * 60 * 60 * 1000);
                  } else if (timeText.includes('d')) {
                    const days = parseInt(timeText.match(/\d+/)?.[0] || '0');
                    timestamp = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
                  } else if (timeText.includes('w')) {
                    const weeks = parseInt(timeText.match(/\d+/)?.[0] || '0');
                    timestamp = new Date(now.getTime() - weeks * 7 * 24 * 60 * 60 * 1000);
                  }
                  break;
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
              'span[data-ft*="feedback"]'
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
              'span[data-ft*="comments"]'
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
            }
          } catch (error) {
            console.warn(`Error processing post ${i}:`, error);
          }
        }
        
        return extractedPosts;
      });
      
      console.log(`✅ Successfully scraped ${posts.length} Facebook posts`);
      return posts;
      
    } catch (error) {
      console.error('Error scraping Facebook posts:', error);
      return [];
    }
  }

  async scrapeFacebookPosts(params: FacebookScrapingParams): Promise<FacebookPost[]> {
    let page: Page | null = null;
    
    try {
      console.log(`🕷️ Starting Facebook scraping for: ${params.businessName}`);
      page = await browserManager.createPage();
      
      // Set a longer timeout for Facebook
      page.setDefaultTimeout(45000);
      
      // Search for the business page
      const pageUrl = await this.searchForBusinessPage(page, params.businessName);
      
      if (!pageUrl) {
        console.log(`❌ No Facebook page found for: ${params.businessName}`);
        return [];
      }
      
      console.log(`📄 Found Facebook page: ${pageUrl}`);
      
      // Navigate to the business page
      await page.goto(pageUrl, { waitUntil: 'networkidle', timeout: 45000 });
      
      // Handle potential login prompts or restrictions
      try {
        // Check if we hit a login wall
        const loginElements = await page.locator('input[name="email"], input[type="email"]').count();
        if (loginElements > 0) {
          console.log('⚠️ Facebook requires login - attempting to continue without login');
          // Try to find and click "Not now" or similar buttons
          const notNowButton = page.locator('button:has-text("Not Now"), button:has-text("Not now"), [data-testid="close_button"]');
          if (await notNowButton.count() > 0) {
            await notNowButton.first().click();
            await page.waitForTimeout(2000);
          }
        }
      } catch (error) {
        console.warn('Could not handle login prompt:', error);
      }
      
      // Scrape posts from the page
      const posts = await this.scrapePagePosts(page);
      
      if (posts.length === 0) {
        console.log(`⚠️ No posts found on Facebook page for: ${params.businessName}`);
      }
      
      return posts;
      
    } catch (error) {
      console.error('Facebook scraping error:', error);
      return [];
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }
}

export const facebookScraper = new FacebookScraper();