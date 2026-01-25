import { useState, useEffect } from 'react'
import { API_URL } from '../config'

function TaskBoard() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [newTask, setNewTask] = useState('')

  useEffect(() => {
    fetchTasks()
  }, [])

  const fetchTasks = async () => {
    try {
      const res = await fetch(`${API_URL}/api/tasks`)
      const data = await res.json()
      setTasks(data.tasks || [])
    } catch (err) {
      console.error('Failed to fetch tasks:', err)
    } finally {
      setLoading(false)
    }
  }

  const addTask = async (e) => {
    e.preventDefault()
    if (!newTask.trim()) return

    try {
      const res = await fetch(`${API_URL}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTask, status: 'backlog' })
      })
      if (res.ok) {
        setNewTask('')
        fetchTasks()
      }
    } catch (err) {
      console.error('Failed to add task:', err)
    }
  }

  const updateTaskStatus = async (taskId, newStatus) => {
    try {
      await fetch(`${API_URL}/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      })
      fetchTasks()
    } catch (err) {
      console.error('Failed to update task:', err)
    }
  }

  const deleteTask = async (taskId) => {
    try {
      await fetch(`${API_URL}/api/tasks/${taskId}`, { method: 'DELETE' })
      fetchTasks()
    } catch (err) {
      console.error('Failed to delete task:', err)
    }
  }

  const columns = [
    { id: 'backlog', label: 'Backlog', color: 'bg-gray-600' },
    { id: 'in_progress', label: 'In Progress', color: 'bg-blue-600' },
    { id: 'done', label: 'Done', color: 'bg-green-600' }
  ]

  const getTasksByStatus = (status) => tasks.filter(t => t.status === status)

  return (
    <div className="bg-gray-800 rounded-lg p-6 h-full">
      <h2 className="text-xl font-semibold mb-4">Task Board</h2>

      {/* Add Task Form */}
      <form onSubmit={addTask} className="mb-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            placeholder="New task..."
            className="flex-1 bg-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium"
          >
            Add
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : (
        <div className="space-y-4">
          {columns.map(col => (
            <div key={col.id}>
              <div className="flex items-center gap-2 mb-2">
                <span className={`w-3 h-3 rounded-full ${col.color}`}></span>
                <span className="text-sm font-medium text-gray-300">
                  {col.label} ({getTasksByStatus(col.id).length})
                </span>
              </div>
              <div className="space-y-2 min-h-[60px]">
                {getTasksByStatus(col.id).map(task => (
                  <div
                    key={task.id}
                    className="bg-gray-700 rounded p-3 text-sm group"
                  >
                    <div className="flex justify-between items-start">
                      <span>{task.title}</span>
                      <button
                        onClick={() => deleteTask(task.id)}
                        className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 text-xs"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="mt-2 flex gap-1">
                      {columns.filter(c => c.id !== task.status).map(c => (
                        <button
                          key={c.id}
                          onClick={() => updateTaskStatus(task.id, c.id)}
                          className={`text-xs px-2 py-1 rounded ${c.color} opacity-50 hover:opacity-100`}
                        >
                          → {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default TaskBoard
