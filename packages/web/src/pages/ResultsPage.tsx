import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Business, SearchResult } from '@pet-grooming-finder/shared'

const ResultsPage: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { postcode, searchResult } = (location.state || {}) as {
    postcode?: string
    searchResult?: SearchResult
  }

  if (!searchResult || !postcode) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">No Search Results</h1>
        <p className="text-gray-600 mb-6">Please perform a search first.</p>
        <button onClick={() => navigate('/')} className="btn-facebook">
          Go to Search
        </button>
      </div>
    )
  }

  const businesses = searchResult.businesses || []

  const renderStars = (rating: number | undefined) => {
    if (!rating) return null
    const full = Math.floor(rating)
    const half = rating - full >= 0.5
    return (
      <span className="text-yellow-400 text-sm">
        {'★'.repeat(full)}{half ? '½' : ''}{'☆'.repeat(5 - full - (half ? 1 : 0))}
      </span>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Pet Groomers Near {postcode}
        </h1>
        <p className="text-gray-600">
          Found {searchResult.totalResults} pet grooming business{searchResult.totalResults !== 1 ? 'es' : ''} in your area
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

      {businesses.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500 text-lg">No pet grooming businesses found in this area.</p>
          <button onClick={() => navigate('/')} className="btn-facebook mt-4">
            Try Another Search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {businesses.map((business: Business) => (
            <div key={business.id} className="card p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900 mb-1 truncate">
                    {business.name}
                  </h3>
                  <p className="text-sm text-gray-600 truncate">
                    {business.address}
                  </p>
                </div>
                <div className="text-right ml-3 flex-shrink-0">
                  {business.rating != null && (
                    <>
                      <div className="flex items-center">
                        {renderStars(business.rating)}
                        <span className="text-sm text-gray-600 ml-1">{business.rating.toFixed(1)}</span>
                      </div>
                      {business.totalReviews != null && (
                        <p className="text-xs text-gray-500">{business.totalReviews} reviews</p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {business.photoUrl && (
                <div className="mb-4">
                  <img
                    src={business.photoUrl}
                    alt={business.name}
                    className="w-full h-32 object-cover rounded-facebook"
                  />
                </div>
              )}
              {!business.photoUrl && (
                <div className="w-full h-32 bg-gray-200 rounded-facebook mb-4 flex items-center justify-center">
                  <span className="text-gray-400 text-sm">No photo available</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-xs text-gray-500">
                  {business.phone && <span>{business.phone}</span>}
                  {business.isOpen != null && (
                    <span className={business.isOpen ? 'text-green-600' : 'text-red-600'}>
                      {business.isOpen ? 'Open' : 'Closed'}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => navigate(`/business/${business.placeId || business.id}`)}
                  className="btn-facebook text-sm py-2 px-4"
                >
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default ResultsPage
