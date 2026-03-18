import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RateLimitedScraper, RateLimiter, RetryHandler } from './rate-limiter.js';

describe('Rate Limiter', () => {
  let rateLimiter: RateLimiter;

  beforeEach(() => {
    rateLimiter = new RateLimiter(2); // Max 2 concurrent
  });

  afterEach(() => {
    rateLimiter.clear();
  });

  it('should allow concurrent requests up to limit', async () => {
    const results: number[] = [];
    
    const promises = [
      rateLimiter.acquire(),
      rateLimiter.acquire()
    ];

    const slots = await Promise.all(promises);
    results.push(...slots);

    expect(results).toHaveLength(2);
    expect(rateLimiter.getStatus().inUse).toBe(2);
    expect(rateLimiter.getStatus().available).toBe(0);

    // Release slots
    rateLimiter.release();
    rateLimiter.release();

    expect(rateLimiter.getStatus().inUse).toBe(0);
    expect(rateLimiter.getStatus().available).toBe(2);
  });

  it('should queue requests beyond concurrency limit', async () => {
    // Acquire all slots
    const slot1 = await rateLimiter.acquire();
    const slot2 = await rateLimiter.acquire();
    
    expect(rateLimiter.getStatus().inUse).toBe(2);
    expect(rateLimiter.getStatus().available).toBe(0);

    // This should be queued
    const queuedPromise = rateLimiter.acquire();
    
    // Give it a moment to queue
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(rateLimiter.getStatus().queued).toBe(1);

    // Release a slot - should process queue
    rateLimiter.release();
    
    const queuedSlot = await queuedPromise;
    expect(queuedSlot).toBeDefined();
    expect(rateLimiter.getStatus().queued).toBe(0);
    
    // Clean up
    rateLimiter.release(); // Release slot2
    rateLimiter.release(); // Release queued slot
  });

  it('should timeout queued requests', async () => {
    // Acquire all slots
    await rateLimiter.acquire();
    await rateLimiter.acquire();

    // This should timeout
    await expect(rateLimiter.acquire(100)).rejects.toThrow('Rate limiter timeout');
  });

  it('should clear queue properly', async () => {
    // Acquire all slots
    await rateLimiter.acquire();
    await rateLimiter.acquire();

    // Queue some requests
    const queuedPromises = [
      rateLimiter.acquire(),
      rateLimiter.acquire(),
      rateLimiter.acquire()
    ];

    await new Promise(resolve => setTimeout(resolve, 10));
    expect(rateLimiter.getStatus().queued).toBe(3);

    // Clear should reject all queued
    rateLimiter.clear();
    
    for (const promise of queuedPromises) {
      await expect(promise).rejects.toThrow('Rate limiter cleared');
    }

    expect(rateLimiter.getStatus().queued).toBe(0);
    expect(rateLimiter.getStatus().available).toBe(2); // Reset to max
  });
});

