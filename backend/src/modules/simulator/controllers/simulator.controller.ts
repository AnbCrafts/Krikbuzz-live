import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { matchIdParamSchema } from '../../matches/validations/matches.validation.js';
import { SimulatorService } from '../services/simulator.service.js';
import {
  simulateBallSchema,
  type SimulateBallInput,
} from '../validations/simulator.validation.js';

@Controller('matches')
export class SimulatorController {
  constructor(private readonly simulatorService: SimulatorService) {}

  @Post(':id/simulate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  simulate(
    @Param('id', { schema: matchIdParamSchema }) id: string,
    @Body({ schema: simulateBallSchema }) body: SimulateBallInput,
  ) {
    return this.simulatorService.simulateDeliveries(id, body);
  }
}
