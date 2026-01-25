import { useState, useEffect } from 'react'
import { API_URL } from '../config'

function ActivityFeed() {
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchActivity()
    const interval = setInterval(fetchActivity, 30000)
    return () => clearInterval(interval)
  }, [])

  const fetchActivity = async () => {
    try {
      const res = await fetch(`${API_URL}/api/activity?limit=20`)
      const data = await res.json()
      setActivities(data.activities || [])
    } catch (err) {
      console.error('Failed to fetch activity:', err)
    } finally {
      setLoading(false)
    }
  }

  const getIcon = (type) => {
    const icons = {
      task: '📋',
      message: '💬',
      pr: '🔀',
      research: '🔍',
      code: '💻',
      deploy: '🚀',
      general: '📌'
    }
    return icons[type] || icons.general
  }

  const formatTime = (timestamp) => {
    if (!timestamp) return ''
    const date = new Date(timestamp._seconds ? timestamp._seconds * 1000 : timestamp)
    const now = new Date()
    const diff = now - date
    
    if (diff < 60000) return 'Just now'
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return date.toLocaleDateString()
  }

  return (
    <div className="bg-gray-800 rounded-lg p-6 h-full">
      <h2 className="text-xl font-semibold mb-4">Activity Feed</h2>

      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : activities.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-gray-400 mb-2">No activity yet</p>
          <p className="text-gray-500 text-sm">GAIA's actions will appear here</p>
        </div>
      ) : (
        <div className="space-y-3 max-h-[500px] overflow-y-auto">
          {activities.map((activity, idx) => (
            <div
              key={activity.id || idx}
              className="flex gap-3 p-3 bg-gray-700 rounded-lg"
            >
              <span className="text-xl">{getIcon(activity.type)}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{activity.title}</p>
                {activity.description && (
                  <p className="text-xs text-gray-400 truncate">{activity.description}</p>
                )}
                <p className="text-xs text-gray-500 mt-1">
                  {formatTime(activity.timestamp)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default ActivityFeed
