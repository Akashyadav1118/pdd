import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SubscriptionPlan, SubscriptionStatus, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { MailerService } from '../common/services/mailer.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
    private readonly mailer: MailerService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private sanitizeUser(user: any) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerified,
      preferredTheme: user.preferredTheme,
      preferredTtsVoice: user.preferredTtsVoice,
      preferredTtsSpeed: user.preferredTtsSpeed,
      aiTokensUsed: user.aiTokensUsed,
      storageUsedBytes: Number(user.storageUsedBytes ?? 0),
      storageQuotaBytes: Number(user.storageQuotaBytes ?? 1073741824),
      createdAt: user.createdAt,
    };
  }

  private async issueTokensForSession(
    user: { id: string; email: string; role: UserRole },
    sessionId: string,
  ) {
    const jti = uuidv4();
    const accessSecret = this.configService.get<string>(
      'JWT_ACCESS_SECRET',
      'dev-access-secret-change-in-prod',
    );
    const refreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
      'dev-refresh-secret-change-in-prod',
    );

    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, email: user.email, role: user.role, sessionId, jti },
      {
        secret: accessSecret,
        expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      },
    );

    const refreshToken = await this.jwtService.signAsync(
      { sub: user.id, sessionId, tokenFamily: uuidv4() },
      {
        secret: refreshSecret,
        expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      },
    );

    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto, meta: RequestMeta = {}) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && !existing.deletedAt) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const verificationToken = crypto.randomBytes(32).toString('hex');

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        name: dto.name.trim(),
        passwordHash,
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
        emailVerified: false,
        emailVerificationToken: this.hashToken(verificationToken),
      },
    });

    await this.prisma.subscription.create({
      data: {
        userId: user.id,
        plan: SubscriptionPlan.FREE,
        status: SubscriptionStatus.ACTIVE,
        monthlyAiTokenLimit: 100000,
        monthlyAudioMinutes: 60,
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    const appUrl = this.configService.get<string>('APP_URL', 'http://localhost:3000');
    await this.mailer.sendMail(
      user.email,
      'Verify your VoiceFlow AI email',
      `<p>Welcome ${user.name}!</p><p>Verify your email: <a href="${appUrl}/verify-email?token=${verificationToken}">Verify Email</a></p>`,
    );

    const sessionId = uuidv4();
    const tokens = await this.issueTokensForSession(user, sessionId);
    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: this.hashToken(tokens.refreshToken),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        userId: user.id,
        action: 'USER_REGISTERED',
        resource: 'auth',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async login(dto: LoginDto, meta: RequestMeta = {}) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user || user.deletedAt || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Your account has been suspended');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      await this.prisma.activityLog.create({
        data: {
          userId: user.id,
          action: 'LOGIN_FAILED',
          resource: 'auth',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const sessionId = uuidv4();
    const tokens = await this.issueTokensForSession(user, sessionId);

    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: this.hashToken(tokens.refreshToken),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.prisma.activityLog.create({
      data: {
        userId: user.id,
        action: 'USER_LOGIN',
        resource: 'auth',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    return {
      user: this.sanitizeUser(updatedUser),
      ...tokens,
    };
  }

  async refreshTokens(dto: RefreshTokenDto) {
    const refreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
      'dev-refresh-secret-change-in-prod',
    );
    let payload: { sub: string; sessionId: string };
    try {
      payload = await this.jwtService.verifyAsync(dto.refreshToken, { secret: refreshSecret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sessionId },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user) {
      throw new UnauthorizedException('Session is invalid or expired');
    }

    const incomingHash = this.hashToken(dto.refreshToken);
    if (incomingHash !== session.refreshTokenHash) {
      // Refresh token reuse detected -> revoke entire session for security
      await this.prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected; session revoked');
    }

    const tokens = await this.issueTokensForSession(session.user, session.id);
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: this.hashToken(tokens.refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      user: this.sanitizeUser(session.user),
      ...tokens,
    };
  }

  async logout(userId: string, sessionId?: string, jti?: string) {
    if (sessionId) {
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (jti) {
      await this.redis.set(`revoked:jti:${jti}`, '1', 900);
    }
    await this.prisma.activityLog.create({
      data: { userId, action: 'USER_LOGOUT', resource: 'auth' },
    });
    return { message: 'Logged out successfully' };
  }

  async verifyEmail(token: string) {
    const hashed = this.hashToken(token);
    const user = await this.prisma.user.findFirst({
      where: { emailVerificationToken: hashed, deletedAt: null },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired verification token');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationToken: null },
    });
    return { message: 'Email verified successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (user && !user.deletedAt) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetToken: this.hashToken(resetToken),
          passwordResetExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      const appUrl = this.configService.get<string>('APP_URL', 'http://localhost:3000');
      await this.mailer.sendMail(
        user.email,
        'Reset your VoiceFlow AI password',
        `<p>Click here to reset your password: <a href="${appUrl}/reset-password?token=${resetToken}">Reset Password</a></p>`,
      );
    }
    return { message: 'If an account with that email exists, a password reset link has been sent' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const hashed = this.hashToken(dto.token);
    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: hashed,
        passwordResetExpiresAt: { gt: new Date() },
        deletedAt: null,
      },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordResetToken: null,
          passwordResetExpiresAt: null,
        },
      }),
      this.prisma.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Password reset successfully' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) {
      throw new BadRequestException('Password login is not enabled for this account');
    }
    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    return { message: 'Password updated successfully' };
  }

  async handleGoogleOAuthLogin(
    googleUser: { googleId: string; email: string; name: string; avatarUrl?: string },
    meta: RequestMeta = {},
  ) {
    if (!googleUser?.email) {
      throw new BadRequestException('Google profile did not include an email address');
    }

    const email = googleUser.email.toLowerCase();
    let user = await this.prisma.user.findFirst({
      where: { OR: [{ googleId: googleUser.googleId }, { email }] },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name: googleUser.name,
          googleId: googleUser.googleId,
          avatarUrl: googleUser.avatarUrl,
          emailVerified: true,
          role: UserRole.USER,
          status: UserStatus.ACTIVE,
        },
      });
    } else if (!user.googleId) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { googleId: googleUser.googleId, emailVerified: true },
      });
    }

    const sessionId = uuidv4();
    const tokens = await this.issueTokensForSession(user, sessionId);
    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: this.hashToken(tokens.refreshToken),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return { user: this.sanitizeUser(user), ...tokens };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        subscriptions: {
          where: { status: SubscriptionStatus.ACTIVE },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return {
      ...this.sanitizeUser(user),
      subscription: user.subscriptions[0] || null,
    };
  }

  async listSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId },
    });
    if (!session) {
      throw new BadRequestException('Session not found');
    }
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { message: 'Session revoked' };
  }
}
