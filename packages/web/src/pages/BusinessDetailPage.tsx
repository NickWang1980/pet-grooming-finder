import React from 'react'
import { useParams } from 'react-router-dom'

const BusinessDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Business Info */}
        <div className="lg:col-span-2">
          <div className="card p-6 mb-6">
            <div className="flex items-start justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  Paws & Claws Grooming
                </h1>
                <p className="text-gray-600 mb-4">
                  123 Main Street, London SW1A 1AA
                </p>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center">
                    <span className="text-yellow-400 text-lg">★★★★★</span>
                    <span className="text-lg font-semibold ml-2">4.8</span>
                    <span className="text-gray-600 ml-1">(125 reviews)</span>
                  </div>
                  <span className="text-gray-400">•</span>
                  <span className="text-green-600 font-medium">Open Now</span>
                </div>
              </div>
              <div className="text-right">
                <button className="btn-facebook mb-2">
                  Call Now
                </button>
                <button className="btn-secondary block">
                  Get Directions
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-gray-200 mb-6">
              <nav className="flex space-x-8">
                <button className="border-b-2 border-facebook-500 text-facebook-600 py-2 font-medium">
                  Overview
                </button>
                <button className="text-gray-500 hover:text-gray-700 py-2">
                  Reviews
                </button>
                <button className="text-gray-500 hover:text-gray-700 py-2">
                  Facebook
                </button>
                <button className="text-gray-500 hover:text-gray-700 py-2">
                  Instagram
                </button>
                <button className="text-gray-500 hover:text-gray-700 py-2">
                  Media
                </button>
              </nav>
            </div>

            {/* Overview Content */}
            <div className="space-y-6">
              <div>
                <h3 className="font-semibold text-gray-900 mb-3">About</h3>
                <p className="text-gray-600">
                  Professional pet grooming services with over 10 years of experience. 
                  We specialize in all breeds and offer a full range of grooming services 
                  including bathing, cutting, nail trimming, and teeth cleaning.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900 mb-3">Services</h3>
                <div className="grid grid-cols-2 gap-3">
                  {['Full Grooming', 'Bath & Blow Dry', 'Nail Trimming', 'Teeth Cleaning', 'Flea Treatment', 'Puppy Grooming'].map((service) => (
                    <div key={service} className="flex items-center">
                      <span className="text-green-500 mr-2">✓</span>
                      <span className="text-gray-700">{service}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900 mb-3">Hours</h3>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Monday - Friday</span>
                    <span>9:00 AM - 6:00 PM</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Saturday</span>
                    <span>9:00 AM - 4:00 PM</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sunday</span>
                    <span className="text-red-600">Closed</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Contact Info */}
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Contact</h3>
            <div className="space-y-3">
              <div className="flex items-center">
                <span className="text-gray-400 mr-3">📞</span>
                <span>(020) 1234-5678</span>
              </div>
              <div className="flex items-center">
                <span className="text-gray-400 mr-3">🌐</span>
                <a href="#" className="text-facebook-500 hover:underline">
                  www.pawsandclaws.co.uk
                </a>
              </div>
              <div className="flex items-center">
                <span className="text-gray-400 mr-3">📧</span>
                <span>info@pawsandclaws.co.uk</span>
              </div>
            </div>
          </div>

          {/* Map */}
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Location</h3>
            <div className="w-full h-48 bg-gray-200 rounded-facebook flex items-center justify-center">
              <span className="text-gray-500">Map will load here</span>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Social Media</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-facebook-500">12</div>
                <div className="text-sm text-gray-600">Facebook Posts</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-pink-500">8</div>
                <div className="text-sm text-gray-600">Instagram Posts</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-500">25</div>
                <div className="text-sm text-gray-600">Google Reviews</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-500">5</div>
                <div className="text-sm text-gray-600">Media Mentions</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default BusinessDetailPage