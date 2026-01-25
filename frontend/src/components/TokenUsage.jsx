import { useState, useEffect } from 'react'
import { API_URL } from '../config'

function TokenUsage() {
  const [usage, setUsage] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchUsage()
  }, [])

  const fetchUsage = async () => {
    try {
      const res = await fetch(`${API_URL}/api/tokens?days=7`)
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

  if (loading) {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4">Token Usage</h2>
        <p className="text-gray-400">Loading...</p>
      </div>
    )
  }

  return (
    <div className="bg-gray-800 rounded-lg p-6">
      <h2 className="text-xl font-semibold mb-4">Token Usage (7 days)</h2>
      
      {usage ? (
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
              ${usage.estimated_cost_usd.toFixed(2)}
            </p>
          </div>

          <p className="text-xs text-gray-500 text-center">
            Token tracking coming soon
          </p>
        </div>
      ) : (
        <p className="text-red-400">Failed to load usage</p>
      )}
    </div>
  )
}

export default TokenUsage
