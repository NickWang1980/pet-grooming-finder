import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { InMemoryCache } from './cache.js';

describe('InMemoryCache', () => {
  let cache: InMemoryCache;

  beforeEach(() => {
    cache = new InMemoryCache(60);
  });

  afterEach(() => {
    cache.stopCleanupTimer();
  });

  it('should set and get values', () => {
    cache.set('test-key', { message: 'Hello World' });
    const result = cache.get<{ message: string }>('test-key');
    expect(result).toEqual({ message: 'Hello World' });
  });

  it('should generate normalized cache keys', () => {
    const key = cache.generateKey('Fluffy Paws Grooming & Spa', 'SW1A 1AA');
    expect(key).toBe('fluffypawsgroomingspa_sw1a1aa');
  });

  it('should cache and retrieve business results', () => {
    const data = { name: 'Test Groomer', reviews: [{ id: '1', text: 'Great!' }] };
    cache.cacheBusinessResult('Test Biz', 'E1 6AN', data);
    const result = cache.getCachedBusinessResult<typeof data>('Test Biz', 'E1 6AN');
    expect(result).toEqual(data);
  });

  it('should expire entries after TTL', async () => {
    cache.set('expiry-test', { data: 'temporary' }, 0.1);
    expect(cache.get('expiry-test')).toEqual({ data: 'temporary' });

    await new Promise(resolve => setTimeout(resolve, 150));
    expect(cache.get('expiry-test')).toBeNull();
  });

  it('should track statistics correctly', async () => {
    cache.clear();
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('expired', 3, 0.01);

    await new Promise(resolve => setTimeout(resolve, 50));
    const stats = cache.getStats();
    expect(stats.validItems).toBe(2);
    expect(stats.expiredItems).toBeGreaterThanOrEqual(1);
  });

  it('should cleanup expired entries', async () => {
    cache.set('keep', 'yes');
    cache.set('expire', 'no', 0.01);

    await new Promise(resolve => setTimeout(resolve, 50));
    const removed = cache.cleanup();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(cache.getStats().expiredItems).toBe(0);
  });

  it('should report has() correctly', () => {
    cache.set('exists', true);
    expect(cache.has('exists')).toBe(true);
    expect(cache.has('nope')).toBe(false);
  });

  it('should delete entries', () => {
    cache.set('del', 'value');
    expect(cache.has('del')).toBe(true);
    expect(cache.delete('del')).toBe(true);
    expect(cache.has('del')).toBe(false);
  });
});
