import { Controller, Get, Param, Query } from '@nestjs/common';
import type { BallEventPayload } from '../../../common/types/events.types.js';
import {
  MatchesService,
  type MatchDetailDto,
  type MatchSummaryDto,
} from '../services/matches.service.js';
import {
  ballsQuerySchema,
  matchIdParamSchema,
  type BallsQueryInput,
} from '../validations/matches.validation.js';

@Controller('matches')
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get()
  listMatches(): Promise<{ matches: MatchSummaryDto[] }> {
    return this.matchesService.listMatches();
  }

  @Get(':id')
  getMatch(
    @Param('id', { schema: matchIdParamSchema }) id: string,
  ): Promise<MatchDetailDto> {
    return this.matchesService.getMatchDetail(id);
  }

  @Get(':id/balls')
  getBalls(
    @Param('id', { schema: matchIdParamSchema }) id: string,
    @Query({ schema: ballsQuerySchema }) query: BallsQueryInput,
  ): Promise<{ balls: BallEventPayload[] }> {
    return this.matchesService.getBallsSince(id, query.since);
  }
}
