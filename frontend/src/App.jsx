import { useState, useEffect } from 'react'
import { useAuth } from './contexts/AuthContext'
import Login from './components/Login'
import SystemHealth from './components/SystemHealth'
import TokenUsage from './components/TokenUsage'
import CronSchedules from './components/CronSchedules'
import MemoryBrowser from './components/MemoryBrowser'
import TaskBoard from './components/TaskBoard'
import ActivityFeed from './components/ActivityFeed'
import { API_URL } from './config'

function Dashboard() {
  const { user, logout } = useAuth()
  const [health, setHealth] = useState(null)
  const [lastUpdate, setLastUpdate] = useState(null)

  useEffect(() => {
    fetchHealth()
    const interval = setInterval(fetchHealth, 30000)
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
    <div className="min-h-screen bg-gray-900 text-white p-6">
      {/* Header */}
      <header className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
              <span className="text-2xl">🌍</span>
            </div>
            <div>
              <h1 className="text-3xl font-bold">GAIA Command Center</h1>
              <p className="text-gray-400">General Artificial Intelligence Agent</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm ${
              health?.status === 'healthy' ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                health?.status === 'healthy' ? 'bg-green-400 animate-pulse' : 'bg-red-400'
              }`}></span>
              {health?.status === 'healthy' ? 'Online' : 'Offline'}
            </div>
            <div className="text-sm text-gray-400">
              {user?.email}
            </div>
            <button
              onClick={logout}
              className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-sm transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
        {lastUpdate && (
          <p className="text-xs text-gray-500 mt-2">
            Last updated: {lastUpdate.toLocaleTimeString()}
          </p>
        )}
      </header>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column */}
        <div className="space-y-6">
          <SystemHealth health={health} />
          <TokenUsage />
          <CronSchedules />
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <MemoryBrowser />
          <TaskBoard />
          <ActivityFeed />
        </div>
      </div>
    </div>
  )
}

function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-white text-xl">Loading...</div>
      </div>
    )
  }

  return user ? <Dashboard /> : <Login />
}

export default App
