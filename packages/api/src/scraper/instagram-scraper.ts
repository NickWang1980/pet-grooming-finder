import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { InstagramPost } from '@pet-grooming-finder/shared';

export interface InstagramScrapingParams {
  businessName: string;
}

export class InstagramScraper {
  private async searchForBusinessProfile(page: Page, businessName: string): Promise<string | null> {
    try {
      // Navigate to Instagram search
      const searchUrl = `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(businessName)}`;
      console.log(`🔍 Searching Instagram for: ${businessName}`);
      
      await page.goto(searchUrl, { waitUntil: 'networkidle', timeout: 30000 });
      
      // Wait for search results to load
      await page.waitForTimeout(3000);
      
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
          return `https://www.instagram.com${href}`;
        }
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
          await page.goto(profileUrl, { waitUntil: 'networkidle', timeout: 15000 });
          
          // Check if profile exists (not 404)
          const pageTitle = await page.title();
          if (!pageTitle.includes('Page Not Found') && !pageTitle.includes('404')) {
            console.log(`✅ Found potential Instagram profile: ${profileUrl}`);
            return profileUrl;
          }
        } catch (error) {
          // Continue to next username
          continue;
        }
      }
      
      return null;
    } catch (error) {
      console.warn('Error searching for Instagram profile:', error);
      return null;
    }
  }

  private async scrapeProfilePosts(page: Page): Promise<InstagramPost[]> {
    try {
      console.log('📱 Scraping Instagram posts...');
      
      // Wait for profile to load
      await page.waitForTimeout(5000);
      
      // Check if profile is private
      const privateProfile = await page.locator('h2:has-text("This Account is Private")').count();
      if (privateProfile > 0) {
        console.log('🔒 Instagram profile is private - cannot access posts');
        return [];
      }
      
      // Scroll down to ensure posts are loaded
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => window.scrollBy(0, 800));
        await page.waitForTimeout(1500);
      }
      
      // Extract posts
      const posts = await page.evaluate(() => {
        const extractedPosts: InstagramPost[] = [];
        
        // Look for post links in the profile grid
        const postLinks = document.querySelectorAll('a[href*="/p/"]');
        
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
            
            // Extract basic info from the link's structure
            const postId = postUrl.split('/p/')[1]?.split('/')[0] || `ig-post-${Date.now()}-${i}`;
            
            // For now, we'll use placeholder values for likes and timestamp
            // In a more sophisticated scraper, we could open each post to get detailed info
            const post: InstagramPost = {
              id: postId,
              imageUrl,
              caption: '', // Would need to open individual post to get caption
              timestamp: new Date(Date.now() - (i * 24 * 60 * 60 * 1000)), // Approximate timestamps
              likes: 0, // Would need to open individual post to get likes
              comments: 0,
              postUrl
            };
            
            if (imageUrl) {
              extractedPosts.push(post);
            }
          } catch (error) {
            console.warn(`Error processing Instagram post ${i}:`, error);
          }
        }
        
        return extractedPosts;
      });
      
      // Now get detailed information by visiting each post
      const detailedPosts: InstagramPost[] = [];
      
      for (let i = 0; i < Math.min(posts.length, 3); i++) {
        const post = posts[i];
        
        try {
          console.log(`📖 Getting details for post ${i + 1}/${posts.length}`);
          
          // Navigate to the individual post
          await page.goto(post.postUrl!, { waitUntil: 'networkidle', timeout: 15000 });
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
          
          // Update the post with detailed information
          const detailedPost: InstagramPost = {
            ...post,
            caption: detailedInfo.caption || '',
            likes: detailedInfo.likes,
            timestamp: detailedInfo.timestamp
          };
          
          detailedPosts.push(detailedPost);
          
          // Small delay between posts
          await page.waitForTimeout(1000);
          
        } catch (error) {
          console.warn(`Error getting details for post ${i}:`, error);
          // Add the basic post info even if we couldn't get details
          detailedPosts.push(post);
        }
      }
      
      console.log(`✅ Successfully scraped ${detailedPosts.length} Instagram posts`);
      return detailedPosts;
      
    } catch (error) {
      console.error('Error scraping Instagram posts:', error);
      return [];
    }
  }

  async scrapeInstagramPosts(params: InstagramScrapingParams): Promise<InstagramPost[]> {
    let page: Page | null = null;
    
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
      const profileUrl = await this.searchForBusinessProfile(page, params.businessName);
      
      if (!profileUrl) {
        console.log(`❌ No Instagram profile found for: ${params.businessName}`);
        return [];
      }
      
      console.log(`📄 Found Instagram profile: ${profileUrl}`);
      
      // Navigate to the business profile (if not already there)
      if (page.url() !== profileUrl) {
        await page.goto(profileUrl, { waitUntil: 'networkidle', timeout: 30000 });
      }
      
      // Handle potential login prompts
      try {
        // Check if we hit a login wall
        const loginElements = await page.locator('input[name="username"], input[type="text"][placeholder*="username"]').count();
        if (loginElements > 0) {
          console.log('⚠️ Instagram requires login - attempting to continue without login');
          // Try to find and click "Not now" or close buttons
          const closeButtons = page.locator('button[aria-label="Close"], button:has-text("Not Now"), svg[aria-label="Close"]');
          if (await closeButtons.count() > 0) {
            await closeButtons.first().click();
            await page.waitForTimeout(2000);
          }
        }
      } catch (error) {
        console.warn('Could not handle login prompt:', error);
      }
      
      // Scrape posts from the profile
      const posts = await this.scrapeProfilePosts(page);
      
      if (posts.length === 0) {
        console.log(`⚠️ No posts found on Instagram profile for: ${params.businessName}`);
      }
      
      return posts;
      
    } catch (error) {
      console.error('Instagram scraping error:', error);
      return [];
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }
}

export const instagramScraper = new InstagramScraper();