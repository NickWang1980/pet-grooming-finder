import { Page } from 'playwright';
import { browserManager } from './browser.js';
import { MediaMention, ScrapeResult, ScrapingErrorType, PartialScrapeResult } from '@pet-grooming-finder/shared';
import { ScrapingErrorHandler } from './error-handler.js';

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

  async scrapeMediaMentions(params: MediaScrapingParams): Promise<ScrapeResult> {
    const startTime = Date.now();
    let page: Page | null = null;
    const warnings: string[] = [];
    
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
      
      // Perform the Google search with error handling
      const searchResult = await this.performGoogleSearchSafely(page, searchQuery);
      
      if (!searchResult.success) {
        // Try alternative search approaches
        const altQueries = [
          `${params.businessName}${locationPart} pet grooming reviews site:yelp.com OR site:trustpilot.com OR site:foursquare.com OR site:yellowpages.com`,
          `${params.businessName} pet grooming`,
          `${params.businessName} reviews`
        ];
        
        let altSuccess = false;
        for (const altQuery of altQueries) {
          console.log(`🔄 Trying alternative search: ${altQuery}`);
          const altResult = await this.performGoogleSearchSafely(page, altQuery);
          if (altResult.success) {
            altSuccess = true;
            if (altResult.warnings) {
              warnings.push(...altResult.warnings);
            }
            break;
          }
        }
        
        if (!altSuccess) {
          return {
            success: false,
            error: searchResult.error || ScrapingErrorHandler.createScrapingError(
              ScrapingErrorType.NETWORK_ERROR,
              'All search attempts failed',
              { businessName: params.businessName }
            ),
            source: 'media',
            timestamp: new Date(),
            duration: Date.now() - startTime,
            warnings
          };
        }
      } else if (searchResult.warnings) {
        warnings.push(...searchResult.warnings);
      }
      
      // Extract search results with partial results support
      const resultsExtraction = await this.extractSearchResultsSafely(page);
      
      const duration = Date.now() - startTime;
      
      if (resultsExtraction.data.length === 0 && resultsExtraction.errors.length > 0) {
        return {
          success: false,
          error: resultsExtraction.errors[0],
          source: 'media',
          timestamp: new Date(),
          duration,
          warnings: [...warnings, ...resultsExtraction.warnings]
        };
      }
      
      const success = resultsExtraction.errors.length === 0;
      console.log(`${success ? '✅' : '⚠️'} Scraped ${resultsExtraction.data.length} media mentions ${success ? 'successfully' : 'with warnings'}`);
      
      return {
        success: true,
        data: resultsExtraction.data,
        source: 'media',
        timestamp: new Date(),
        duration,
        partialResults: !success || resultsExtraction.data.length === 0,
        warnings: [...warnings, ...resultsExtraction.warnings]
      };
      
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('Media scraping error:', error);
      
      return {
        success: false,
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.UNKNOWN_ERROR,
          `Media scraping failed for ${params.businessName}: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { businessName: params.businessName }
        ),
        source: 'media',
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

  private async performGoogleSearchSafely(
    page: Page, 
    query: string
  ): Promise<{ success: boolean; error?: any; warnings?: string[] }> {
    const warnings: string[] = [];
    
    try {
      console.log(`🔍 Searching Google for: ${query}`);
      
      const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      const navResult = await ScrapingErrorHandler.safeNavigate(page, searchUrl);
      
      if (!navResult.success) {
        return { success: false, error: navResult.error };
      }
      
      // Check for blocking immediately after navigation
      const pageAnalysis = await ScrapingErrorHandler.analyzePage(page, 'Google search');
      if (pageAnalysis && !pageAnalysis.recoverable) {
        return { success: false, error: pageAnalysis };
      }
      
      if (pageAnalysis) {
        warnings.push(ScrapingErrorHandler.getUserFriendlyMessage(pageAnalysis));
      }
      
      // Handle cookie consent
      await ScrapingErrorHandler.attemptBypass(page);
      
      // Google-specific bypass attempts
      try {
        const cookieSelectors = [
          'button:has-text("Accept all")', 
          'button:has-text("I agree")', 
          'button[aria-label*="Accept"]', 
          '#L2AGLb'
        ];
        
        for (const selector of cookieSelectors) {
          try {
            const cookieButton = page.locator(selector).first();
            if (await cookieButton.isVisible({ timeout: 3000 })) {
              await cookieButton.click();
              console.log(`🍪 Accepted Google cookies with: ${selector}`);
              await page.waitForTimeout(1000);
              break;
            }
          } catch {
            // Continue to next selector
          }
        }
      } catch (error) {
        warnings.push('Could not handle cookie consent');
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
        warnings.push('Search results selectors not found, proceeding with generic wait');
      }

      return { success: true, warnings: warnings.length > 0 ? warnings : undefined };
      
    } catch (error) {
      return { 
        success: false, 
        error: ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.NETWORK_ERROR,
          `Error performing Google search: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { query }
        )
      };
    }
  }

  private async extractSearchResultsSafely(page: Page): Promise<PartialScrapeResult<MediaMention>> {
    try {
      console.log('📄 Extracting search results...');
      
      const result = await page.evaluate((mediaDomains: string[]) => {
        const extractedResults: MediaMention[] = [];
        const errors: string[] = [];
        const warnings: string[] = [];
        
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
        let usedSelector = '';
        
        for (const selector of resultSelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            searchResults = elements;
            usedSelector = selector;
            console.log(`Found ${elements.length} results with selector: ${selector}`);
            break;
          }
        }

        if (!searchResults || searchResults.length === 0) {
          errors.push('No search results found with any selector - Google may be blocking or page structure changed');
          return { results: extractedResults, errors, warnings, totalAttempted: 0, usedSelector };
        }
        
        const totalAttempted = Math.min(searchResults.length, 15); // Check more results to find media ones
        let mediaResultsFound = 0;
        
        for (let i = 0; i < totalAttempted; i++) {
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
            
            if (!linkElement) {
              warnings.push(`Result ${i + 1}: No valid link found`);
              continue;
            }
            
            url = linkElement.href;
            if (!url || url.startsWith('javascript:')) {
              warnings.push(`Result ${i + 1}: Invalid URL`);
              continue;
            }
            
            // Check if it's from a relevant media domain
            let domain = '';
            try {
              domain = new URL(url).hostname.toLowerCase();
            } catch (e) {
              warnings.push(`Result ${i + 1}: Could not parse domain from URL`);
              continue;
            }
            
            const isMediaDomain = mediaDomains.some(mediaDomain => domain.includes(mediaDomain));
            if (!isMediaDomain) {
              // Skip non-media domains silently for cleaner output
              continue;
            }
            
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
            
            if (!title) {
              warnings.push(`Result ${i + 1}: No title found`);
              continue;
            }
            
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
            
            // Use title as snippet if no snippet found
            if (!snippet && title) {
              snippet = title;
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
              
              mediaResultsFound++;
              
              // Stop when we have 5 media results
              if (extractedResults.length >= 5) break;
            }
            
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            errors.push(`Result ${i + 1}: Failed to extract - ${errorMessage}`);
            continue;
          }
        }
        
        if (extractedResults.length === 0 && mediaResultsFound === 0) {
          warnings.push('No media domain results found in search results');
        }
        
        return { 
          results: extractedResults, 
          errors, 
          warnings, 
          totalAttempted,
          usedSelector,
          mediaResultsFound
        };
      }, this.MEDIA_DOMAINS);
      
      // Convert to proper error objects
      const scrapingErrors = result.errors.map(error => 
        ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          error,
          { context: 'Google search results extraction', selector: result.usedSelector }
        )
      );

      console.log(`✅ Successfully processed ${result.totalAttempted} search results, found ${result.results.length} media mentions`);
      
      return {
        data: result.results,
        errors: scrapingErrors,
        warnings: result.warnings,
        totalAttempted: result.totalAttempted,
        successfullyScraped: result.results.length
      };
      
    } catch (error) {
      return {
        data: [],
        errors: [ScrapingErrorHandler.createScrapingError(
          ScrapingErrorType.PAGE_STRUCTURE_CHANGED,
          `Failed to extract search results: ${error instanceof Error ? error.message : 'Unknown error'}`,
          { context: 'Google search results extraction' }
        )],
        warnings: [],
        totalAttempted: 0,
        successfullyScraped: 0
      };
    }
  }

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
}

export const mediaScraper = new MediaScraper();