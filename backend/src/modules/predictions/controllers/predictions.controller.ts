import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../../common/types/auth.types.js';
import { matchIdParamSchema } from '../../matches/validations/matches.validation.js';
import {
  PredictionsService,
  type LeaderboardEntryDto,
  type PredictionDto,
} from '../services/predictions.service.js';
import {
  createPredictionSchema,
  type CreatePredictionInput,
} from '../validations/predictions.validation.js';

@Controller('matches')
export class PredictionsController {
  constructor(private readonly predictionsService: PredictionsService) {}

  @Post(':id/predictions')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard)
  createPrediction(
    @Param('id', { schema: matchIdParamSchema }) id: string,
    @CurrentUser() user: JwtPayload,
    @Body({ schema: createPredictionSchema }) body: CreatePredictionInput,
  ): Promise<PredictionDto> {
    return this.predictionsService.createPrediction(user.sub, id, body);
  }

  @Get(':id/predictions/me')
  @UseGuards(JwtAuthGuard)
  getMyPredictions(
    @Param('id', { schema: matchIdParamSchema }) id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<{ predictions: PredictionDto[] }> {
    return this.predictionsService.getMyPredictions(user.sub, id);
  }

  @Get(':id/leaderboard')
  getLeaderboard(
    @Param('id', { schema: matchIdParamSchema }) id: string,
  ): Promise<{ leaderboard: LeaderboardEntryDto[] }> {
    return this.predictionsService.getLeaderboard(id);
  }
}
