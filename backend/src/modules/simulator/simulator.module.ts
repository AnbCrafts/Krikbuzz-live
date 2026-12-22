import { Module } from '@nestjs/common';
import { SimulatorController } from './controllers/simulator.controller.js';
import { SimulatorService } from './services/simulator.service.js';

@Module({
  controllers: [SimulatorController],
  providers: [SimulatorService],
  exports: [SimulatorService],
})
export class SimulatorModule {}
