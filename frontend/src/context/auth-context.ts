import { createContext } from 'react'
import type { PublicUser } from '../lib/types'

export interface AuthContextValue {
  user: PublicUser | null
  token: string | null
  loading: boolean
  isAdmin: boolean
  login: (email: string, password: string) => Promise<PublicUser>
  signup: (name: string, email: string, password: string) => Promise<PublicUser>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
