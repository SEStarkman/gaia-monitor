import { useState, useEffect } from 'react'
import { API_URL } from '../config'

function SystemHealth() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchStats()
    const interval = setInterval(fetchStats, 10000)
    return () => clearInterval(interval)
  }, [])

  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_URL}/api/system`)
      const data = await res.json()
      setStats(data)
    } catch (err) {
      console.error('Failed to fetch system stats:', err)
    } finally {
      setLoading(false)
    }
  }

  const ProgressBar = ({ percent, color }) => (
    <div className="w-full bg-gray-700 rounded-full h-2">
      <div
        className={`h-2 rounded-full ${color}`}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  )

  if (loading) {
    return (
      <div className="bg-gray-800 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4">System Health</h2>
        <p className="text-gray-400">Loading...</p>
      </div>
    )
  }

  return (
    <div className="bg-gray-800 rounded-lg p-6">
      <h2 className="text-xl font-semibold mb-4">System Health</h2>
      
      {stats ? (
        <div className="space-y-4">
          {/* CPU */}
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-400">CPU ({stats.cpu.cores} cores)</span>
              <span className="text-white">{stats.cpu.percent}%</span>
            </div>
            <ProgressBar 
              percent={stats.cpu.percent} 
              color={stats.cpu.percent > 80 ? 'bg-red-500' : stats.cpu.percent > 50 ? 'bg-yellow-500' : 'bg-green-500'}
            />
          </div>

          {/* Memory */}
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-400">Memory</span>
              <span className="text-white">{stats.memory.used_gb} / {stats.memory.total_gb} GB</span>
            </div>
            <ProgressBar 
              percent={stats.memory.percent}
              color={stats.memory.percent > 80 ? 'bg-red-500' : stats.memory.percent > 50 ? 'bg-yellow-500' : 'bg-green-500'}
            />
          </div>

          {/* Disk */}
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-400">Disk</span>
              <span className="text-white">{stats.disk.used_gb} / {stats.disk.total_gb} GB</span>
            </div>
            <ProgressBar 
              percent={stats.disk.percent}
              color={stats.disk.percent > 80 ? 'bg-red-500' : stats.disk.percent > 50 ? 'bg-yellow-500' : 'bg-green-500'}
            />
          </div>

          {/* Uptime */}
          <div className="pt-2 border-t border-gray-700">
            <p className="text-sm text-gray-400">
              Uptime: {stats.uptime.days}d {stats.uptime.hours}h
            </p>
          </div>
        </div>
      ) : (
        <p className="text-red-400">Failed to load stats</p>
      )}
    </div>
  )
}

export default SystemHealth
