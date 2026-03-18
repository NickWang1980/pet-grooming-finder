import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { MediaMention } from '@pet-grooming-finder/shared';

export interface MediaScrapingParams {
  businessName: string;
  location?: string; // optional location context
}

export class MediaScraper {
  private readonly MEDIA_DOMAINS = [
    'yelp.com',
    'trustpilot.com',
    'foursquare.com',
    'yellowpages.com',
    'whitepages.com',
    'hotfrog.com',
    'superpages.com',
    'nextdoor.com',
    'thumbtack.com',
    'angi.com',
    'homeadvisor.com',
    'bark.com',
    'care.com',
    'rover.com',
    'wag.com',
    'petfinder.com'
  ];

  private isRelevantMediaDomain(url: string): boolean {
    const domain = this.extractDomain(url);
    return this.MEDIA_DOMAINS.some(mediaDomain => domain.includes(mediaDomain));
  }

  private extractDomain(url: string): string {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.toLowerCase();
    } catch (error) {
      return '';
    }
  }

  private async performGoogleSearch(page: Page, query: string): Promise<boolean> {
    console.log(`🔍 Searching Google for: ${query}`);
    
    try {
      const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      await page.goto(searchUrl, { 
        waitUntil: 'domcontentloaded', // Changed from 'networkidle' to be less strict
        timeout: 30000 
      });
      
      // Handle cookie consent if it appears
      try {
        const cookieButton = page.locator('button:has-text("Accept all"), button:has-text("I agree"), button[aria-label*="Accept"], #L2AGLb');
        await cookieButton.first().click({ timeout: 3000 });
        await page.waitForTimeout(1000);
      } catch (error) {
        // Cookie banner not found or couldn't click - continue
      }

      // Wait for search results with multiple attempts and selectors
      const searchResultSelectors = [
        'div[data-ved]',
        '.g',
        '#search',
        '#rso',
        '.MjjYud',
        '.tF2Cxc'
      ];

      let resultsFound = false;
      for (const selector of searchResultSelectors) {
        try {
          await page.waitForSelector(selector, { timeout: 5000 });
          resultsFound = true;
          console.log(`✅ Found search results with selector: ${selector}`);
          break;
        } catch (error) {
          continue;
        }
      }

      if (!resultsFound) {
        // One more attempt with a generic wait
        await page.waitForTimeout(3000);
        console.log('⚠️ Search results selectors not found, proceeding with generic wait');
      }

      return true;
      
    } catch (error) {
      console.warn('Error performing Google search:', error);
      return false;
    }
  }

  private async extractSearchResults(page: Page): Promise<MediaMention[]> {
    console.log('📄 Extracting search results...');
    
    const results = await page.evaluate((mediaDomains: string[]) => {
      const extractedResults: MediaMention[] = [];
      
      // Try multiple selectors for search results
      const resultSelectors = [
        'div[data-ved] .g',
        '.g',
        '.MjjYud',
        '.tF2Cxc',
        '#search .g',
        '#rso > div'
      ];

      let searchResults: NodeListOf<Element> | null = null;
      
      for (const selector of resultSelectors) {
        const elements = document.querySelectorAll(selector);
        if (elements.length > 0) {
          searchResults = elements;
          console.log(`Found ${elements.length} results with selector: ${selector}`);
          break;
        }
      }

      if (!searchResults) {
        console.log('No search results found with any selector');
        return extractedResults;
      }
      
      for (let i = 0; i < Math.min(searchResults.length, 15); i++) { // Check more results to find 5 media ones
        const result = searchResults[i];
        
        try {
          // Try multiple ways to find the link
          let linkElement: HTMLAnchorElement | null = null;
          let url = '';
          
          // Method 1: Look for h3 with parent link
          const h3Element = result.querySelector('h3');
          if (h3Element) {
            linkElement = h3Element.closest('a') as HTMLAnchorElement;
          }
          
          // Method 2: Look for first link in the result
          if (!linkElement) {
            linkElement = result.querySelector('a[href]') as HTMLAnchorElement;
          }
          
          // Method 3: Look for links with specific patterns
          if (!linkElement) {
            const links = result.querySelectorAll('a[href]');
            for (const link of links) {
              const href = (link as HTMLAnchorElement).href;
              if (href && !href.includes('google.com') && !href.startsWith('javascript:')) {
                linkElement = link as HTMLAnchorElement;
                break;
              }
            }
          }
          
          if (!linkElement) continue;
          
          url = linkElement.href;
          if (!url || url.startsWith('javascript:')) continue;
          
          // Check if it's from a relevant media domain
          let domain = '';
          try {
            domain = new URL(url).hostname.toLowerCase();
          } catch (e) {
            continue;
          }
          
          const isMediaDomain = mediaDomains.some(mediaDomain => domain.includes(mediaDomain));
          if (!isMediaDomain) continue;
          
          // Extract title
          let title = '';
          const titleSelectors = ['h3', '.LC20lb', '.DKV0Md', '[role="heading"]'];
          for (const selector of titleSelectors) {
            const titleElement = result.querySelector(selector);
            if (titleElement && titleElement.textContent) {
              title = titleElement.textContent.trim();
              break;
            }
          }
          
          if (!title) continue;
          
          // Extract snippet
          const snippetSelectors = [
            '.VwiC3b',
            '.s3v9rd',
            '.IsZvec',
            '.lEBKkf',
            '.hgKElc',
            '.yXK7lf',
            'span[data-ved] span',
            '.st'
          ];
          
          let snippet = '';
          for (const selector of snippetSelectors) {
            const snippetElement = result.querySelector(selector);
            if (snippetElement && snippetElement.textContent) {
              const text = snippetElement.textContent.trim();
              if (text.length > snippet.length && text.length > 20) {
                snippet = text;
              }
            }
          }
          
          // Extract any date information
          let timestamp = new Date(); // Default to current date
          const dateSelectors = ['.f', '.s', 'span[class*="date"]', 'time', '.MUxGbd'];
          
          for (const selector of dateSelectors) {
            const dateElement = result.querySelector(selector);
            if (dateElement && dateElement.textContent) {
              const dateText = dateElement.textContent;
              const dateMatch = dateText.match(/(\w+ \d{1,2}, \d{4})|(\d{1,2}\/\d{1,2}\/\d{4})|(\d+ days? ago)|(\d+ weeks? ago)|(\d+ months? ago)/i);
              
              if (dateMatch) {
                try {
                  const matchText = dateMatch[0];
                  if (matchText.includes('ago')) {
                    // Parse relative dates
                    const number = parseInt(matchText);
                    if (matchText.includes('day')) {
                      timestamp = new Date(Date.now() - number * 24 * 60 * 60 * 1000);
                    } else if (matchText.includes('week')) {
                      timestamp = new Date(Date.now() - number * 7 * 24 * 60 * 60 * 1000);
                    } else if (matchText.includes('month')) {
                      timestamp = new Date(Date.now() - number * 30 * 24 * 60 * 60 * 1000);
                    }
                  } else {
                    timestamp = new Date(matchText);
                  }
                } catch (error) {
                  // Keep default timestamp if parsing fails
                }
                break;
              }
            }
          }
          
          // Get favicon URL
          const favicon = `https://www.google.com/s2/favicons?sz=32&domain=${domain}`;
          
          // Determine source name from domain
          let source = domain;
          if (domain.includes('yelp')) source = 'Yelp';
          else if (domain.includes('trustpilot')) source = 'Trustpilot';
          else if (domain.includes('foursquare')) source = 'Foursquare';
          else if (domain.includes('yellowpages')) source = 'Yellow Pages';
          else if (domain.includes('whitepages')) source = 'White Pages';
          else if (domain.includes('nextdoor')) source = 'Nextdoor';
          else if (domain.includes('thumbtack')) source = 'Thumbtack';
          else if (domain.includes('angi')) source = 'Angi';
          else if (domain.includes('homeadvisor')) source = 'HomeAdvisor';
          else if (domain.includes('bark')) source = 'Bark';
          else if (domain.includes('care')) source = 'Care.com';
          else if (domain.includes('rover')) source = 'Rover';
          else if (domain.includes('wag')) source = 'Wag';
          else if (domain.includes('petfinder')) source = 'Petfinder';
          else {
            // Extract domain name without TLD
            const domainParts = domain.split('.');
            source = domainParts[0];
            source = source.charAt(0).toUpperCase() + source.slice(1);
          }
          
          if (title && url && snippet) {
            extractedResults.push({
              id: `media-${Date.now()}-${extractedResults.length}`,
              source,
              title,
              snippet,
              url,
              timestamp,
              domain,
              favicon
            });
          }
          
          // Stop when we have 5 media results
          if (extractedResults.length >= 5) break;
          
        } catch (error) {
          console.warn(`Error processing search result ${i}:`, error);
          continue;
        }
      }
      
      return extractedResults;
    }, this.MEDIA_DOMAINS);
    
    console.log(`✅ Found ${results.length} media mentions`);
    return results;
  }

  private async handleAntiBot(page: Page): Promise<void> {
    try {
      // Check for CAPTCHA or "I'm not a robot" challenges
      const captchaSelectors = [
        '#captcha',
        '.g-recaptcha',
        'iframe[src*="recaptcha"]',
        'h1:has-text("unusual traffic")',
        'h2:has-text("unusual traffic")',
        '.rc-anchor'
      ];
      
      for (const selector of captchaSelectors) {
        if (await page.locator(selector).count() > 0) {
          console.warn('🤖 CAPTCHA or bot detection encountered');
          // Wait a bit and try to continue
          await page.waitForTimeout(5000);
          break;
        }
      }
      
      // Check for rate limiting or blocking
      const blockSelectors = [
        'h1:has-text("Access denied")',
        'h1:has-text("Forbidden")',
        'h1:has-text("429")',
        '.error-code'
      ];
      
      for (const selector of blockSelectors) {
        if (await page.locator(selector).count() > 0) {
          console.warn('🚫 Access blocked or rate limited');
          throw new Error('Access blocked by Google');
        }
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'Access blocked by Google') {
        throw error;
      }
      // Other errors are warnings, continue
    }
  }

  async scrapeMediaMentions(params: MediaScrapingParams): Promise<MediaMention[]> {
    let page: Page | null = null;
    
    try {
      console.log(`🕷️ Starting media scraping for: ${params.businessName}`);
      page = await browserManager.createPage();
      
      // Set a reasonable timeout
      page.setDefaultTimeout(30000);
      
      // Set user agent and headers to look more like a real browser
      await page.setExtraHTTPHeaders({
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'DNT': '1',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Cache-Control': 'max-age=0'
      });
      
      // Construct the search query
      const locationPart = params.location ? ` ${params.location}` : '';
      const searchQuery = `"${params.businessName}"${locationPart} pet grooming reviews`;
      
      // Perform the Google search
      const searchSuccess = await this.performGoogleSearch(page, searchQuery);
      
      if (!searchSuccess) {
        console.log('🔄 Primary search failed, trying alternative approach...');
        // Try alternative search without quotes
        const altQuery = `${params.businessName}${locationPart} pet grooming reviews site:yelp.com OR site:trustpilot.com OR site:foursquare.com OR site:yellowpages.com`;
        const altSuccess = await this.performGoogleSearch(page, altQuery);
        
        if (!altSuccess) {
          console.warn('❌ All search attempts failed');
          return [];
        }
      }
      
      // Check for anti-bot measures
      await this.handleAntiBot(page);
      
      // Wait for results to fully load
      await page.waitForTimeout(3000);
      
      // Extract search results
      const results = await this.extractSearchResults(page);
      
      if (results.length === 0) {
        console.log('🔄 No results with quoted search, trying simpler query...');
        // Try even simpler search
        const simpleQuery = `${params.businessName} pet grooming`;
        const simpleSuccess = await this.performGoogleSearch(page, simpleQuery);
        
        if (simpleSuccess) {
          await this.handleAntiBot(page);
          await page.waitForTimeout(3000);
          const simpleResults = await this.extractSearchResults(page);
          return simpleResults;
        }
      }
      
      return results;
      
    } catch (error) {
      console.error('Media scraping error:', error);
      
      // Return empty array on error rather than throwing
      return [];
    } finally {
      if (page) {
        await browserManager.closePage(page);
      }
    }
  }
}

export const mediaScraper = new MediaScraper();