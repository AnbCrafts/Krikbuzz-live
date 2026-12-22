import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { Role } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const jwtService = {
    signAsync: vi.fn().mockResolvedValue('signed-jwt-token'),
  } as unknown as JwtService;

  const configService = {
    get: vi.fn().mockReturnValue('7d'),
  } as unknown as ConfigService;

  const mockUserFindUnique = vi.fn();
  const mockUserCreate = vi.fn();
  const prisma = {
    user: {
      findUnique: mockUserFindUnique,
      create: mockUserCreate,
    },
  } as unknown as PrismaService;

  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(prisma, jwtService, configService);
  });

  it('signs up a new fan and returns a token without passwordHash', async () => {
    mockUserFindUnique.mockResolvedValue(null);
    mockUserCreate.mockResolvedValue({
      id: 'u1',
      email: 'virat@example.com',
      name: 'Virat',
      role: Role.FAN,
      createdAt: new Date('2026-12-22T00:00:00.000Z'),
    });

    const result = await service.signup({
      email: 'VIRAT@example.com',
      password: 'password123',
      name: 'Virat',
    });

    expect(result.token).toBe('signed-jwt-token');
    expect(result.user).toEqual({
      id: 'u1',
      email: 'virat@example.com',
      name: 'Virat',
      role: 'fan',
      createdAt: '2026-12-22T00:00:00.000Z',
    });
    expect(mockUserCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'virat@example.com',
          role: Role.FAN,
        }),
      }),
    );
  });

  it('rejects duplicate signup emails with ConflictException', async () => {
    mockUserFindUnique.mockResolvedValue({ id: 'u1' });

    await expect(
      service.signup({
        email: 'dup@example.com',
        password: 'password123',
        name: 'Dup',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('logs in with valid credentials and preserves admin role', async () => {
    const hash = await bcrypt.hash('secret123', 4);
    mockUserFindUnique.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@krikbuzz.live',
      name: 'Admin',
      role: Role.ADMIN,
      passwordHash: hash,
      createdAt: new Date('2026-12-22T00:00:00.000Z'),
    });

    const result = await service.login({
      email: 'admin@krikbuzz.live',
      password: 'secret123',
    });

    expect(result.token).toBe('signed-jwt-token');
    expect(result.user.role).toBe('admin');
  });

  it('rejects wrong password with UnauthorizedException', async () => {
    const hash = await bcrypt.hash('correct-pass', 4);
    mockUserFindUnique.mockResolvedValue({
      id: 'u2',
      email: 'fan@krikbuzz.live',
      name: 'Fan',
      role: Role.FAN,
      passwordHash: hash,
      createdAt: new Date('2026-12-22T00:00:00.000Z'),
    });

    await expect(
      service.login({
        email: 'fan@krikbuzz.live',
        password: 'wrong-pass',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
