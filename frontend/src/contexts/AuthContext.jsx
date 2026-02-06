import { createContext, useContext, useState, useEffect } from 'react'
import { auth, googleProvider } from '../firebase'
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth'

const AuthContext = createContext()

// Allowed email addresses
const ALLOWED_EMAILS = [
  'sam@samstarkman.com',
  'sestarkman@gmail.com'
]

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && ALLOWED_EMAILS.includes(user.email)) {
        setUser(user)
        setError(null)
      } else if (user) {
        // User signed in but not allowed
        signOut(auth)
        setError('Access denied. Your email is not authorized.')
        setUser(null)
      } else {
        setUser(null)
      }
      setLoading(false)
    })
    return unsubscribe
  }, [])

  const login = async () => {
    try {
      setError(null)
      const result = await signInWithPopup(auth, googleProvider)
      if (!ALLOWED_EMAILS.includes(result.user.email)) {
        await signOut(auth)
        setError('Access denied. Your email is not authorized.')
        return false
      }
      return true
    } catch (err) {
      setError(err.message)
      return false
    }
  }

  const logout = () => signOut(auth)

  const value = {
    user,
    login,
    logout,
    loading,
    error
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
