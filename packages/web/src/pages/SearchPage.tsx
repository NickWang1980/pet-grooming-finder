import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MagnifyingGlassIcon, MapPinIcon } from '@heroicons/react/24/outline'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

const SearchPage: React.FC = () => {
  const [postcode, setPostcode] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!postcode.trim()) return

    setIsLoading(true)
    setError(null)

    try {
      const response = await axios.post(`${API_URL}/api/search`, { postcode: postcode.trim() })
      if (response.data.success && response.data.data) {
        navigate('/results', { state: { postcode, searchResult: response.data.data } })
      } else {
        setError(response.data.error || 'No results found')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="max-w-2xl w-full">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mb-6">
            Find Pet Groomers
            <br />
            <span className="text-facebook-500">Near You</span>
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-lg mx-auto">
            Discover local pet grooming businesses with real-time social media insights, 
            reviews, and availability in your area.
          </p>
        </div>

        {/* Search Form */}
        <div className="card p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label 
                htmlFor="postcode" 
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Enter your postcode or address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <MapPinIcon className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  id="postcode"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="e.g. SW1A 1AA or 123 Main Street"
                  className="input-facebook pl-10"
                  disabled={isLoading}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || !postcode.trim()}
              className="btn-facebook w-full flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <div className="loading-dots scale-50">
                    <div></div>
                    <div></div>
                    <div></div>
                    <div></div>
                  </div>
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <MagnifyingGlassIcon className="h-5 w-5" />
                  <span>Find Pet Groomers</span>
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-facebook text-red-700 text-sm">
              {error}
            </div>
          )}

          {/* Features */}
          <div className="mt-8 pt-8 border-t border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
              <div>
                <div className="w-12 h-12 bg-facebook-100 rounded-facebook flex items-center justify-center mx-auto mb-3">
                  <MapPinIcon className="h-6 w-6 text-facebook-500" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">Local Search</h3>
                <p className="text-sm text-gray-600">Find groomers in your area</p>
              </div>
              <div>
                <div className="w-12 h-12 bg-facebook-100 rounded-facebook flex items-center justify-center mx-auto mb-3">
                  <svg className="h-6 w-6 text-facebook-500" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z"/>
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">Social Insights</h3>
                <p className="text-sm text-gray-600">Latest posts & updates</p>
              </div>
              <div>
                <div className="w-12 h-12 bg-facebook-100 rounded-facebook flex items-center justify-center mx-auto mb-3">
                  <svg className="h-6 w-6 text-facebook-500" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 0C5.374 0 0 5.373 0 12s5.374 12 12 12 12-5.373 12-12S18.626 0 12 0zm5.568 8.16l-6.222 6.222a.749.749 0 01-1.061 0L7.432 11.53a.749.749 0 111.061-1.061l2.323 2.323L16.507 7.1a.749.749 0 111.061 1.061z"/>
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">Reviews</h3>
                <p className="text-sm text-gray-600">Real customer feedback</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SearchPage