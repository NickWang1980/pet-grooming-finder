# Pet Grooming Finder

A comprehensive web application to find pet grooming businesses with detailed social media insights and reviews.

## Features

- 🔍 **Smart Search**: Find pet grooming businesses by postcode/address
- 🗺️ **Interactive Maps**: View results on map with Leaflet integration
- 📱 **Social Media Insights**: Latest Facebook posts, Instagram content
- ⭐ **Reviews & Ratings**: Google Maps reviews and online mentions
- 📋 **List & Map Views**: Switch between card list and interactive map
- 🎨 **Modern UI**: Facebook-themed design with Tailwind CSS

## Tech Stack

### Frontend
- **React** with **Vite** for fast development
- **Tailwind CSS** with Facebook blue theme (#1877F2)
- **Leaflet** for interactive maps
- **TypeScript** for type safety

### Backend
- **Express.js** with **TypeScript**
- **Playwright** for web scraping
- **SQLite** for data persistence
- **Google Maps API** for business search

## Quick Start

### Prerequisites
- Node.js 18+ and npm 9+
- Google Maps API key

### Installation

1. Clone and install dependencies:
```bash
git clone <repository-url>
cd pet-grooming-finder
npm install
```

2. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your Google Maps API key
```

3. Start development servers:
```bash
npm run dev
```

This will start:
- Frontend (Vite): http://localhost:5173
- Backend (Express): http://localhost:3001

## Project Structure

```
pet-grooming-finder/
├── packages/
│   ├── web/          # React frontend
│   ├── api/          # Express backend
│   └── shared/       # Shared TypeScript types
├── .lra/             # LRA configuration
└── ...
```

## API Endpoints

- `POST /api/search` - Search for pet grooming businesses
- `GET /api/business/:id` - Get detailed business information
- `GET /api/business/:id/reviews` - Get Google Maps reviews
- `GET /api/health` - Health check

## Development

### Available Scripts
- `npm run dev` - Start both frontend and backend
- `npm run build` - Build both packages
- `npm run test` - Run all tests
- `npm run clean` - Clean all node_modules and build files

### Data Sources
- **Google Maps** - Business listings and reviews
- **Facebook** - Latest business posts and engagement
- **Instagram** - Recent photos and captions
- **Online Media** - Reviews from Yelp, TrustPilot, directories

## Environment Variables

See `.env.example` for all configuration options.

Key variables:
- `GOOGLE_MAPS_API_KEY` - Required for business search
- `PORT` - Backend server port (default: 3001)
- `VITE_API_URL` - Frontend API endpoint

## License

MIT License - see LICENSE file for details