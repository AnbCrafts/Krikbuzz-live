import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import { getStoredToken, setStoredToken } from '../lib/storage'
import type { PublicUser } from '../lib/types'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [user, setUser] = useState<PublicUser | null>(null)
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()))

  useEffect(() => {
    let active = true

    if (!token) {
      return
    }

    api
      .me(token)
      .then((profile) => {
        if (active) {
          setUser(profile)
        }
      })
      .catch(() => {
        if (active) {
          setStoredToken(null)
          setToken(null)
          setUser(null)
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [token])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password })
    setStoredToken(res.token)
    setToken(res.token)
    setUser(res.user)
    return res.user
  }, [])

  const signup = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.signup({ name, email, password })
      setStoredToken(res.token)
      setToken(res.token)
      setUser(res.user)
      return res.user
    },
    [],
  )

  const logout = useCallback(() => {
    setStoredToken(null)
    setToken(null)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user: token ? user : null,
        token,
        loading: Boolean(token && loading),
        isAdmin: Boolean(token && user?.role === 'admin'),
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
