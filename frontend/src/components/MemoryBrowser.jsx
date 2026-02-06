import { useState, useEffect } from 'react'
import { API_URL } from '../config'

export default function MemoryBrowser() {
  const [files, setFiles] = useState([])
  const [selectedFile, setSelectedFile] = useState(null)
  const [content, setContent] = useState('')
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchFiles()
  }, [])

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${API_URL}/api/memory/files`)
      const data = await res.json()
      setFiles(data.files || [])
    } catch (err) {
      console.error('Failed to fetch files:', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchFileContent = async (filename) => {
    try {
      const res = await fetch(`${API_URL}/api/memory/files/${encodeURIComponent(filename)}`)
      const data = await res.json()
      setContent(data.content || '')
      setSelectedFile(filename)
      setEditing(false)
    } catch (err) {
      console.error('Failed to fetch file:', err)
    }
  }

  const saveFile = async () => {
    setSaving(true)
    try {
      await fetch(`${API_URL}/api/memory/files/${encodeURIComponent(selectedFile)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
      })
      setEditing(false)
    } catch (err) {
      console.error('Failed to save file:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-gray-800 rounded-xl p-6">
      <h2 className="text-xl font-bold mb-4">📁 Memory Files</h2>
      <div className="flex gap-4 h-96">
        {/* File list */}
        <div className="w-48 bg-gray-700/50 rounded-lg p-3 overflow-y-auto">
          {loading ? (
            <div className="text-gray-400">Loading...</div>
          ) : (
            <div className="space-y-1">
              {files.map((file) => (
                <button
                  key={file}
                  onClick={() => fetchFileContent(file)}
                  className={`w-full text-left px-2 py-1 rounded text-sm truncate ${
                    selectedFile === file
                      ? 'bg-blue-600 text-white'
                      : 'hover:bg-gray-600 text-gray-300'
                  }`}
                >
                  {file}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Content area */}
        <div className="flex-1 flex flex-col">
          {selectedFile ? (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-400">{selectedFile}</span>
                <div className="flex gap-2">
                  {editing ? (
                    <>
                      <button
                        onClick={() => setEditing(false)}
                        className="px-3 py-1 bg-gray-600 hover:bg-gray-500 rounded text-sm"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={saveFile}
                        disabled={saving}
                        className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-sm disabled:opacity-50"
                      >
                        {saving ? 'Saving...' : 'Save'}
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setEditing(true)}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>
              {editing ? (
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="flex-1 bg-gray-900 text-gray-100 rounded-lg p-3 font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ) : (
                <pre className="flex-1 bg-gray-900 rounded-lg p-3 font-mono text-sm overflow-auto text-gray-300 whitespace-pre-wrap">
                  {content}
                </pre>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-400">
              Select a file to view
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
