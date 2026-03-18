import React from 'react'
import { useLocation } from 'react-router-dom'

const ResultsPage: React.FC = () => {
  const location = useLocation()
  const { postcode } = location.state || {}

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Pet Groomers Near {postcode}
        </h1>
        <p className="text-gray-600">
          Found 12 pet grooming businesses in your area
        </p>
      </div>

      {/* View Toggle */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex bg-gray-100 rounded-facebook p-1">
          <button className="btn-facebook text-sm py-2 px-4">
            List View
          </button>
          <button className="btn-secondary text-sm py-2 px-4">
            Map View
          </button>
        </div>
        
        <div className="flex items-center space-x-4">
          <span className="text-sm text-gray-600">Sort by:</span>
          <select className="input-facebook text-sm py-2">
            <option>Distance</option>
            <option>Rating</option>
            <option>Reviews</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Placeholder cards */}
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-gray-900 mb-1">
                  Paws & Claws Grooming {i + 1}
                </h3>
                <p className="text-sm text-gray-600">
                  123 Main Street, London SW1A 1AA
                </p>
              </div>
              <div className="text-right">
                <div className="flex items-center">
                  <span className="text-yellow-400 text-sm">★★★★★</span>
                  <span className="text-sm text-gray-600 ml-1">4.8</span>
                </div>
                <p className="text-xs text-gray-500">125 reviews</p>
              </div>
            </div>

            <div className="mb-4">
              <div className="w-full h-32 bg-gray-200 rounded-facebook mb-3"></div>
              <p className="text-sm text-gray-600">
                Latest: "Great service! My dog looks amazing..."
              </p>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-xs text-gray-500">
                <span>📍 0.3 miles</span>
                <span>•</span>
                <span>📱 3 social posts</span>
              </div>
              <button className="btn-facebook text-sm py-2 px-4">
                View Details
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Load More */}
      <div className="text-center mt-12">
        <button className="btn-secondary">
          Load More Results
        </button>
      </div>
    </div>
  )
}

export default ResultsPage