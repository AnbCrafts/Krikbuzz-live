export const APP_EVENTS = {
  BALL_RECORDED: 'match.ball.recorded',
  BALL_COMMENTARY_UPDATED: 'match.ball.commentary_updated',
  OVER_COMPLETED: 'match.over.completed',
  INNINGS_COMPLETED: 'match.innings.completed',
  CHAT_MESSAGE_CREATED: 'match.chat.message_created',
} as const;

export interface BallEventPayload {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  totalRuns: number;
  extraType: 'wide' | 'no_ball' | 'bye' | 'leg_bye' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType:
    | 'bowled'
    | 'caught'
    | 'lbw'
    | 'run_out'
    | 'stumped'
    | 'hit_wicket'
    | null;
  dismissedPlayer: string | null;
  commentary: string | null;
  createdAt: string;
}

export interface BallCommentaryUpdatedPayload {
  matchId: string;
  seq: number;
  commentary: string;
}

export interface OverCompletedPayload {
  matchId: string;
  innings: number;
  over: number;
  totalRuns: number;
  wickets: number;
}

export interface InningsCompletedPayload {
  matchId: string;
  innings: number;
  battingTeam: string;
  totalRuns: number;
  wickets: number;
  overs: string;
}

export interface ChatMessageEventPayload {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}
