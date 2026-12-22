import { Module } from '@nestjs/common';
import { AiController } from './controllers/ai.controller.js';
import { AiService } from './services/ai.service.js';

@Module({
  controllers: [AiController],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
