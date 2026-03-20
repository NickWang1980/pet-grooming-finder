import { GeocodeResult } from './google-places.js';

const POSTCODES_IO_BASE = 'https://api.postcodes.io';

// In-memory cache for postcode lookups (postcodes don't change)
const geocodeCache = new Map<string, { lat: number; lng: number }>();

// UK postcode regex
const UK_POSTCODE_REGEX = /\b([A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2})\b/i;

export class PostcodesIoService {
  /**
   * Geocode a single UK postcode via postcodes.io (free, no API key needed)
   */
  async geocodePostcode(postcode: string): Promise<GeocodeResult> {
    const normalized = postcode.toUpperCase().replace(/\s+/g, '');

    // Check cache first
    const cached = geocodeCache.get(normalized);
    if (cached) {
      return { ...cached, formatted_address: `${postcode}, UK` };
    }

    try {
      const res = await fetch(`${POSTCODES_IO_BASE}/postcodes/${encodeURIComponent(normalized)}`);
      if (!res.ok) {
        throw new Error(`postcodes.io returned ${res.status}`);
      }
      const json = await res.json() as { status: number; result: { latitude: number; longitude: number } };

      if (json.status === 200 && json.result) {
        const coords = { lat: json.result.latitude, lng: json.result.longitude };
        geocodeCache.set(normalized, coords);
        return { ...coords, formatted_address: `${postcode}, UK` };
      }
      throw new Error('Postcode not found');
    } catch (error) {
      // Try outcode (first half only) as fallback
      const outcode = normalized.slice(0, -3).trim();
      if (outcode) {
        return this.geocodeOutcode(outcode, postcode);
      }
      throw error;
    }
  }

  /**
   * Geocode an outcode (e.g. "SW1A") for partial postcode lookups
   */
  private async geocodeOutcode(outcode: string, originalPostcode: string): Promise<GeocodeResult> {
    const cached = geocodeCache.get(`OUT:${outcode}`);
    if (cached) {
      return { ...cached, formatted_address: `${originalPostcode}, UK` };
    }

    const res = await fetch(`${POSTCODES_IO_BASE}/outcodes/${encodeURIComponent(outcode)}`);
    if (!res.ok) {
      throw new Error(`postcodes.io outcode lookup failed: ${res.status}`);
    }
    const json = await res.json() as { status: number; result: { latitude: number; longitude: number } };

    if (json.status === 200 && json.result) {
      const coords = { lat: json.result.latitude, lng: json.result.longitude };
      geocodeCache.set(`OUT:${outcode}`, coords);
      return { ...coords, formatted_address: `${originalPostcode}, UK` };
    }
    throw new Error(`Outcode ${outcode} not found`);
  }

  /**
   * Bulk geocode postcodes (max 100 per request)
   */
  async bulkGeocodePostcodes(postcodes: string[]): Promise<Map<string, { lat: number; lng: number }>> {
    const results = new Map<string, { lat: number; lng: number }>();
    const toFetch: string[] = [];

    // Resolve from cache first
    for (const pc of postcodes) {
      const normalized = pc.toUpperCase().replace(/\s+/g, '');
      const cached = geocodeCache.get(normalized);
      if (cached) {
        results.set(pc, cached);
      } else {
        toFetch.push(normalized);
      }
    }

    if (toFetch.length === 0) return results;

    // postcodes.io supports max 100 per bulk request
    for (let i = 0; i < toFetch.length; i += 100) {
      const batch = toFetch.slice(i, i + 100);
      try {
        const res = await fetch(`${POSTCODES_IO_BASE}/postcodes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postcodes: batch }),
        });

        if (!res.ok) continue;

        const json = await res.json() as {
          status: number;
          result: Array<{
            query: string;
            result: { latitude: number; longitude: number } | null;
          }>;
        };

        if (json.status === 200 && json.result) {
          for (const item of json.result) {
            if (item.result) {
              const coords = { lat: item.result.latitude, lng: item.result.longitude };
              geocodeCache.set(item.query, coords);
              // Find original postcode that matches this normalized form
              const original = postcodes.find(
                pc => pc.toUpperCase().replace(/\s+/g, '') === item.query
              );
              if (original) {
                results.set(original, coords);
              }
            }
          }
        }
      } catch (error) {
        console.warn(`Bulk geocode batch failed:`, error);
      }
    }

    return results;
  }

  /**
   * Extract UK postcode from an address string
   */
  static extractPostcode(address: string): string | null {
    const match = address.match(UK_POSTCODE_REGEX);
    return match ? match[1] : null;
  }
}

export const postcodesIoService = new PostcodesIoService();
