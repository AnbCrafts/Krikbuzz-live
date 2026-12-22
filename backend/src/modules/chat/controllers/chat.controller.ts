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
import type { ChatMessageEventPayload } from '../../../common/types/events.types.js';
import { matchIdParamSchema } from '../../matches/validations/matches.validation.js';
import { ChatService } from '../services/chat.service.js';
import {
  sendChatMessageSchema,
  type SendChatMessageInput,
} from '../validations/chat.validation.js';

@Controller('matches')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get(':id/chat')
  listMessages(
    @Param('id', { schema: matchIdParamSchema }) id: string,
  ): Promise<{ messages: ChatMessageEventPayload[] }> {
    return this.chatService.listMessages(id);
  }

  @Post(':id/chat')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard)
  postMessage(
    @Param('id', { schema: matchIdParamSchema }) id: string,
    @CurrentUser() user: JwtPayload,
    @Body({ schema: sendChatMessageSchema }) body: SendChatMessageInput,
  ): Promise<ChatMessageEventPayload> {
    return this.chatService.postMessage(user.sub, user.name, id, body.text);
  }
}
