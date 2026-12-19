import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SubscriptionPlan, SubscriptionStatus, UserRole, UserStatus } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import * as os from 'os';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export class AdminUpdateUserDto {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}

export class AdminUpdateSubscriptionDto {
  @ApiPropertyOptional({ enum: SubscriptionPlan })
  @IsOptional()
  @IsEnum(SubscriptionPlan)
  plan?: SubscriptionPlan;

  @ApiPropertyOptional({ enum: SubscriptionStatus })
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1000)
  monthlyAiTokenLimit?: number;
}

export class ModerateNoteDto {
  @ApiPropertyOptional()
  @IsBoolean()
  isModerated: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  moderationReason?: string;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getSystemOverview() {
    const [
      totalUsers,
      activeUsers,
      totalNotes,
      totalAudioFiles,
      totalReminders,
      aiTokensAgg,
      recentLogs,
      roleDistribution,
      subscriptionStats,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null, status: UserStatus.ACTIVE } }),
      this.prisma.note.count({ where: { deletedAt: null } }),
      this.prisma.audioFile.count({ where: { deletedAt: null } }),
      this.prisma.reminder.count(),
      this.prisma.user.aggregate({ _sum: { aiTokensUsed: true, storageUsedBytes: true } }),
      this.prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: { user: { select: { id: true, email: true, name: true } } },
      }),
      this.prisma.user.groupBy({ by: ['role'], _count: { id: true } }),
      this.prisma.subscription.groupBy({ by: ['plan', 'status'], _count: { id: true } }),
    ]);

    return {
      metrics: {
        totalUsers,
        activeUsers,
        totalNotes,
        totalAudioFiles,
        totalReminders,
        totalAiTokensUsed: aiTokensAgg._sum.aiTokensUsed || 0,
        totalStorageBytes: Number(aiTokensAgg._sum.storageUsedBytes || 0),
      },
      systemHealth: {
        status: 'healthy',
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        cpuLoadAvg: os.loadavg(),
        redisConnected: this.redis.isReady(),
        nodeVersion: process.version,
      },
      roleDistribution: roleDistribution.map((r) => ({ role: r.role, count: r._count.id })),
      subscriptionStats: subscriptionStats.map((s) => ({
        plan: s.plan,
        status: s.status,
        count: s._count.id,
      })),
      recentLogs,
    };
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        emailVerified: true,
        aiTokensUsed: true,
        storageUsedBytes: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { notes: true, audioFiles: true } },
        subscriptions: { take: 1, orderBy: { createdAt: 'desc' } },
      },
    });
    return users.map((u) => ({
      ...u,
      storageUsedBytes: Number(u.storageUsedBytes),
    }));
  }

  async updateUser(adminId: string, userId: string, dto: AdminUpdateUserDto) {
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.role && { role: dto.role }),
        ...(dto.status && { status: dto.status }),
      },
      select: { id: true, email: true, name: true, role: true, status: true },
    });

    await this.prisma.activityLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_USER_UPDATED',
        resource: 'user',
        resourceId: userId,
        metadata: { ...dto },
      },
    });
    return updated;
  }

  async listSubscriptions() {
    return this.prisma.subscription.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { id: true, email: true, name: true, role: true } } },
    });
  }

  async updateSubscription(adminId: string, subId: string, dto: AdminUpdateSubscriptionDto) {
    const sub = await this.prisma.subscription.findUnique({ where: { id: subId } });
    if (!sub) throw new NotFoundException('Subscription not found');

    const updated = await this.prisma.subscription.update({
      where: { id: subId },
      data: {
        ...(dto.plan && { plan: dto.plan }),
        ...(dto.status && { status: dto.status }),
        ...(dto.monthlyAiTokenLimit && { monthlyAiTokenLimit: dto.monthlyAiTokenLimit }),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_SUBSCRIPTION_UPDATED',
        resource: 'subscription',
        resourceId: subId,
      },
    });
    return updated;
  }

  async listNotesForModeration() {
    return this.prisma.note.findMany({
      where: { deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        title: true,
        category: true,
        isModerated: true,
        moderationReason: true,
        createdAt: true,
        user: { select: { id: true, email: true, name: true } },
      },
    });
  }

  async moderateNote(adminId: string, noteId: string, dto: ModerateNoteDto) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId } });
    if (!note) throw new NotFoundException('Note not found');

    const updated = await this.prisma.note.update({
      where: { id: noteId },
      data: {
        isModerated: dto.isModerated,
        moderationReason: dto.moderationReason || null,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_NOTE_MODERATED',
        resource: 'note',
        resourceId: noteId,
        metadata: { isModerated: dto.isModerated, reason: dto.moderationReason },
      },
    });
    return updated;
  }

  async getActivityLogs(limit = 100) {
    return this.prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }
}
