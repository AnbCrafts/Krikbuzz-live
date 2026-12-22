import { Module } from '@nestjs/common';
import { MatchGateway } from './gateways/match.gateway.js';
import { RealtimeService } from './services/realtime.service.js';

@Module({
  providers: [RealtimeService, MatchGateway],
  exports: [RealtimeService],
})
export class RealtimeModule {}
