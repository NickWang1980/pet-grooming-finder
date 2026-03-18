#!/bin/bash

# Pet Grooming Finder - Initialization Script
echo "🚀 Initializing Pet Grooming Finder project..."

# Check Node.js and npm versions
echo "📋 Checking prerequisites..."
node_version=$(node --version 2>/dev/null || echo "not installed")
npm_version=$(npm --version 2>/dev/null || echo "not installed")

if [[ $node_version == "not installed" ]]; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ and try again."
    exit 1
fi

if [[ $npm_version == "not installed" ]]; then
    echo "❌ npm is not installed. Please install npm 9+ and try again."
    exit 1
fi

echo "✅ Node.js: $node_version"
echo "✅ npm: $npm_version"

# Copy environment file
echo "📝 Setting up environment variables..."
if [[ ! -f .env ]]; then
    cp .env.example .env
    echo "✅ Created .env file from template"
    echo "⚠️  Please edit .env file and add your Google Maps API key"
else
    echo "✅ .env file already exists"
fi

# Install root dependencies
echo "📦 Installing root dependencies..."
npm install

# Install workspace dependencies
echo "📦 Installing workspace dependencies..."
npm run postinstall

# Build shared types
echo "🔧 Building shared types..."
npm run build --workspace=packages/shared

# Create data directory for SQLite (if needed)
echo "📁 Creating data directory..."
mkdir -p data

# Run health checks
echo "🔍 Running health checks..."

# Check if we can start the servers
echo "🌐 Testing development servers..."
timeout 10s npm run dev:api > /dev/null 2>&1 &
api_pid=$!
sleep 3

if kill -0 $api_pid 2>/dev/null; then
    echo "✅ API server can start successfully"
    kill $api_pid 2>/dev/null
else
    echo "⚠️  API server test failed - check dependencies"
fi

echo ""
echo "🎉 Initialization complete!"
echo ""
echo "Next steps:"
echo "1. Edit .env file and add your Google Maps API key"
echo "2. Run 'npm run dev' to start development servers"
echo "3. Frontend will be available at: http://localhost:5173"
echo "4. Backend will be available at: http://localhost:3001"
echo ""
echo "API Health Check: http://localhost:3001/api/health"
echo ""
echo "Happy coding! 🐕✂️"