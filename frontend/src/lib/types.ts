export type UserRole = 'fan' | 'admin'

export interface PublicUser {
  id: string
  email: string
  name: string
  role: UserRole
  createdAt: string
}

export interface AuthResponse {
  token: string
  user: PublicUser
}

export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye'
export type WicketType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'

export interface BallEvent {
  id: string
  matchId: string
  seq: number
  innings: number
  over: number
  ballInOver: number
  batter: string
  nonStriker: string
  bowler: string
  runsOffBat: number
  extras: number
  totalRuns: number
  extraType: ExtraType | null
  isLegal: boolean
  isWicket: boolean
  wicketType: WicketType | null
  dismissedPlayer: string | null
  commentary: string | null
  createdAt: string
}

export interface BatterStats {
  name: string
  runs: number
  balls: number
  fours: number
  sixes: number
  strikeRate: number
  isOut: boolean
}

export interface BowlerStats {
  name: string
  legalBalls: number
  overs: string
  runsConceded: number
  wickets: number
  economy: number
}

export interface ScorecardSnapshot {
  totalRuns: number
  wickets: number
  extras: number
  legalBalls: number
  overs: string
  runRate: number
  currentOver: number
  ballInCurrentOver: number
  batters: BatterStats[]
  bowlers: BowlerStats[]
  topScorer: BatterStats | null
  topBowler: BowlerStats | null
}

export interface MatchSummary {
  id: string
  title: string
  teamA: string
  teamAShort: string
  teamB: string
  teamBShort: string
  venue: string
  status: string
  oversPerInnings: number
  currentInnings: number
  battingTeam: string
  bowlingTeam: string
  target: number | null
  lastSeq: number
  scorecard: {
    totalRuns: number
    wickets: number
    extras: number
    legalBalls: number
    overs: string
    runRate: number
    currentOver: number
    ballInCurrentOver: number
  }
}

export interface MatchDetail extends Omit<MatchSummary, 'scorecard'> {
  scorecard: ScorecardSnapshot
  recentBalls: BallEvent[]
}

export type PredictionBucket = '0-5' | '6-10' | '11+'

export interface Prediction {
  id: string
  userId: string
  matchId: string
  innings: number
  over: number
  bucket: PredictionBucket
  points: number | null
  actualRuns: number | null
  createdAt: string
  scoredAt: string | null
}

export interface LeaderboardEntry {
  rank: number
  userId: string
  name: string
  points: number
  exactHits: number
  adjacentHits: number
  scoredPredictions: number
  totalPredictions: number
}

export interface ChatMessage {
  id: string
  matchId: string
  userId: string
  userName: string
  text: string
  createdAt: string
}

export interface InningsSummary {
  innings: number
  summary: string
  highlights: string[]
  createdAt: string
}

export type WsIncomingMessage =
  | ({ type: 'ball' } & BallEvent)
  | { type: 'commentary'; matchId: string; seq: number; commentary: string }
  | { type: 'chat'; matchId: string; message: ChatMessage }
  | {
      type: 'over_completed'
      payload: {
        matchId: string
        innings: number
        over: number
        totalRuns: number
        wickets: number
      }
    }
  | {
      type: 'innings_completed'
      payload: {
        matchId: string
        innings: number
        battingTeam: string
        totalRuns: number
        wickets: number
        overs: string
      }
    }
  | { type: 'error'; message: string }

export type StreamStatus = 'connecting' | 'live' | 'reconnecting' | 'offline'

export interface CachedMatchSnapshot {
  match: MatchDetail
  balls: BallEvent[]
  lastSeq: number
  savedAt: string
}
