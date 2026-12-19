import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { MailerService } from '../common/services/mailer.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('AuthService', () => {
  let service: AuthService;
  const prismaMock = {
    user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    subscription: { create: jest.fn() },
    userSession: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    activityLog: { create: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: { signAsync: jest.fn().mockResolvedValue('jwt-token') } },
        { provide: ConfigService, useValue: { get: (_k: string, d?: any) => d } },
        { provide: RedisService, useValue: { set: jest.fn(), get: jest.fn() } },
        { provide: MailerService, useValue: { sendMail: jest.fn().mockResolvedValue(true) } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('rejects duplicate email registration', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', deletedAt: null });
    await expect(
      service.register({ name: 'Test', email: 'dup@example.com', password: 'Password@123!' }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects login with wrong password', async () => {
    const hash = await bcrypt.hash('CorrectPass@123!', 10);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'test@example.com',
      passwordHash: hash,
      status: 'ACTIVE',
      deletedAt: null,
    });
    await expect(
      service.login({ email: 'test@example.com', password: 'WrongPassword!' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('authenticates valid credentials and creates a session', async () => {
    const hash = await bcrypt.hash('CorrectPass@123!', 10);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'test@example.com',
      name: 'Tester',
      role: 'USER',
      status: 'ACTIVE',
      passwordHash: hash,
      deletedAt: null,
    });
    prismaMock.user.update.mockResolvedValue({
      id: 'u1',
      email: 'test@example.com',
      name: 'Tester',
      role: 'USER',
      status: 'ACTIVE',
    });

    const result = await service.login({ email: 'test@example.com', password: 'CorrectPass@123!' });
    expect(result.accessToken).toBe('jwt-token');
    expect(result.refreshToken).toBe('jwt-token');
    expect(prismaMock.userSession.create).toHaveBeenCalledTimes(1);
  });
});
