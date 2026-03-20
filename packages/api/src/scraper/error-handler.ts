import { Page } from 'playwright';
import { ScrapingError, ScrapingErrorType } from '@pet-grooming-finder/shared';

/**
 * Enhanced error handling utilities for web scraping
 * Provides CAPTCHA detection, blocking detection, and graceful error handling
 */

export class ScrapingErrorHandler {
  /**
   * Detect if a page shows CAPTCHA or verification challenges
   */
  static async detectCaptcha(page: Page): Promise<boolean> {
    try {
      // Common CAPTCHA selectors
      const captchaSelectors = [
        // reCAPTCHA
        '.g-recaptcha',
        '#recaptcha',
        '[data-sitekey]',
        'iframe[src*="recaptcha"]',
        
        // hCaptcha
        '.h-captcha',
        'iframe[src*="hcaptcha"]',
        
        // Cloudflare
        '.cf-browser-verification',
        '#cf-challenge-stage',
        '.cf-challenge-container',
        
        // Generic verification
        '[data-testid*="captcha"]',
        '[id*="captcha"]',
        '[class*="captcha"]',
        'form[action*="captcha"]',
        
        // Challenge pages
        '.challenge-form',
        '#challenge-form',
        'form[action*="challenge"]',
        
        // Verification text patterns
        'text*="verify you are human"',
        'text*="complete the security check"',
        'text*="prove you are not a robot"'
      ];

      for (const selector of captchaSelectors) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 1000 })) {
            console.log(`🔍 CAPTCHA detected with selector: ${selector}`);
            return true;
          }
        } catch {
          // Continue checking other selectors
        }
      }

      // Check page title for CAPTCHA indicators
      const title = await page.title();
      const captchaTitlePatterns = [
        /captcha/i,
        /verification/i,
        /security check/i,
        /prove.*human/i,
        /robot check/i
      ];

      for (const pattern of captchaTitlePatterns) {
        if (pattern.test(title)) {
          console.log(`🔍 CAPTCHA detected in title: ${title}`);
          return true;
        }
      }

      // Check for JavaScript challenges
      const jsChallenge = await page.evaluate(() => {
        return document.body.innerHTML.includes('Enable JavaScript') ||
               document.body.innerHTML.includes('JavaScript is required') ||
               document.body.innerHTML.includes('cf-browser-verification');
      });

      if (jsChallenge) {
        console.log('🔍 JavaScript challenge detected');
        return true;
      }

      return false;
    } catch (error) {
      console.warn('Error during CAPTCHA detection:', error);
      return false;
    }
  }

  /**
   * Detect if access is blocked (403, 429, etc.)
   */
  static async detectBlocking(page: Page): Promise<{ blocked: boolean; type?: ScrapingErrorType; details?: any }> {
    try {
      // Check response status
      const response = page.url() ? await page.goto(page.url(), { waitUntil: 'domcontentloaded', timeout: 5000 }) : null;
      
      if (response) {
        const status = response.status();
        
        if (status === 403) {
          return { 
            blocked: true, 
            type: ScrapingErrorType.ACCESS_BLOCKED,
            details: { statusCode: status, message: 'Access forbidden' }
          };
        }
        
        if (status === 429) {
          const retryAfter = response.headers()['retry-after'];
          return { 
            blocked: true, 
            type: ScrapingErrorType.RATE_LIMITED,
            details: { statusCode: status, retryAfter: retryAfter ? parseInt(retryAfter) : undefined }
          };
        }
        
        if (status >= 500) {
          return { 
            blocked: true, 
            type: ScrapingErrorType.NETWORK_ERROR,
            details: { statusCode: status, message: 'Server error' }
          };
        }
      }

      // Check for blocking messages in page content
      const blockingSelectors = [
        'text*="access denied"',
        'text*="blocked"',
        'text*="forbidden"',
        'text*="too many requests"',
        'text*="rate limited"',
        'text*="temporarily unavailable"',
        'text*="service unavailable"'
      ];

      for (const selector of blockingSelectors) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 1000 })) {
            console.log(`🚫 Blocking detected with selector: ${selector}`);
            return { 
              blocked: true, 
              type: ScrapingErrorType.ACCESS_BLOCKED,
              details: { message: await element.textContent() }
            };
          }
        } catch {
          // Continue checking
        }
      }

      return { blocked: false };
    } catch (error) {
      console.warn('Error during blocking detection:', error);
      return { blocked: false };
    }
  }

  /**
   * Detect if login is required
   */
  static async detectLoginRequired(page: Page): Promise<boolean> {
    try {
      const loginSelectors = [
        'input[type="password"]',
        'input[name="password"]',
        'form[action*="login"]',
        'button[type="submit"]:has-text("Sign In")',
        'button[type="submit"]:has-text("Log In")',
        'button[type="submit"]:has-text("Login")',
        '.login-form',
        '#login-form',
        '[data-testid*="login"]'
      ];

      for (const selector of loginSelectors) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 1000 })) {
            console.log(`🔐 Login required detected with selector: ${selector}`);
            return true;
          }
        } catch {
          // Continue checking
        }
      }

      // Check URL patterns
      const url = page.url();
      const loginUrlPatterns = [
        /login/i,
        /signin/i,
        /auth/i,
        /authentication/i
      ];

      for (const pattern of loginUrlPatterns) {
        if (pattern.test(url)) {
          console.log(`🔐 Login required detected in URL: ${url}`);
          return true;
        }
      }

      return false;
    } catch (error) {
      console.warn('Error during login detection:', error);
      return false;
    }
  }

  /**
   * Create a standardized scraping error
   */
  static createScrapingError(
    type: ScrapingErrorType,
    message: string,
    details?: any,
    recoverable: boolean = true
  ): ScrapingError {
    return {
      type,
      message,
      details,
      recoverable,
      timestamp: new Date()
    };
  }

  /**
   * Analyze page and determine the most appropriate error type
   */
  static async analyzePage(page: Page, context?: string): Promise<ScrapingError | null> {
    try {
      // Check for CAPTCHA first
      if (await this.detectCaptcha(page)) {
        return this.createScrapingError(
          ScrapingErrorType.CAPTCHA_DETECTED,
          `CAPTCHA detected on ${context || 'page'}. Manual verification required.`,
          { url: page.url() },
          false // CAPTCHAs typically require manual intervention
        );
      }

      // Check for blocking
      const blockingResult = await this.detectBlocking(page);
      if (blockingResult.blocked) {
        const suggestions = [];
        
        if (blockingResult.type === ScrapingErrorType.RATE_LIMITED) {
          suggestions.push('Wait before retrying');
          if (blockingResult.details?.retryAfter) {
            suggestions.push(`Retry after ${blockingResult.details.retryAfter} seconds`);
          }
        } else if (blockingResult.type === ScrapingErrorType.ACCESS_BLOCKED) {
          suggestions.push('Try different user agent');
          suggestions.push('Use proxy or VPN');
        }

        return this.createScrapingError(
          blockingResult.type!,
          `Access blocked on ${context || 'page'}: ${blockingResult.details?.message || 'Unknown reason'}`,
          {
            url: page.url(),
            ...blockingResult.details,
            suggestions
          },
          blockingResult.type === ScrapingErrorType.RATE_LIMITED
        );
      }

      // Check for login requirement
      if (await this.detectLoginRequired(page)) {
        return this.createScrapingError(
          ScrapingErrorType.LOGIN_REQUIRED,
          `Login required to access ${context || 'page'}`,
          { 
            url: page.url(),
            suggestions: ['Authentication required', 'Consider alternative data sources']
          },
          false
        );
      }

      return null;
    } catch (error) {
      return this.createScrapingError(
        ScrapingErrorType.UNKNOWN_ERROR,
        `Error analyzing page: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { url: page.url() }
      );
    }
  }

  /**
   * Handle navigation errors and timeouts gracefully
   */
  static async safeNavigate(
    page: Page, 
    url: string, 
    options?: { timeout?: number; waitUntil?: any }
  ): Promise<{ success: boolean; error?: ScrapingError }> {
    const timeout = options?.timeout || 30000;
    const waitUntil = options?.waitUntil || 'networkidle';

    try {
      console.log(`🌐 Navigating to: ${url}`);
      
      const response = await page.goto(url, { 
        waitUntil, 
        timeout,
        // Continue even if some resources fail to load
        waitUntil: 'domcontentloaded'
      });

      if (!response) {
        return {
          success: false,
          error: this.createScrapingError(
            ScrapingErrorType.NETWORK_ERROR,
            `Failed to load page: ${url}`,
            { url }
          )
        };
      }

      const status = response.status();
      if (status >= 400) {
        let errorType = ScrapingErrorType.NETWORK_ERROR;
        
        if (status === 403) errorType = ScrapingErrorType.ACCESS_BLOCKED;
        else if (status === 429) errorType = ScrapingErrorType.RATE_LIMITED;
        else if (status === 404) errorType = ScrapingErrorType.CONTENT_NOT_FOUND;

        return {
          success: false,
          error: this.createScrapingError(
            errorType,
            `HTTP ${status} error loading ${url}`,
            { url, statusCode: status }
          )
        };
      }

      // Check for common issues on the loaded page
      const pageError = await this.analyzePage(page, url);
      if (pageError) {
        return { success: false, error: pageError };
      }

      console.log(`✅ Successfully navigated to: ${url}`);
      return { success: true };

    } catch (error) {
      let errorType = ScrapingErrorType.NETWORK_ERROR;
      let message = `Navigation failed for ${url}`;

      if (error instanceof Error) {
        if (error.message.includes('timeout')) {
          errorType = ScrapingErrorType.TIMEOUT;
          message = `Navigation timeout for ${url}`;
        } else if (error.message.includes('net::ERR_NAME_NOT_RESOLVED')) {
          errorType = ScrapingErrorType.NETWORK_ERROR;
          message = `DNS resolution failed for ${url}`;
        }
      }

      return {
        success: false,
        error: this.createScrapingError(
          errorType,
          message,
          { url, originalError: error instanceof Error ? error.message : String(error) }
        )
      };
    }
  }

  /**
   * Attempt to bypass common blocking mechanisms
   */
  static async attemptBypass(page: Page): Promise<boolean> {
    try {
      // Try to dismiss cookie banners
      const cookieSelectors = [
        'button:has-text("Accept")',
        'button:has-text("Accept All")',
        'button:has-text("I Accept")',
        'button:has-text("Got it")',
        'button:has-text("OK")',
        '.cookie-banner button',
        '#cookie-consent button'
      ];

      for (const selector of cookieSelectors) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 2000 })) {
            await element.click();
            console.log(`🍪 Dismissed cookie banner with: ${selector}`);
            await page.waitForTimeout(1000);
            break;
          }
        } catch {
          // Continue trying other selectors
        }
      }

      // Try to dismiss modal dialogs
      const modalSelectors = [
        'button:has-text("Close")',
        'button:has-text("X")',
        'button:has-text("Not now")',
        'button:has-text("Maybe later")',
        '.modal-close',
        '[data-testid="close"]',
        '.close-button'
      ];

      for (const selector of modalSelectors) {
        try {
          const element = await page.locator(selector).first();
          if (await element.isVisible({ timeout: 2000 })) {
            await element.click();
            console.log(`❌ Dismissed modal with: ${selector}`);
            await page.waitForTimeout(1000);
            break;
          }
        } catch {
          // Continue trying other selectors
        }
      }

      return true;
    } catch (error) {
      console.warn('Error during bypass attempt:', error);
      return false;
    }
  }

  /**
   * Get user-friendly error message for display
   */
  static getUserFriendlyMessage(error: ScrapingError): string {
    switch (error.type) {
      case ScrapingErrorType.CAPTCHA_DETECTED:
        return 'Verification required by the website. Data may be incomplete.';
      
      case ScrapingErrorType.ACCESS_BLOCKED:
        return 'Access was blocked by the website. Some information may be unavailable.';
      
      case ScrapingErrorType.LOGIN_REQUIRED:
        return 'Login required to access this content. Some data may be missing.';
      
      case ScrapingErrorType.RATE_LIMITED:
        return 'Request limit reached. Please try again later.';
      
      case ScrapingErrorType.CONTENT_NOT_FOUND:
        return 'Content not found or no longer available.';
      
      case ScrapingErrorType.TIMEOUT:
        return 'Request timed out. The website may be slow or unreachable.';
      
      case ScrapingErrorType.NETWORK_ERROR:
        return 'Network error occurred. Please check your connection.';
      
      case ScrapingErrorType.PAGE_STRUCTURE_CHANGED:
        return 'Website layout has changed. Results may be incomplete.';
      
      default:
        return 'An unexpected error occurred while gathering data.';
    }
  }
}