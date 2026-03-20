import { CacheEntry } from '@pet-grooming-finder/shared';
import { logger } from '../utils/logger.js';

/**
 * In-memory cache service with TTL support
 * Caches scraping results to avoid re-scraping the same business within the TTL
 */
export class InMemoryCache {
  private cache = new Map<string, CacheEntry<any>>();
  private readonly defaultTTL: number;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(defaultTTLSeconds: number = 3600) { // 1 hour default
    this.defaultTTL = defaultTTLSeconds * 1000; // Convert to milliseconds
    this.startCleanupTimer();
  }

  /**
   * Generate cache key from business name and postcode
   */
  generateKey(businessName: string, postcode: string): string {
    // Normalize the key by removing special characters and converting to lowercase
    const normalizedName = businessName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedPostcode = postcode.toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${normalizedName}_${normalizedPostcode}`;
  }

  /**
   * Set an item in the cache with optional TTL
   */
  set<T>(key: string, data: T, ttlSeconds?: number): void {
    const ttl = (ttlSeconds ?? (this.defaultTTL / 1000)) * 1000;
    const entry: CacheEntry<T> = {
      data,
      timestamp: new Date(),
      ttl
    };

    this.cache.set(key, entry);
    logger.debug(`Cache SET: ${key} (TTL: ${ttl / 1000}s)`);
  }

  /**
   * Get an item from the cache
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      logger.debug(`Cache MISS: ${key}`);
      return null;
    }

    // Check if entry has expired
    const now = Date.now();
    const expiryTime = entry.timestamp.getTime() + entry.ttl;
    
    if (now > expiryTime) {
      logger.debug(`Cache EXPIRED: ${key} (expired ${Math.round((now - expiryTime) / 1000)}s ago)`);
      this.cache.delete(key);
      return null;
    }

    const timeLeft = Math.round((expiryTime - now) / 1000);
    logger.debug(`Cache HIT: ${key} (${timeLeft}s remaining)`);
    return entry.data as T;
  }

  /**
   * Check if a key exists and is not expired
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }

  /**
   * Delete a specific key from cache
   */
  delete(key: string): boolean {
    const deleted = this.cache.delete(key);
    if (deleted) {
      logger.debug(`Cache DELETE: ${key}`);
    }
    return deleted;
  }

  /**
   * Clear all items from cache
   */
  clear(): void {
    const count = this.cache.size;
    this.cache.clear();
    logger.debug(`Cache CLEAR: ${count} items removed`);
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    totalItems: number;
    validItems: number;
    expiredItems: number;
    memoryUsage: string;
  } {
    const now = Date.now();
    let validItems = 0;
    let expiredItems = 0;

    for (const [key, entry] of this.cache.entries()) {
      const expiryTime = entry.timestamp.getTime() + entry.ttl;
      if (now <= expiryTime) {
        validItems++;
      } else {
        expiredItems++;
      }
    }

    // Rough memory usage estimation
    const memoryUsageBytes = JSON.stringify([...this.cache.entries()]).length * 2; // UTF-16
    const memoryUsage = this.formatBytes(memoryUsageBytes);

    return {
      totalItems: this.cache.size,
      validItems,
      expiredItems,
      memoryUsage
    };
  }

  /**
   * Get all valid cache keys
   */
  getValidKeys(): string[] {
    const now = Date.now();
    const validKeys: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      const expiryTime = entry.timestamp.getTime() + entry.ttl;
      if (now <= expiryTime) {
        validKeys.push(key);
      }
    }

    return validKeys;
  }

  /**
   * Clean up expired entries
   */
  cleanup(): number {
    const now = Date.now();
    let removedCount = 0;

    for (const [key, entry] of this.cache.entries()) {
      const expiryTime = entry.timestamp.getTime() + entry.ttl;
      if (now > expiryTime) {
        this.cache.delete(key);
        removedCount++;
      }
    }

    if (removedCount > 0) {
      logger.debug(`Cache CLEANUP: ${removedCount} expired items removed`);
    }

    return removedCount;
  }

  /**
   * Start automatic cleanup timer
   */
  private startCleanupTimer(): void {
    // Run cleanup every 15 minutes
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 15 * 60 * 1000);
  }

  /**
   * Stop automatic cleanup timer
   */
  stopCleanupTimer(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Format bytes to human readable format
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Cache business scraping results with business name and postcode
   */
  cacheBusinessResult<T>(businessName: string, postcode: string, data: T, ttlSeconds?: number): void {
    const key = this.generateKey(businessName, postcode);
    this.set(key, data, ttlSeconds);
  }

  /**
   * Get cached business scraping results by business name and postcode
   */
  getCachedBusinessResult<T>(businessName: string, postcode: string): T | null {
    const key = this.generateKey(businessName, postcode);
    return this.get<T>(key);
  }

  /**
   * Check if business results are cached and still valid
   */
  hasValidBusinessCache(businessName: string, postcode: string): boolean {
    const key = this.generateKey(businessName, postcode);
    return this.has(key);
  }

  /**
   * Delete cached business results
   */
  deleteBusinessCache(businessName: string, postcode: string): boolean {
    const key = this.generateKey(businessName, postcode);
    return this.delete(key);
  }
}

export const CACHE_TTL_SECONDS = parseInt(process.env.CACHE_TTL_SECONDS || '3600');

// Global cache instance
export const scrapingCache = new InMemoryCache(CACHE_TTL_SECONDS);

// Export cache management functions
export const cacheManager = {
  /**
   * Get cache statistics for monitoring
   */
  getStats: () => scrapingCache.getStats(),

  /**
   * Manually trigger cache cleanup
   */
  cleanup: () => scrapingCache.cleanup(),

  /**
   * Clear all cache entries
   */
  clear: () => scrapingCache.clear(),

  /**
   * Get all valid cache keys
   */
  getValidKeys: () => scrapingCache.getValidKeys(),

  /**
   * Set cache TTL for new entries
   */
  setDefaultTTL: (seconds: number) => {
    // For now, we'll need to create a new cache instance to change TTL
    // In production, you might want to make defaultTTL mutable
    logger.info(`Default TTL change requested: ${seconds}s (requires restart to take effect)`);
  },

  /**
   * Check cache health
   */
  healthCheck: () => {
    const stats = scrapingCache.getStats();
    return {
      isHealthy: true,
      totalItems: stats.totalItems,
      validItems: stats.validItems,
      expiredItems: stats.expiredItems,
      memoryUsage: stats.memoryUsage,
      hitRatio: stats.totalItems > 0 ? stats.validItems / stats.totalItems : 0
    };
  }
};