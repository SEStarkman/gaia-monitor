import { useState, useEffect } from 'react'
import { API_URL } from '../config'

export default function CronSchedules() {
  const [crons, setCrons] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchCrons()
    const interval = setInterval(fetchCrons, 60000) // Refresh every minute
    return () => clearInterval(interval)
  }, [])

  const fetchCrons = async () => {
    try {
      const res = await fetch(`${API_URL}/api/crons`)
      const data = await res.json()
      setCrons(data.jobs || [])
    } catch (err) {
      console.error('Failed to fetch crons:', err)
    } finally {
      setLoading(false)
    }
  }

  const triggerCron = async (jobId) => {
    try {
      await fetch(`${API_URL}/api/crons/${jobId}/run`, { method: 'POST' })
      // Refresh after triggering
      setTimeout(fetchCrons, 1000)
    } catch (err) {
      console.error('Failed to trigger cron:', err)
    }
  }

  const formatNextRun = (nextRunMs) => {
    if (!nextRunMs) return 'N/A'
    const date = new Date(nextRunMs)
    const now = new Date()
    const diff = date - now
    
    if (diff < 0) return 'Overdue'
    if (diff < 60000) return 'Less than a minute'
    if (diff < 3600000) return `${Math.round(diff / 60000)} min`
    if (diff < 86400000) return `${Math.round(diff / 3600000)} hrs`
    return date.toLocaleDateString()
  }

  if (loading) {
    return (
      <div className="bg-gray-800 rounded-xl p-6">
        <h2 className="text-xl font-bold mb-4">⏰ Cron Schedules</h2>
        <div className="text-gray-400">Loading...</div>
      </div>
    )
  }

  return (
    <div className="bg-gray-800 rounded-xl p-6">
      <h2 className="text-xl font-bold mb-4">⏰ Cron Schedules</h2>
      <div className="space-y-3">
        {crons.map((cron) => (
          <div
            key={cron.id}
            className="flex items-center justify-between bg-gray-700/50 rounded-lg p-3"
          >
            <div className="flex-1">
              <div className="font-medium">{cron.name || cron.id}</div>
              <div className="text-sm text-gray-400">
                Next: {formatNextRun(cron.nextRunMs)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-1 rounded text-xs ${
                cron.enabled !== false
                  ? 'bg-green-900 text-green-300'
                  : 'bg-gray-600 text-gray-400'
              }`}>
                {cron.enabled !== false ? 'Active' : 'Disabled'}
              </span>
              <button
                onClick={() => triggerCron(cron.id)}
                className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm transition-colors"
              >
                Run Now
              </button>
            </div>
          </div>
        ))}
        {crons.length === 0 && (
          <div className="text-gray-400 text-center py-4">No cron jobs found</div>
        )}
      </div>
    </div>
  )
}
