import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { ScraperConfig } from '@pet-grooming-finder/shared';

class BrowserManager {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private config: ScraperConfig;

  constructor(config?: Partial<ScraperConfig>) {
    this.config = {
      timeout: parseInt(process.env.SCRAPER_TIMEOUT || '30000'),
      maxConcurrency: parseInt(process.env.SCRAPER_CONCURRENT_LIMIT || '3'),
      retryAttempts: parseInt(process.env.SCRAPER_RETRY_ATTEMPTS || '3'),
      headless: process.env.NODE_ENV !== 'development',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      ...config
    };
  }

  async initialize(): Promise<void> {
    if (this.browser) {
      return; // Already initialized
    }

    console.log('🔧 Initializing browser...');
    console.log(`⚙️ Browser config: timeout=${this.config.timeout}ms, maxConcurrency=${this.config.maxConcurrency}, retryAttempts=${this.config.retryAttempts}`);
    
    this.browser = await chromium.launch({
      headless: this.config.headless,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-blink-features=AutomationControlled'
      ]
    });

    this.context = await this.browser.newContext({
      userAgent: this.config.userAgent,
      viewport: { width: 1920, height: 1080 },
      ignoreHTTPSErrors: true,
      permissions: ['geolocation'],
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    console.log('✅ Browser initialized');
  }

  async createPage(): Promise<Page> {
    await this.initialize();
    
    if (!this.context) {
      throw new Error('Browser context not initialized');
    }

    const page = await this.context.newPage();
    
    // Set timeout - this should be consistent with rate limiter timeout
    page.setDefaultTimeout(this.config.timeout);
    page.setDefaultNavigationTimeout(this.config.timeout);

    // Add stealth behavior to avoid detection
    await page.addInitScript(() => {
      // Remove webdriver property
      delete (window as any).webdriver;
      
      // Override the plugins property to use a custom getter
      Object.defineProperty(navigator, 'plugins', {
        get() {
          return [1, 2, 3, 4, 5];
        },
      });

      // Override the languages property to use a custom getter
      Object.defineProperty(navigator, 'languages', {
        get() {
          return ['en-US', 'en'];
        },
      });
    });

    // Block unnecessary resources for faster loading and reduced detection
    await page.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      const url = route.request().url();
      
      // Block known tracking and analytics
      if (url.includes('google-analytics') || 
          url.includes('googletagmanager') ||
          url.includes('facebook.com/tr') ||
          url.includes('doubleclick')) {
        route.abort();
        return;
      }
      
      // Block media for faster loading
      if (['font', 'media', 'websocket'].includes(resourceType)) {
        route.abort();
      } else {
        route.continue();
      }
    });

    // Add random delays to mouse movements
    page.mouse.move = new Proxy(page.mouse.move, {
      apply: async (target, thisArg, argArray) => {
        // Add small random delay before mouse movements
        await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
        return target.apply(thisArg, argArray);
      }
    });

    return page;
  }

  async closePage(page: Page): Promise<void> {
    try {
      if (!page.isClosed()) {
        await page.close();
      }
    } catch (error) {
      console.warn('Error closing page:', error);
    }
  }

  async close(): Promise<void> {
    try {
      if (this.context) {
        await this.context.close();
        this.context = null;
      }
      
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
      
      console.log('🔧 Browser closed');
    } catch (error) {
      console.error('Error closing browser:', error);
    }
  }

  // Alias for close() for compatibility with tests
  async cleanup(): Promise<void> {
    await this.close();
  }

  isInitialized(): boolean {
    return this.browser !== null && this.context !== null;
  }

  getConfig(): ScraperConfig {
    return this.config;
  }

  /**
   * Update configuration (useful for testing different timeout values)
   */
  updateConfig(newConfig: Partial<ScraperConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log(`🔄 Browser manager config updated: ${JSON.stringify(this.config)}`);
  }

  /**
   * Create a page with specific timeout
   */
  async createPageWithTimeout(timeoutMs: number): Promise<Page> {
    const page = await this.createPage();
    page.setDefaultTimeout(timeoutMs);
    page.setDefaultNavigationTimeout(timeoutMs);
    return page;
  }

  /**
   * Get browser memory usage (useful for monitoring)
   */
  async getMemoryUsage(): Promise<{ used: number; total: number } | null> {
    if (!this.browser) return null;
    
    try {
      const contexts = this.browser.contexts();
      let totalPages = 0;
      
      for (const context of contexts) {
        totalPages += context.pages().length;
      }
      
      return {
        used: totalPages,
        total: this.config.maxConcurrency
      };
    } catch (error) {
      console.warn('Could not get browser memory usage:', error);
      return null;
    }
  }
}

// Singleton instance
export const browserManager = new BrowserManager();

// Graceful shutdown handlers
const shutdownHandler = async (signal: string) => {
  console.log(`🛑 Received ${signal}, shutting down browser...`);
  await browserManager.close();
  process.exit(0);
};

process.on('SIGINT', () => shutdownHandler('SIGINT'));
process.on('SIGTERM', () => shutdownHandler('SIGTERM'));

// Handle uncaught errors
process.on('uncaughtException', async (error) => {
  console.error('🚨 Uncaught exception:', error);
  await browserManager.close();
  process.exit(1);
});

process.on('unhandledRejection', async (reason, promise) => {
  console.error('🚨 Unhandled rejection at:', promise, 'reason:', reason);
  await browserManager.close();
  process.exit(1);
});