// Core business types
export interface Business {
  id: string;
  placeId?: string;
  name: string;
  address: string;
  phone?: string;
  website?: string;
  rating?: number;
  totalReviews?: number;
  priceLevel?: number;
  location: {
    lat: number;
    lng: number;
  };
  photoUrl?: string;
  isOpen?: boolean;
  hours?: string[];
}

// Google Maps review
export interface GoogleReview {
  id: string;
  author: string;
  rating: number;
  text: string;
  timestamp: Date;
  profilePhoto?: string;
}

// Facebook post
export interface FacebookPost {
  id: string;
  text: string;
  imageUrl?: string;
  videoUrl?: string;
  timestamp: Date;
  likes: number;
  comments: number;
  shares: number;
  postUrl?: string;
}

// Instagram post
export interface InstagramPost {
  id: string;
  imageUrl: string;
  caption: string;
  timestamp: Date;
  likes: number;
  comments: number;
  postUrl?: string;
}

// Online media mention
export interface MediaMention {
  id: string;
  source: string;
  title: string;
  snippet: string;
  url: string;
  timestamp: Date;
  domain: string;
  favicon?: string;
}

// Search request/response types
export interface SearchRequest {
  query?: string;
  postcode: string;
  radius?: number; // in kilometers
}

export interface SearchResult {
  businesses: Business[];
  totalResults: number;
  searchRadius: number;
  searchCenter: {
    lat: number;
    lng: number;
  };
  timestamp: Date;
}

// Business detail with all scraped data
export interface BusinessDetail extends Business {
  googleReviews: GoogleReview[];
  facebookPosts: FacebookPost[];
  instagramPosts: InstagramPost[];
  mediaMentions: MediaMention[];
  lastScraped: {
    google?: Date;
    facebook?: Date;
    instagram?: Date;
    media?: Date;
  };
}

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: Date;
}

export interface ApiError {
  message: string;
  code?: string;
  details?: any;
}

// Enhanced error types for better scraper error handling
export enum ScrapingErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  CAPTCHA_DETECTED = 'CAPTCHA_DETECTED',
  ACCESS_BLOCKED = 'ACCESS_BLOCKED',
  LOGIN_REQUIRED = 'LOGIN_REQUIRED',
  CONTENT_NOT_FOUND = 'CONTENT_NOT_FOUND',
  PAGE_STRUCTURE_CHANGED = 'PAGE_STRUCTURE_CHANGED',
  RATE_LIMITED = 'RATE_LIMITED',
  INVALID_PARAMETERS = 'INVALID_PARAMETERS',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

export interface ScrapingError {
  type: ScrapingErrorType;
  message: string;
  details?: {
    url?: string;
    statusCode?: number;
    selector?: string;
    retryAfter?: number;
    suggestions?: string[];
  };
  recoverable: boolean; // Whether this error can be retried
  timestamp: Date;
}

// Enhanced scraping result with better error reporting
export interface ScrapeResult {
  success: boolean;
  data?: any;
  error?: ScrapingError;
  source: string;
  timestamp: Date;
  duration?: number;
  partialResults?: boolean; // Indicates if some data was scraped despite errors
  warnings?: string[]; // Non-fatal issues encountered during scraping
}

// Cache types
export interface CacheEntry<T> {
  data: T;
  timestamp: Date;
  ttl: number;
}

// Configuration types
export interface ScraperConfig {
  timeout: number;
  maxConcurrency: number;
  retryAttempts: number;
  userAgent?: string;
  headless: boolean;
}

// Utility type for partial scraping results
export interface PartialScrapeResult<T> {
  data: T[];
  errors: ScrapingError[];
  warnings: string[];
  totalAttempted: number;
  successfullyScraped: number;
}