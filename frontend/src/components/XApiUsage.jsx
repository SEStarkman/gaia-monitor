import { useState, useEffect } from 'react'
import { API_URL } from '../config'

function XApiUsage() {
  const [usage, setUsage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchUsage()
    const interval = setInterval(fetchUsage, 60000) // Refresh every minute
    return () => clearInterval(interval)
  }, [])

  const fetchUsage = async () => {
    try {
      const res = await fetch(`${API_URL}/api/x-usage`)
      const data = await res.json()
      setUsage(data)
      setError(null)
    } catch (err) {
      setError('Failed to fetch X API usage')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-gray-800 rounded-lg p-6 animate-pulse">
        <div className="h-6 bg-gray-700 rounded w-1/3 mb-4"></div>
        <div className="h-20 bg-gray-700 rounded"></div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
          <span>𝕏</span> API Usage
        </h2>
        <p className="text-red-400">{error}</p>
      </div>
    )
  }

  const percentUsed = usage?.percent_used || 0
  const barColor = percentUsed >= 90 ? 'bg-red-500' : percentUsed >= 70 ? 'bg-yellow-500' : 'bg-blue-500'

  return (
    <div className="bg-gray-800 rounded-lg p-6">
      <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
        <span>𝕏</span> API Usage
      </h2>
      
      {usage && (
        <div className="space-y-4">
          {/* Progress Bar */}
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-400">Monthly Usage</span>
              <span className="font-mono">
                {usage.total_reads.toLocaleString()} / {usage.monthly_limit.toLocaleString()}
              </span>
            </div>
            <div className="h-4 bg-gray-700 rounded-full overflow-hidden">
              <div 
                className={`h-full ${barColor} transition-all duration-500`}
                style={{ width: `${Math.min(100, percentUsed)}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-xs mt-1">
              <span className={`${percentUsed >= 90 ? 'text-red-400' : percentUsed >= 70 ? 'text-yellow-400' : 'text-gray-500'}`}>
                {percentUsed}% used
              </span>
              <span className="text-gray-500">
                {usage.remaining.toLocaleString()} remaining
              </span>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 text-center">
            <div className="bg-gray-700/50 rounded-lg p-3">
              <p className="text-2xl font-bold text-blue-400">{usage.total_reads}</p>
              <p className="text-xs text-gray-400">Reads This Month</p>
            </div>
            <div className="bg-gray-700/50 rounded-lg p-3">
              <p className="text-2xl font-bold text-green-400">{usage.remaining}</p>
              <p className="text-xs text-gray-400">Remaining</p>
            </div>
          </div>

          {/* Reset Date */}
          <p className="text-xs text-gray-500 text-center">
            Resets {new Date(usage.resets_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </p>
        </div>
      )}
    </div>
  )
}

export default XApiUsage
