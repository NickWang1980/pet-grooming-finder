import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { BusinessDetail, GoogleReview, FacebookPost, InstagramPost, MediaMention } from '@pet-grooming-finder/shared'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

type TabName = 'overview' | 'reviews' | 'facebook' | 'instagram' | 'media'

const BusinessDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [business, setBusiness] = useState<BusinessDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabName>('overview')

  useEffect(() => {
    if (!id) return

    const fetchBusinessDetail = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await axios.get(`${API_URL}/api/business/${id}`)
        if (response.data.success && response.data.data) {
          setBusiness(response.data.data)
        } else {
          setError(response.data.error || 'Failed to load business details')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load business details')
      } finally {
        setIsLoading(false)
      }
    }

    fetchBusinessDetail()
  }, [id])

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-20">
          <div className="loading-dots mx-auto mb-4">
            <div></div><div></div><div></div><div></div>
          </div>
          <p className="text-gray-600">Loading business details and scraping social media...</p>
          <p className="text-sm text-gray-400 mt-2">This may take a moment</p>
        </div>
      </div>
    )
  }

  if (error || !business) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">Error Loading Business</h1>
        <p className="text-gray-600 mb-6">{error || 'Business not found'}</p>
        <button onClick={() => navigate(-1)} className="btn-facebook">
          Go Back
        </button>
      </div>
    )
  }

  const renderStars = (rating: number) => {
    const full = Math.floor(rating)
    const half = rating - full >= 0.5
    return (
      <span className="text-yellow-400 text-lg">
        {'★'.repeat(full)}{half ? '½' : ''}{'☆'.repeat(5 - full - (half ? 1 : 0))}
      </span>
    )
  }

  const tabs: { name: TabName; label: string }[] = [
    { name: 'overview', label: 'Overview' },
    { name: 'reviews', label: `Reviews (${business.googleReviews?.length || 0})` },
    { name: 'facebook', label: `Facebook (${business.facebookPosts?.length || 0})` },
    { name: 'instagram', label: `Instagram (${business.instagramPosts?.length || 0})` },
    { name: 'media', label: `Media (${business.mediaMentions?.length || 0})` },
  ]

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Business Info */}
        <div className="lg:col-span-2">
          <div className="card p-6 mb-6">
            <div className="flex items-start justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  {business.name}
                </h1>
                <p className="text-gray-600 mb-4">
                  {business.address}
                </p>
                <div className="flex items-center space-x-4">
                  {business.rating != null && (
                    <div className="flex items-center">
                      {renderStars(business.rating)}
                      <span className="text-lg font-semibold ml-2">{business.rating.toFixed(1)}</span>
                      {business.totalReviews != null && (
                        <span className="text-gray-600 ml-1">({business.totalReviews} reviews)</span>
                      )}
                    </div>
                  )}
                  {business.isOpen != null && (
                    <>
                      <span className="text-gray-400">|</span>
                      <span className={business.isOpen ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
                        {business.isOpen ? 'Open Now' : 'Closed'}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="text-right space-y-2">
                {business.phone && (
                  <a href={`tel:${business.phone}`} className="btn-facebook block">
                    Call Now
                  </a>
                )}
                {business.website && (
                  <a href={business.website} target="_blank" rel="noopener noreferrer" className="btn-secondary block">
                    Visit Website
                  </a>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-gray-200 mb-6">
              <nav className="flex space-x-8 overflow-x-auto">
                {tabs.map((tab) => (
                  <button
                    key={tab.name}
                    onClick={() => setActiveTab(tab.name)}
                    className={
                      activeTab === tab.name
                        ? 'border-b-2 border-facebook-500 text-facebook-600 py-2 font-medium whitespace-nowrap'
                        : 'text-gray-500 hover:text-gray-700 py-2 whitespace-nowrap'
                    }
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>

            {/* Tab Content */}
            {activeTab === 'overview' && <OverviewTab business={business} />}
            {activeTab === 'reviews' && <ReviewsTab reviews={business.googleReviews || []} />}
            {activeTab === 'facebook' && <FacebookTab posts={business.facebookPosts || []} />}
            {activeTab === 'instagram' && <InstagramTab posts={business.instagramPosts || []} />}
            {activeTab === 'media' && <MediaTab mentions={business.mediaMentions || []} />}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Contact Info */}
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Contact</h3>
            <div className="space-y-3">
              {business.phone && (
                <div className="flex items-center">
                  <span className="text-gray-400 mr-3 w-5">P</span>
                  <span>{business.phone}</span>
                </div>
              )}
              {business.website && (
                <div className="flex items-center">
                  <span className="text-gray-400 mr-3 w-5">W</span>
                  <a href={business.website} target="_blank" rel="noopener noreferrer" className="text-facebook-500 hover:underline truncate">
                    {business.website.replace(/^https?:\/\//, '')}
                  </a>
                </div>
              )}
              {business.address && (
                <div className="flex items-center">
                  <span className="text-gray-400 mr-3 w-5">A</span>
                  <span className="text-sm">{business.address}</span>
                </div>
              )}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Social Media</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-facebook-500">{business.facebookPosts?.length || 0}</div>
                <div className="text-sm text-gray-600">Facebook Posts</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-pink-500">{business.instagramPosts?.length || 0}</div>
                <div className="text-sm text-gray-600">Instagram Posts</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-500">{business.googleReviews?.length || 0}</div>
                <div className="text-sm text-gray-600">Google Reviews</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-500">{business.mediaMentions?.length || 0}</div>
                <div className="text-sm text-gray-600">Media Mentions</div>
              </div>
            </div>
          </div>

          {/* Hours */}
          {business.hours && business.hours.length > 0 && (
            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Hours</h3>
              <div className="space-y-1 text-sm">
                {business.hours.map((hour, i) => (
                  <div key={i} className="text-gray-700">{hour}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function OverviewTab({ business }: { business: BusinessDetail }) {
  return (
    <div className="space-y-6">
      {business.photoUrl && (
        <img src={business.photoUrl} alt={business.name} className="w-full h-64 object-cover rounded-facebook" />
      )}
      <div>
        <h3 className="font-semibold text-gray-900 mb-3">About</h3>
        <p className="text-gray-600">
          {business.name} is a pet grooming business located at {business.address}.
          {business.rating != null && ` Rated ${business.rating.toFixed(1)} out of 5`}
          {business.totalReviews != null && ` based on ${business.totalReviews} reviews`}.
        </p>
      </div>

      {business.hours && business.hours.length > 0 && (
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">Hours</h3>
          <div className="space-y-1 text-sm">
            {business.hours.map((hour, i) => (
              <div key={i} className="text-gray-700">{hour}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ReviewsTab({ reviews }: { reviews: GoogleReview[] }) {
  if (reviews.length === 0) {
    return <p className="text-gray-500 py-8 text-center">No Google reviews found.</p>
  }

  return (
    <div className="space-y-4">
      {reviews.map((review) => (
        <div key={review.id} className="border border-gray-200 rounded-facebook p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-3">
              {review.profilePhoto && (
                <img src={review.profilePhoto} alt={review.author} className="w-8 h-8 rounded-full" />
              )}
              <span className="font-medium text-gray-900">{review.author}</span>
            </div>
            <div className="flex items-center">
              <span className="text-yellow-400 text-sm">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
            </div>
          </div>
          {review.text && <p className="text-gray-700 text-sm">{review.text}</p>}
          <p className="text-xs text-gray-400 mt-2">
            {new Date(review.timestamp).toLocaleDateString()}
          </p>
        </div>
      ))}
    </div>
  )
}

function FacebookTab({ posts }: { posts: FacebookPost[] }) {
  if (posts.length === 0) {
    return <p className="text-gray-500 py-8 text-center">No Facebook posts found.</p>
  }

  return (
    <div className="space-y-4">
      {posts.map((post) => (
        <div key={post.id} className="border border-gray-200 rounded-facebook p-4">
          {post.imageUrl && (
            <img src={post.imageUrl} alt="" className="w-full h-48 object-cover rounded-facebook mb-3" />
          )}
          {post.text && <p className="text-gray-700 text-sm mb-3">{post.text}</p>}
          <div className="flex items-center justify-between text-xs text-gray-500">
            <div className="flex space-x-4">
              {post.likes > 0 && <span>{post.likes} likes</span>}
              {post.comments > 0 && <span>{post.comments} comments</span>}
              {post.shares > 0 && <span>{post.shares} shares</span>}
            </div>
            <span>{new Date(post.timestamp).toLocaleDateString()}</span>
          </div>
          {post.postUrl && (
            <a href={post.postUrl} target="_blank" rel="noopener noreferrer" className="text-facebook-500 text-xs hover:underline mt-2 block">
              View on Facebook
            </a>
          )}
        </div>
      ))}
    </div>
  )
}

function InstagramTab({ posts }: { posts: InstagramPost[] }) {
  if (posts.length === 0) {
    return <p className="text-gray-500 py-8 text-center">No Instagram posts found.</p>
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {posts.map((post) => (
        <div key={post.id} className="border border-gray-200 rounded-facebook overflow-hidden">
          {post.imageUrl && (
            <img src={post.imageUrl} alt={post.caption || ''} className="w-full h-48 object-cover" />
          )}
          <div className="p-3">
            {post.caption && (
              <p className="text-gray-700 text-sm mb-2 line-clamp-3">{post.caption}</p>
            )}
            <div className="flex items-center justify-between text-xs text-gray-500">
              <div className="flex space-x-3">
                {post.likes > 0 && <span>{post.likes} likes</span>}
                {post.comments > 0 && <span>{post.comments} comments</span>}
              </div>
              <span>{new Date(post.timestamp).toLocaleDateString()}</span>
            </div>
            {post.postUrl && (
              <a href={post.postUrl} target="_blank" rel="noopener noreferrer" className="text-pink-500 text-xs hover:underline mt-2 block">
                View on Instagram
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function MediaTab({ mentions }: { mentions: MediaMention[] }) {
  if (mentions.length === 0) {
    return <p className="text-gray-500 py-8 text-center">No online media mentions found.</p>
  }

  return (
    <div className="space-y-4">
      {mentions.map((mention) => (
        <a
          key={mention.id}
          href={mention.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block border border-gray-200 rounded-facebook p-4 hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-start space-x-3">
            {mention.favicon && (
              <img src={mention.favicon} alt={mention.source} className="w-6 h-6 mt-0.5 flex-shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-2 mb-1">
                <span className="text-xs font-medium text-facebook-500">{mention.source}</span>
                <span className="text-xs text-gray-400">{mention.domain}</span>
              </div>
              <h4 className="font-medium text-gray-900 text-sm mb-1 truncate">{mention.title}</h4>
              <p className="text-gray-600 text-xs line-clamp-2">{mention.snippet}</p>
              <p className="text-xs text-gray-400 mt-1">
                {new Date(mention.timestamp).toLocaleDateString()}
              </p>
            </div>
          </div>
        </a>
      ))}
    </div>
  )
}

export default BusinessDetailPage
