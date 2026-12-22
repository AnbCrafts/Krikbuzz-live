import type { IncomingMessage } from 'node:http';
import { Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  WebSocketGateway,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from '@nestjs/websockets';
import type { WebSocket } from 'ws';
import { RealtimeService } from '../services/realtime.service.js';

@WebSocketGateway({ path: '/ws' })
export class MatchGateway
  implements
    OnGatewayConnection<WebSocket>,
    OnGatewayDisconnect<WebSocket>,
    OnModuleInit,
    OnModuleDestroy
{
  private readonly logger = new Logger(MatchGateway.name);
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(private readonly realtimeService: RealtimeService) {}

  onModuleInit(): void {
    this.heartbeatTimer = setInterval(() => {
      this.realtimeService.heartbeat();
    }, 30_000);
  }

  onModuleDestroy(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  handleConnection(client: WebSocket, req: IncomingMessage): void {
    const rawUrl = req.url ?? '/ws';
    const parsed = new URL(rawUrl, 'http://localhost');
    const matchId = parsed.searchParams.get('matchId')?.trim() || 'demo';
    const rawSince = parsed.searchParams.get('since');
    const parsedSince = rawSince !== null ? Number.parseInt(rawSince, 10) : 0;
    const since =
      Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    this.logger.debug(`WS connected: matchId="${matchId}" since=${since}`);
    void this.realtimeService.registerClient(client, matchId, since);
  }

  handleDisconnect(client: WebSocket): void {
    this.realtimeService.unregisterClient(client);
  }
}
