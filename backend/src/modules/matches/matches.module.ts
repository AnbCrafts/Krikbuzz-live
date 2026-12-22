import { Module } from '@nestjs/common';
import { MatchesController } from './controllers/matches.controller.js';
import { MatchesService } from './services/matches.service.js';

@Module({
  controllers: [MatchesController],
  providers: [MatchesService],
  exports: [MatchesService],
})
export class MatchesModule {}
