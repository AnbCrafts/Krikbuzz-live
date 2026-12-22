import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  APP_EVENTS,
  type BallCommentaryUpdatedPayload,
  type BallEventPayload,
  type ChatMessageEventPayload,
  type InningsCompletedPayload,
  type OverCompletedPayload,
} from '../../../common/types/events.types.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { RedisService } from '../../../infrastructure/redis/redis.service.js';
import { serializeBall } from '../../matches/services/ball.mapper.js';
import type { WebSocket } from 'ws';

export interface WsBallMessage extends BallEventPayload {
  type: 'ball';
}

export type WsOutgoingMessage =
  | WsBallMessage
  | { type: 'commentary'; matchId: string; seq: number; commentary: string }
  | { type: 'chat'; matchId: string; message: ChatMessageEventPayload }
  | { type: 'over_completed'; payload: OverCompletedPayload }
  | { type: 'innings_completed'; payload: InningsCompletedPayload }
  | { type: 'error'; message: string };

interface ClientState {
  socket: WebSocket;
  matchId: string;
  replaying: boolean;
  lastSentSeq: number;
  buffer: WsOutgoingMessage[];
  isAlive: boolean;
}

interface RedisEnvelope {
  instanceId: string;
  matchId: string;
  message: WsOutgoingMessage;
}

const REDIS_CHANNEL = 'krikbuzz:realtime';

@Injectable()
export class RealtimeService implements OnModuleInit {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly instanceId = randomUUID();
  private readonly rooms = new Map<string, Set<ClientState>>();
  private readonly clients = new Map<WebSocket, ClientState>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.redisService.isEnabled) {
      await this.redisService.subscribe(REDIS_CHANNEL, (raw) => {
        try {
          const envelope = JSON.parse(raw) as RedisEnvelope;
          if (envelope.instanceId === this.instanceId) return;
          this.deliverToRoom(envelope.matchId, envelope.message);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Failed to parse Redis pub/sub message: ${msg}`);
        }
      });
      this.logger.log('Realtime hub subscribed to Redis pub/sub channel');
    }
  }

  async registerClient(
    socket: WebSocket,
    matchId: string,
    since: number,
  ): Promise<void> {
    const state: ClientState = {
      socket,
      matchId,
      replaying: true,
      lastSentSeq: since,
      buffer: [],
      isAlive: true,
    };

    this.clients.set(socket, state);
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(state);

    socket.on('pong', () => {
      state.isAlive = true;
    });

    // Replay missed balls in order while buffering concurrent live events.
    try {
      const missedBalls = await this.prisma.ball.findMany({
        where: {
          matchId,
          seq: { gt: since },
        },
        orderBy: { seq: 'asc' },
      });

      for (const ball of missedBalls) {
        if (state.socket.readyState !== 1) return;
        const serialized = serializeBall(ball);
        this.sendRaw(state, { type: 'ball', ...serialized });
        state.lastSentSeq = Math.max(state.lastSentSeq, serialized.seq);
      }

      // Drain buffered live messages, dropping any ball already replayed.
      const queued = state.buffer;
      state.buffer = [];
      queued.sort((a, b) => {
        if (a.type === 'ball' && b.type === 'ball') return a.seq - b.seq;
        return 0;
      });

      for (const message of queued) {
        if (state.socket.readyState !== 1) return;
        if (message.type === 'ball') {
          if (message.seq <= state.lastSentSeq) continue;
          state.lastSentSeq = message.seq;
        }
        this.sendRaw(state, message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Replay failed for match="${matchId}" since=${since}: ${msg}`,
      );
      this.sendRaw(state, {
        type: 'error',
        message: 'Failed to replay missed balls',
      });
    } finally {
      state.replaying = false;
      state.buffer = [];
    }
  }

  unregisterClient(socket: WebSocket): void {
    const state = this.clients.get(socket);
    if (!state) return;

    this.clients.delete(socket);
    const room = this.rooms.get(state.matchId);
    if (room) {
      room.delete(state);
      if (room.size === 0) {
        this.rooms.delete(state.matchId);
      }
    }
  }

  heartbeat(): void {
    for (const [socket, state] of this.clients.entries()) {
      if (!state.isAlive) {
        this.unregisterClient(socket);
        socket.terminate();
        continue;
      }
      state.isAlive = false;
      if (socket.readyState === 1) {
        socket.ping();
      }
    }
  }

  getConnectedCount(matchId?: string): number {
    if (!matchId) return this.clients.size;
    return this.rooms.get(matchId)?.size ?? 0;
  }

  @OnEvent(APP_EVENTS.BALL_RECORDED)
  handleBallRecorded(ball: BallEventPayload): void {
    const message: WsBallMessage = { type: 'ball', ...ball };
    this.broadcast(ball.matchId, message);
  }

  @OnEvent(APP_EVENTS.BALL_COMMENTARY_UPDATED)
  handleCommentaryUpdated(payload: BallCommentaryUpdatedPayload): void {
    this.broadcast(payload.matchId, {
      type: 'commentary',
      matchId: payload.matchId,
      seq: payload.seq,
      commentary: payload.commentary,
    });
  }

  @OnEvent(APP_EVENTS.CHAT_MESSAGE_CREATED)
  handleChatCreated(payload: ChatMessageEventPayload): void {
    this.broadcast(payload.matchId, {
      type: 'chat',
      matchId: payload.matchId,
      message: payload,
    });
  }

  @OnEvent(APP_EVENTS.OVER_COMPLETED)
  handleOverCompleted(payload: OverCompletedPayload): void {
    this.broadcast(payload.matchId, { type: 'over_completed', payload });
  }

  @OnEvent(APP_EVENTS.INNINGS_COMPLETED)
  handleInningsCompleted(payload: InningsCompletedPayload): void {
    this.broadcast(payload.matchId, { type: 'innings_completed', payload });
  }

  private broadcast(matchId: string, message: WsOutgoingMessage): void {
    this.deliverToRoom(matchId, message);

    if (this.redisService.isEnabled) {
      const envelope: RedisEnvelope = {
        instanceId: this.instanceId,
        matchId,
        message,
      };
      void this.redisService.publish(REDIS_CHANNEL, envelope);
    }
  }

  private deliverToRoom(matchId: string, message: WsOutgoingMessage): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    for (const state of room) {
      if (state.socket.readyState !== 1) continue;

      if (state.replaying) {
        state.buffer.push(message);
        continue;
      }

      if (message.type === 'ball') {
        if (message.seq <= state.lastSentSeq) continue;
        state.lastSentSeq = message.seq;
      }

      this.sendRaw(state, message);
    }
  }

  private sendRaw(state: ClientState, message: WsOutgoingMessage): void {
    try {
      state.socket.send(JSON.stringify(message));
    } catch {
      this.unregisterClient(state.socket);
    }
  }
}
