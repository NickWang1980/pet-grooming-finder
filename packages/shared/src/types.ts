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

// Scraping types
export interface ScrapeResult {
  success: boolean;
  data?: any;
  error?: string;
  source: string;
  timestamp: Date;
  duration?: number;
}

export interface ScrapingProgress {
  stage: string;
  progress: number; // 0-100
  message: string;
  completed: string[];
  failed: string[];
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

// UI state types
export interface SearchState {
  isLoading: boolean;
  results: SearchResult | null;
  error: string | null;
  progress: ScrapingProgress | null;
}

export interface ViewState {
  viewMode: 'list' | 'map';
  selectedBusiness: BusinessDetail | null;
  showDetails: boolean;
}

// Map types
export interface MapMarker {
  business: Business;
  position: [number, number];
}