import { Module } from '@nestjs/common';
import { ChatController } from './controllers/chat.controller.js';
import { ChatService } from './services/chat.service.js';

@Module({
  controllers: [ChatController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
