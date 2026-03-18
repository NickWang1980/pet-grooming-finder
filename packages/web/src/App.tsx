import React from 'react'
import { Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import SearchPage from './pages/SearchPage'
import ResultsPage from './pages/ResultsPage'
import BusinessDetailPage from './pages/BusinessDetailPage'

function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/business/:id" element={<BusinessDetailPage />} />
        </Routes>
      </main>
    </div>
  )
}

export default App