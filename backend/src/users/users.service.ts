import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        role: true,
        status: true,
        emailVerified: true,
        preferredTheme: true,
        preferredTtsVoice: true,
        preferredTtsSpeed: true,
        aiTokensUsed: true,
        storageUsedBytes: true,
        storageQuotaBytes: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');

    return {
      ...user,
      storageUsedBytes: Number(user.storageUsedBytes),
      storageQuotaBytes: Number(user.storageQuotaBytes),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl }),
        ...(dto.preferredTheme !== undefined && { preferredTheme: dto.preferredTheme }),
        ...(dto.preferredTtsVoice !== undefined && { preferredTtsVoice: dto.preferredTtsVoice }),
        ...(dto.preferredTtsSpeed !== undefined && { preferredTtsSpeed: dto.preferredTtsSpeed }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        role: true,
        preferredTheme: true,
        preferredTtsVoice: true,
        preferredTtsSpeed: true,
      },
    });

    await this.prisma.activityLog.create({
      data: { userId, action: 'PROFILE_UPDATED', resource: 'user', resourceId: userId },
    });

    return user;
  }

  async getDashboardStats(userId: string) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);

    const [
      user,
      totalNotes,
      notesToday,
      pinnedCount,
      favoriteCount,
      archivedCount,
      voiceNotesCount,
      pendingReminders,
      unreadNotifications,
      recentNotes,
      notesLast30Days,
      audioFiles,
      upcomingReminders,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { aiTokensUsed: true, storageUsedBytes: true, storageQuotaBytes: true },
      }),
      this.prisma.note.count({ where: { userId, deletedAt: null } }),
      this.prisma.note.count({ where: { userId, deletedAt: null, createdAt: { gte: startOfToday } } }),
      this.prisma.note.count({ where: { userId, deletedAt: null, isPinned: true } }),
      this.prisma.note.count({ where: { userId, deletedAt: null, isFavorite: true } }),
      this.prisma.note.count({ where: { userId, deletedAt: null, isArchived: true } }),
      this.prisma.note.count({ where: { userId, deletedAt: null, sourceType: 'VOICE' } }),
      this.prisma.reminder.count({ where: { userId, status: 'PENDING' } }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.note.findMany({
        where: { userId, deletedAt: null },
        orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
        take: 5,
        include: {
          folder: { select: { id: true, name: true, color: true } },
          tags: { include: { tag: true } },
        },
      }),
      this.prisma.note.findMany({
        where: { userId, deletedAt: null, createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true, category: true, sourceType: true },
      }),
      this.prisma.audioFile.findMany({
        where: { userId, deletedAt: null, createdAt: { gte: sevenDaysAgo } },
        select: { createdAt: true, durationSeconds: true, sizeBytes: true },
      }),
      this.prisma.reminder.findMany({
        where: { userId, status: 'PENDING' },
        orderBy: { dueAt: 'asc' },
        take: 5,
      }),
    ]);

    const weeklyMap = new Map<string, { date: string; notes: number; recordings: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      weeklyMap.set(key, { date: key, notes: 0, recordings: 0 });
    }
    for (const n of notesLast30Days) {
      const key = n.createdAt.toISOString().slice(0, 10);
      const slot = weeklyMap.get(key);
      if (slot) {
        slot.notes += 1;
        if (n.sourceType === 'VOICE') slot.recordings += 1;
      }
    }

    const monthlyMap = new Map<string, number>();
    const categoryMap = new Map<string, number>();
    for (const n of notesLast30Days) {
      const key = n.createdAt.toISOString().slice(0, 10);
      monthlyMap.set(key, (monthlyMap.get(key) || 0) + 1);
      categoryMap.set(n.category || 'General', (categoryMap.get(n.category || 'General') || 0) + 1);
    }

    const totalAudioMinutes = audioFiles.reduce((acc, a) => acc + a.durationSeconds / 60, 0);

    return {
      overview: {
        totalNotes,
        notesToday,
        pinnedCount,
        favoriteCount,
        archivedCount,
        voiceNotesCount,
        pendingReminders,
        unreadNotifications,
        aiTokensUsed: user?.aiTokensUsed || 0,
        storageUsedBytes: Number(user?.storageUsedBytes || 0),
        storageQuotaBytes: Number(user?.storageQuotaBytes || 1073741824),
        recordingMinutesLast7Days: Number(totalAudioMinutes.toFixed(1)),
      },
      weeklyActivity: Array.from(weeklyMap.values()),
      monthlyActivity: Array.from(monthlyMap.entries()).map(([date, count]) => ({ date, count })),
      categoryAnalytics: Array.from(categoryMap.entries()).map(([category, count]) => ({
        category,
        count,
      })),
      recentNotes: recentNotes.map((n) => ({
        ...n,
        tags: n.tags.map((nt) => nt.tag),
      })),
      upcomingReminders,
    };
  }
}
