import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../../common/types/auth.types.js';
import { AuthService, type AuthResponse, type PublicUser } from '../services/auth.service.js';
import {
  loginSchema,
  signupSchema,
  type LoginInput,
  type SignupInput,
} from '../validations/auth.validation.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  signup(
    @Body({ schema: signupSchema }) body: SignupInput,
  ): Promise<AuthResponse> {
    return this.authService.signup(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body({ schema: loginSchema }) body: LoginInput,
  ): Promise<AuthResponse> {
    return this.authService.login(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload): Promise<PublicUser> {
    return this.authService.getProfile(user.sub);
  }
}
