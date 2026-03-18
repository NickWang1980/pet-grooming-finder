/**
 * Rate Limiter Service
 * Manages concurrent scraping operations to prevent overloading target sites
 * and implements exponential backoff retry logic
 */

export interface RateLimitConfig {
  maxConcurrent: number;
  timeoutMs: number;
  retryAttempts: number;
  baseDelayMs: number; // Base delay for exponential backoff
}

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  timeoutMs: number;
  onRetry?: (attempt: number, error: Error) => void;
}

/**
 * Semaphore-based rate limiter for controlling concurrent operations
 */
export class RateLimiter {
  private semaphore: number;
  private readonly maxConcurrent: number;
  private readonly queue: Array<{
    resolve: (value: number) => void;
    reject: (reason?: any) => void;
    timestamp: number;
  }> = [];

  constructor(maxConcurrent: number = 3) {
    this.maxConcurrent = maxConcurrent;
    this.semaphore = maxConcurrent;
  }

  /**
   * Acquire a slot for execution
   * Returns a promise that resolves when a slot is available
   */
  async acquire(timeoutMs: number = 30000): Promise<number> {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        // Remove from queue if timeout
        const index = this.queue.findIndex(item => item.resolve === resolve);
        if (index !== -1) {
          this.queue.splice(index, 1);
        }
        reject(new Error('Rate limiter timeout: no slot available'));
      }, timeoutMs);

      if (this.semaphore > 0) {
        this.semaphore--;
        clearTimeout(timeoutId);
        resolve(this.semaphore);
      } else {
        // Add to queue
        this.queue.push({
          resolve: (value) => {
            clearTimeout(timeoutId);
            resolve(value);
          },
          reject: (reason) => {
            clearTimeout(timeoutId);
            reject(reason);
          },
          timestamp: Date.now()
        });
      }
    });
  }

  /**
   * Release a slot back to the pool
   */
  release(): void {
    this.semaphore++;
    
    // Process queue
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) {
        this.semaphore--;
        next.resolve(this.semaphore);
      }
    }
  }

  /**
   * Get current status
   */
  getStatus(): {
    available: number;
    inUse: number;
    queued: number;
    maxConcurrent: number;
  } {
    return {
      available: this.semaphore,
      inUse: this.maxConcurrent - this.semaphore,
      queued: this.queue.length,
      maxConcurrent: this.maxConcurrent
    };
  }

  /**
   * Clear the queue (useful for cleanup)
   */
  clear(): void {
    // Reject all queued requests
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      if (item) {
        item.reject(new Error('Rate limiter cleared'));
      }
    }
    // Reset semaphore
    this.semaphore = this.maxConcurrent;
  }
}

/**
 * Exponential backoff retry utility
 */
export class RetryHandler {
  /**
   * Execute a function with exponential backoff retry
   */
  static async withRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions
  ): Promise<T> {
    let lastError: Error;
    
    for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
      try {
        // Set timeout for this attempt
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Operation timeout')), options.timeoutMs);
        });
        
        const result = await Promise.race([fn(), timeoutPromise]);
        
        // Success!
        if (attempt > 1) {
          console.log(`✅ Operation succeeded on attempt ${attempt}/${options.maxAttempts}`);
        }
        return result;
        
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt === options.maxAttempts) {
          console.error(`❌ Operation failed after ${options.maxAttempts} attempts:`, lastError.message);
          throw lastError;
        }
        
        // Calculate delay with exponential backoff
        const delay = options.baseDelayMs * Math.pow(2, attempt - 1);
        const jitter = Math.random() * 0.1 * delay; // Add 10% jitter
        const totalDelay = Math.floor(delay + jitter);
        
        console.warn(`⚠️ Attempt ${attempt}/${options.maxAttempts} failed: ${lastError.message}`);
        console.log(`🔄 Retrying in ${totalDelay}ms...`);
        
        // Call retry callback if provided
        if (options.onRetry) {
          try {
            options.onRetry(attempt, lastError);
          } catch (callbackError) {
            console.warn('Retry callback error:', callbackError);
          }
        }
        
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, totalDelay));
      }
    }
    
    throw lastError!;
  }
}

/**
 * Rate-limited scraper wrapper
 */
export class RateLimitedScraper {
  private rateLimiter: RateLimiter;
  private config: RateLimitConfig;