describe('RetryHandler', () => {
  it('should succeed on first attempt', async () => {
    const mockFn = vi.fn().mockResolvedValue('success');
    
    const result = await RetryHandler.withRetry(mockFn, {
      maxAttempts: 3,
      baseDelayMs: 100,
      timeoutMs: 1000
    });

    expect(result).toBe('success');
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  it('should retry on failure and eventually succeed', async () => {
    let attempts = 0;
    const mockFn = vi.fn().mockImplementation(() => {
      attempts++;
      if (attempts < 3) {
        throw new Error(`Attempt ${attempts} failed`);
      }
      return Promise.resolve('success');
    });

    const onRetry = vi.fn();
    
    const result = await RetryHandler.withRetry(mockFn, {
      maxAttempts: 3,
      baseDelayMs: 10, // Short delay for test
      timeoutMs: 1000,
      onRetry
    });

    expect(result).toBe('success');
    expect(mockFn).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2); // Called for first 2 failures
  });

  it('should fail after max attempts', async () => {
    const mockFn = vi.fn().mockRejectedValue(new Error('Always fails'));

    await expect(RetryHandler.withRetry(mockFn, {
      maxAttempts: 2,
      baseDelayMs: 10,
      timeoutMs: 1000
    })).rejects.toThrow('Always fails');

    expect(mockFn).toHaveBeenCalledTimes(2);
  });

  it('should timeout individual attempts', async () => {
    const mockFn = vi.fn().mockImplementation(() => 
      new Promise(resolve => setTimeout(() => resolve('too slow'), 2000))
    );

    await expect(RetryHandler.withRetry(mockFn, {
      maxAttempts: 1,
      baseDelayMs: 10,
      timeoutMs: 100 // Short timeout
    })).rejects.toThrow('Operation timeout');
  });

  it('should use exponential backoff', async () => {
    const delays: number[] = [];
    const originalSetTimeout = global.setTimeout;
    
    global.setTimeout = vi.fn().mockImplementation((fn, delay) => {
      delays.push(delay);
      return originalSetTimeout(fn, 0); // Execute immediately for test
    }) as any;

    const mockFn = vi.fn().mockRejectedValue(new Error('Always fails'));

    await expect(RetryHandler.withRetry(mockFn, {
      maxAttempts: 3,
      baseDelayMs: 100,
      timeoutMs: 1000
    })).rejects.toThrow('Always fails');

    // Check exponential backoff pattern
    expect(delays).toHaveLength(2); // 2 retries = 2 delays
    expect(delays[0]).toBeGreaterThanOrEqual(100); // ~100ms * 2^0 = 100ms
    expect(delays[1]).toBeGreaterThanOrEqual(200); // ~100ms * 2^1 = 200ms
    expect(delays[0]).toBeLessThan(delays[1]); // Should increase

    global.setTimeout = originalSetTimeout;
  });
});

describe('RateLimitedScraper', () => {
  let scraper: RateLimitedScraper;

  beforeEach(() => {
    scraper = new RateLimitedScraper({
      maxConcurrent: 2,
      timeoutMs: 1000,
      retryAttempts: 2,
      baseDelayMs: 10
    });
  });

  afterEach(() => {
    scraper.clear();
  });

  it('should execute function with rate limiting', async () => {
    const mockFn = vi.fn().mockResolvedValue('result');
    
    const result = await scraper.execute(mockFn, 'test operation');
    
    expect(result).toBe('result');
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  it('should respect concurrency limit', async () => {
    let concurrentCount = 0;
    let maxConcurrent = 0;
    
    const mockFn = vi.fn().mockImplementation(async () => {
      concurrentCount++;
      maxConcurrent = Math.max(maxConcurrent, concurrentCount);
      await new Promise(resolve => setTimeout(resolve, 50));
      concurrentCount--;
      return 'result';
    });

    // Start 4 operations with limit of 2
    const promises = [
      scraper.execute(mockFn, 'op1'),
      scraper.execute(mockFn, 'op2'),
      scraper.execute(mockFn, 'op3'),
      scraper.execute(mockFn, 'op4')
    ];

    await Promise.all(promises);

    expect(maxConcurrent).toBeLessThanOrEqual(2);
    expect(mockFn).toHaveBeenCalledTimes(4);
  });

  it('should execute all operations', async () => {
    const operations = [
      { fn: () => Promise.resolve('result1'), name: 'op1' },
      { fn: () => Promise.resolve('result2'), name: 'op2' },
      { fn: () => Promise.reject(new Error('error3')), name: 'op3' }
    ];

    const results = await scraper.executeAll(operations);

    expect(results).toHaveLength(3);
    expect(results[0]).toMatchObject({ name: 'op1', result: 'result1' });
    expect(results[1]).toMatchObject({ name: 'op2', result: 'result2' });
    expect(results[2]).toMatchObject({ name: 'op3', error: expect.any(Error) });
  });

  it('should retry failed operations', async () => {
    let attempts = 0;
    const mockFn = vi.fn().mockImplementation(() => {
      attempts++;
      if (attempts === 1) {
        throw new Error('First attempt fails');
      }
      return Promise.resolve('success on retry');
    });

    const result = await scraper.execute(mockFn, 'retry test');

    expect(result).toBe('success on retry');
    expect(attempts).toBe(2);
  });

  it('should fail after max retries', async () => {
    const mockFn = vi.fn().mockRejectedValue(new Error('Always fails'));

    await expect(scraper.execute(mockFn, 'failing test')).rejects.toThrow('Always fails');
    expect(mockFn).toHaveBeenCalledTimes(2); // maxAttempts = 2
  });

  it('should update configuration', () => {
    const originalConfig = scraper.getConfig();
    expect(originalConfig.maxConcurrent).toBe(2);

    scraper.updateConfig({ maxConcurrent: 5 });
    
    const newConfig = scraper.getConfig();
    expect(newConfig.maxConcurrent).toBe(5);
  });

  it('should provide status information', () => {
    const status = scraper.getStatus();
    
    expect(status).toHaveProperty('available');
    expect(status).toHaveProperty('inUse');
    expect(status).toHaveProperty('queued');
    expect(status).toHaveProperty('maxConcurrent');
    expect(status.maxConcurrent).toBe(2);
  });
});