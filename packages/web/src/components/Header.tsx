import React from 'react'
import { Link } from 'react-router-dom'
import { HeartIcon } from '@heroicons/react/24/solid'

const Header: React.FC = () => {
  return (
    <header className="bg-facebook-500 shadow-facebook">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          <Link 
            to="/" 
            className="flex items-center space-x-3 text-white hover:text-gray-100 transition-colors"
          >
            <HeartIcon className="h-8 w-8" />
            <div>
              <h1 className="text-xl font-bold">Pet Grooming Finder</h1>
              <p className="text-sm text-facebook-100">Find the perfect groomer for your pet</p>
            </div>
          </Link>
          
          <nav className="hidden md:flex items-center space-x-6">
            <Link 
              to="/" 
              className="text-white hover:text-gray-100 transition-colors font-medium"
            >
              Search
            </Link>
            <a 
              href="#about" 
              className="text-white hover:text-gray-100 transition-colors font-medium"
            >
              How It Works
            </a>
            <a 
              href="#contact" 
              className="text-white hover:text-gray-100 transition-colors font-medium"
            >
              Contact
            </a>
          </nav>
        </div>
      </div>
    </header>
  )
}

export default Header