  constructor(config?: Partial<RateLimitConfig>) {
    this.config = {
      maxConcurrent: 3,
      timeoutMs: 30000,
      retryAttempts: 3,
      baseDelayMs: 1000,
      ...config
    };
    
    this.rateLimiter = new RateLimiter(this.config.maxConcurrent);
  }

  /**
   * Execute a scraping function with rate limiting and retry logic
   */
  async execute<T>(
    scraperFn: () => Promise<T>,
    context?: string
  ): Promise<T> {
    const startTime = Date.now();
    const operation = context || 'scraping operation';
    
    console.log(`🚀 Starting rate-limited ${operation}...`);
    
    // Get rate limiter status
    const status = this.rateLimiter.getStatus();
    console.log(`📊 Rate limiter status: ${status.inUse}/${status.maxConcurrent} in use, ${status.queued} queued`);
    
    // Acquire rate limit slot
    let acquired = false;
    try {
      await this.rateLimiter.acquire(this.config.timeoutMs);
      acquired = true;
      console.log(`✅ Acquired slot for ${operation}`);
      
      // Execute with retry logic
      const result = await RetryHandler.withRetry(
        scraperFn,
        {
          maxAttempts: this.config.retryAttempts,
          baseDelayMs: this.config.baseDelayMs,
          timeoutMs: this.config.timeoutMs,
          onRetry: (attempt, error) => {
            console.log(`🔄 ${operation} retry ${attempt}/${this.config.retryAttempts}: ${error.message}`);
          }
        }
      );
      
      const duration = Date.now() - startTime;
      console.log(`✅ ${operation} completed successfully in ${duration}ms`);
      
      return result;
      
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`❌ ${operation} failed after ${duration}ms: ${errorMessage}`);
      throw error;
      
    } finally {
      // Always release the slot
      if (acquired) {
        this.rateLimiter.release();
        console.log(`🔓 Released slot for ${operation}`);
      }
    }
  }

  /**
   * Execute multiple scraping functions with rate limiting
   */
  async executeAll<T>(
    scraperFunctions: Array<{
      fn: () => Promise<T>;
      name: string;
    }>
  ): Promise<Array<{ name: string; result?: T; error?: Error }>> {
    console.log(`🚀 Starting ${scraperFunctions.length} rate-limited operations...`);
    
    const promises = scraperFunctions.map(async (scraper) => {
      try {
        const result = await this.execute(scraper.fn, scraper.name);
        return { name: scraper.name, result };
      } catch (error) {
        return { 
          name: scraper.name, 
          error: error instanceof Error ? error : new Error(String(error)) 
        };
      }
    });
    
    const results = await Promise.all(promises);
    
    const successful = results.filter(r => r.result !== undefined);
    const failed = results.filter(r => r.error !== undefined);
    
    console.log(`📊 Rate-limited execution completed: ${successful.length} successful, ${failed.length} failed`);
    
    return results;
  }

  /**
   * Get current configuration
   */
  getConfig(): RateLimitConfig {
    return { ...this.config };
  }

  /**
   * Get rate limiter status
   */
  getStatus(): {
    available: number;
    inUse: number;
    queued: number;
    maxConcurrent: number;
  } {
    return this.rateLimiter.getStatus();
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<RateLimitConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // If maxConcurrent changed, we need a new rate limiter
    if (newConfig.maxConcurrent !== undefined && newConfig.maxConcurrent !== this.rateLimiter.getStatus().maxConcurrent) {
      const oldStatus = this.rateLimiter.getStatus();
      this.rateLimiter.clear();
      this.rateLimiter = new RateLimiter(newConfig.maxConcurrent);
      console.log(`🔄 Rate limiter updated: ${oldStatus.maxConcurrent} -> ${newConfig.maxConcurrent} max concurrent`);
    }
  }

  /**
   * Clear all pending operations
   */
  clear(): void {
    this.rateLimiter.clear();
    console.log('🧹 Rate limiter cleared');
  }
}

// Default rate-limited scraper instance
export const rateLimitedScraper = new RateLimitedScraper({
  maxConcurrent: parseInt(process.env.SCRAPER_CONCURRENT_LIMIT || '3'),
  timeoutMs: parseInt(process.env.SCRAPER_TIMEOUT || '30000'),
  retryAttempts: parseInt(process.env.SCRAPER_RETRY_ATTEMPTS || '3'),
  baseDelayMs: parseInt(process.env.SCRAPER_RETRY_BASE_DELAY || '1000')
});