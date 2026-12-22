import type { CachedMatchSnapshot } from './types'

const TOKEN_KEY = 'krikbuzz_token'
const CACHE_PREFIX = 'krikbuzz_match_cache_'

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
}

export function saveMatchCache(matchId: string, snapshot: CachedMatchSnapshot): void {
  try {
    // Keep only the latest 120 balls in offline cache so storage stays lean.
    const trimmed: CachedMatchSnapshot = {
      ...snapshot,
      balls: snapshot.balls.slice(-120),
    }
    localStorage.setItem(`${CACHE_PREFIX}${matchId}`, JSON.stringify(trimmed))
  } catch {
    // Ignore quota errors cleanly.
  }
}

export function loadMatchCache(matchId: string): CachedMatchSnapshot | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${matchId}`)
    if (!raw) return null
    return JSON.parse(raw) as CachedMatchSnapshot
  } catch {
    return null
  }
}
