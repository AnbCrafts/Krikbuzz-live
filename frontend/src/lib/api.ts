import { API_URL } from './config'
import { getStoredToken } from './storage'
import type {
  AuthResponse,
  BallEvent,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  MatchDetail,
  MatchSummary,
  Prediction,
  PredictionBucket,
  PublicUser,
  ScorecardSnapshot,
} from './types'

export class ApiError extends Error {
  status: number
  data?: unknown

  constructor(status: number, message: string, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string | null
  signal?: AbortSignal
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = options.token !== undefined ? options.token : getStoredToken()
  const headers: Record<string, string> = {}

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ApiError(0, 'Unable to reach server. Check your connection.')
  }

  const text = await response.text()
  let parsed: unknown = null
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = text
    }
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    if (parsed && typeof parsed === 'object' && 'message' in parsed) {
      const msg = (parsed as { message: unknown }).message
      if (typeof msg === 'string') {
        message = msg
      } else if (Array.isArray(msg) && msg.length > 0) {
        message = msg.map(String).join(', ')
      }
    }
    throw new ApiError(response.status, message, parsed)
  }

  return parsed as T
}

export const api = {
  health: () => request<{ status: 'ok' }>('/health'),

  signup: (payload: { email: string; password: string; name: string }) =>
    request<AuthResponse>('/auth/signup', { method: 'POST', body: payload }),

  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: payload }),

  me: (token?: string | null) => request<PublicUser>('/auth/me', { token }),

  listMatches: () => request<{ matches: MatchSummary[] }>('/matches'),

  getMatch: (matchId: string) => request<MatchDetail>(`/matches/${matchId}`),

  getBalls: (matchId: string, since = 0) =>
    request<{ balls: BallEvent[] }>(`/matches/${matchId}/balls?since=${since}`),

  createPrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: PredictionBucket },
  ) =>
    request<Prediction>(`/matches/${matchId}/predictions`, {
      method: 'POST',
      body: payload,
    }),

  getMyPredictions: (matchId: string) =>
    request<{ predictions: Prediction[] }>(`/matches/${matchId}/predictions/me`),

  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(`/matches/${matchId}/leaderboard`),

  listChat: (matchId: string) =>
    request<{ messages: ChatMessage[] }>(`/matches/${matchId}/chat`),

  postChat: (matchId: string, text: string) =>
    request<ChatMessage>(`/matches/${matchId}/chat`, {
      method: 'POST',
      body: { text },
    }),

  askMatch: (matchId: string, question: string) =>
    request<{ answer: string }>(`/matches/${matchId}/ask`, {
      method: 'POST',
      body: { question },
    }),

  getSummaries: (matchId: string) =>
    request<{ summaries: InningsSummary[] }>(`/matches/${matchId}/summary`),

  simulate: (
    matchId: string,
    payload: {
      count?: number
      runsOffBat?: number
      extraType?: 'wide' | 'no_ball' | 'bye' | 'leg_bye'
      extras?: number
      isWicket?: boolean
      wicketType?: 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | 'hit_wicket'
    },
  ) =>
    request<{ balls: BallEvent[]; scorecard: ScorecardSnapshot }>(
      `/matches/${matchId}/simulate`,
      { method: 'POST', body: payload },
    ),
}
