import { useState, useEffect } from 'react'
import { API_URL } from '../config'

function TokenUsage() {
  const [usage, setUsage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState(7) // days

  const periods = [
    { label: 'Day', days: 1 },
    { label: 'Week', days: 7 },
    { label: 'Month', days: 30 },
  ]

  useEffect(() => {
    fetchUsage()
  }, [period])

  const fetchUsage = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/api/tokens?days=${period}`)
      const data = await res.json()
      setUsage(data)
    } catch (err) {
      console.error('Failed to fetch token usage:', err)
    } finally {
      setLoading(false)
    }
  }

  const formatNumber = (num) => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
    return num.toString()
  }

  return (
    <div className="bg-gray-800 rounded-lg p-6">
      {/* Header with tabs */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold">Token Usage</h2>
        <div className="flex gap-1 bg-gray-700 rounded-lg p-1">
          {periods.map(p => (
            <button
              key={p.days}
              onClick={() => setPeriod(p.days)}
              className={`px-3 py-1 text-sm rounded-md transition-colors ${
                period === p.days
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      
      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : usage ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-gray-700 rounded-lg p-4">
              <p className="text-gray-400 text-sm">Input Tokens</p>
              <p className="text-2xl font-bold text-blue-400">
                {formatNumber(usage.input_tokens)}
              </p>
            </div>
            <div className="bg-gray-700 rounded-lg p-4">
              <p className="text-gray-400 text-sm">Output Tokens</p>
              <p className="text-2xl font-bold text-green-400">
                {formatNumber(usage.output_tokens)}
              </p>
            </div>
          </div>
          
          <div className="bg-gray-700 rounded-lg p-4">
            <p className="text-gray-400 text-sm">Estimated Cost</p>
            <p className="text-2xl font-bold text-yellow-400">
              ${usage.estimated_cost_usd?.toFixed(2) || '0.00'}
            </p>
          </div>

          {/* Model breakdown if available */}
          {usage.by_model && Object.keys(usage.by_model).length > 0 && (
            <div className="border-t border-gray-700 pt-4">
              <p className="text-gray-400 text-sm mb-2">By Model</p>
              <div className="space-y-2">
                {Object.entries(usage.by_model).map(([model, data]) => (
                  <div key={model} className="flex justify-between text-sm">
                    <span className="text-gray-300">{model}</span>
                    <span className="text-gray-400">
                      {formatNumber(data.input + data.output)} tokens
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-red-400">Failed to load usage</p>
      )}
    </div>
  )
}

export default TokenUsage
