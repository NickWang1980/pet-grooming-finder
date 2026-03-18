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
        '--disable-renderer-backgrounding'
      ]
    });

    this.context = await this.browser.newContext({
      userAgent: this.config.userAgent,
      viewport: { width: 1920, height: 1080 },
      ignoreHTTPSErrors: true,
      permissions: ['geolocation']
    });

    console.log('✅ Browser initialized');
  }

  async createPage(): Promise<Page> {
    await this.initialize();
    
    if (!this.context) {
      throw new Error('Browser context not initialized');
    }

    const page = await this.context.newPage();
    
    // Set timeout
    page.setDefaultTimeout(this.config.timeout);
    page.setDefaultNavigationTimeout(this.config.timeout);

    // Block unnecessary resources for faster loading
    await page.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      if (['font', 'media', 'websocket'].includes(resourceType)) {
        route.abort();
      } else {
        route.continue();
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
}

// Singleton instance
export const browserManager = new BrowserManager();

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('🛑 Shutting down browser...');
  await browserManager.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('🛑 Shutting down browser...');
  await browserManager.close();
  process.exit(0);
});