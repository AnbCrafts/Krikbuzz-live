import { Module } from '@nestjs/common';
import { PredictionsController } from './controllers/predictions.controller.js';
import { PredictionsService } from './services/predictions.service.js';

@Module({
  controllers: [PredictionsController],
  providers: [PredictionsService],
  exports: [PredictionsService],
})
export class PredictionsModule {}
