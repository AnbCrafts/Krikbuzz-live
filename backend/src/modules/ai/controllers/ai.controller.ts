import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { matchIdParamSchema } from '../../matches/validations/matches.validation.js';
import { AiService } from '../services/ai.service.js';
import {
  askMatchSchema,
  type AskMatchInput,
} from '../validations/ai.validation.js';

@Controller('matches')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post(':id/ask')
  @HttpCode(HttpStatus.OK)
  askMatch(
    @Param('id', { schema: matchIdParamSchema }) id: string,
    @Body({ schema: askMatchSchema }) body: AskMatchInput,
  ): Promise<{ answer: string }> {
    return this.aiService.askMatch(id, body.question);
  }

  @Get(':id/summary')
  getSummaries(@Param('id', { schema: matchIdParamSchema }) id: string) {
    return this.aiService.getSummaries(id);
  }
}
