const rawApiUrl =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() ||
  'http://localhost:3000/api'

export const API_URL = rawApiUrl.replace(/\/+$/, '')

function deriveWsUrl(apiUrl: string): string {
  const explicit = (import.meta.env.VITE_WS_URL as string | undefined)?.trim()
  if (explicit) {
    return explicit.replace(/\/+$/, '')
  }

  try {
    const parsed = new URL(apiUrl)
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${wsProtocol}//${parsed.host}/ws`
  } catch {
    return 'ws://localhost:3000/ws'
  }
}

export const WS_URL = deriveWsUrl(API_URL)
export const DEMO_MATCH_ID = 'demo'
