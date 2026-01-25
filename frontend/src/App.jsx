import { useState, useEffect } from 'react'
import SystemHealth from './components/SystemHealth'
import TokenUsage from './components/TokenUsage'
import XApiUsage from './components/XApiUsage'
import TaskBoard from './components/TaskBoard'
import ActivityFeed from './components/ActivityFeed'
import { API_URL } from './config'

function App() {
  const [health, setHealth] = useState(null)
  const [lastUpdate, setLastUpdate] = useState(null)

  useEffect(() => {
    fetchHealth()
    const interval = setInterval(fetchHealth, 30000) // Refresh every 30s
    return () => clearInterval(interval)
  }, [])

  const fetchHealth = async () => {
    try {
      const res = await fetch(`${API_URL}/api/health`)
      const data = await res.json()
      setHealth(data)
      setLastUpdate(new Date())
    } catch (err) {
      console.error('Failed to fetch health:', err)
    }
  }

  return (
    <div className="min-h-screen p-6">
      {/* Header */}
      <header className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-orange-400 to-red-500 rounded-full flex items-center justify-center">
              <span className="text-2xl">🔥</span>
            </div>
            <div>
              <h1 className="text-3xl font-bold">GAIA Monitor</h1>
              <p className="text-gray-400">General Artificial Intelligence Agent</p>
            </div>
          </div>
          <div className="text-right">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm ${
              health?.status === 'healthy' ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                health?.status === 'healthy' ? 'bg-green-400' : 'bg-red-400'
              }`}></span>
              {health?.status || 'Unknown'}
            </div>
            {lastUpdate && (
              <p className="text-gray-500 text-xs mt-1">
                Updated {lastUpdate.toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - System & Tokens */}
        <div className="space-y-6">
          <SystemHealth />
          <TokenUsage />
          <XApiUsage />
        </div>

        {/* Middle Column - Task Board */}
        <div className="lg:col-span-1">
          <TaskBoard />
        </div>

        {/* Right Column - Activity Feed */}
        <div>
          <ActivityFeed />
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 text-center text-gray-500 text-sm">
        <p>GAIA Monitor v0.1.0 • Built by Sam & GAIA</p>
      </footer>
    </div>
  )
}

export default App
