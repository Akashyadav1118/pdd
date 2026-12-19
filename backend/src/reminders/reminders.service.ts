import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationType, ReminderFrequency, ReminderStatus } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { MailerService } from '../common/services/mailer.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export class CreateReminderDto {
  @ApiProperty({ example: 'Review weekly voice notes' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ example: '2026-12-15T09:00:00.000Z' })
  @IsDateString()
  dueAt: string;

  @ApiPropertyOptional({ enum: ReminderFrequency, default: ReminderFrequency.ONCE })
  @IsOptional()
  @IsEnum(ReminderFrequency)
  frequency?: ReminderFrequency = ReminderFrequency.ONCE;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  noteId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  emailAlert?: boolean = true;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  inAppAlert?: boolean = true;
}

export class UpdateReminderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @ApiPropertyOptional({ enum: ReminderFrequency })
  @IsOptional()
  @IsEnum(ReminderFrequency)
  frequency?: ReminderFrequency;

  @ApiPropertyOptional({ enum: ReminderStatus })
  @IsOptional()
  @IsEnum(ReminderStatus)
  status?: ReminderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  emailAlert?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  inAppAlert?: boolean;
}

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mailer: MailerService,
  ) {}

  async findAll(userId: string, status?: ReminderStatus) {
    return this.prisma.reminder.findMany({
      where: { userId, ...(status && { status }) },
      include: { note: { select: { id: true, title: true } } },
      orderBy: { dueAt: 'asc' },
    });
  }

  async create(userId: string, dto: CreateReminderDto) {
    const reminder = await this.prisma.reminder.create({
      data: {
        userId,
        noteId: dto.noteId || null,
        title: dto.title.trim(),
        description: dto.description?.trim(),
        dueAt: new Date(dto.dueAt),
        frequency: dto.frequency || ReminderFrequency.ONCE,
        emailAlert: dto.emailAlert ?? true,
        inAppAlert: dto.inAppAlert ?? true,
      },
      include: { note: { select: { id: true, title: true } } },
    });

    await this.prisma.activityLog.create({
      data: { userId, action: 'REMINDER_CREATED', resource: 'reminder', resourceId: reminder.id },
    });
    return reminder;
  }

  async update(userId: string, id: string, dto: UpdateReminderDto) {
    const existing = await this.prisma.reminder.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Reminder not found');

    return this.prisma.reminder.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
        ...(dto.dueAt !== undefined && { dueAt: new Date(dto.dueAt) }),
        ...(dto.frequency !== undefined && { frequency: dto.frequency }),
        ...(dto.status !== undefined && {
          status: dto.status,
          completedAt: dto.status === ReminderStatus.COMPLETED ? new Date() : null,
        }),
        ...(dto.emailAlert !== undefined && { emailAlert: dto.emailAlert }),
        ...(dto.inAppAlert !== undefined && { inAppAlert: dto.inAppAlert }),
      },
      include: { note: { select: { id: true, title: true } } },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.reminder.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Reminder not found');
    await this.prisma.reminder.delete({ where: { id } });
    return { message: 'Reminder deleted successfully' };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processDueReminders() {
    if (process.env.NODE_ENV === 'test' || process.env.SKIP_DB_CONNECT === 'true') return;

    try {
      const now = new Date();
      const due = await this.prisma.reminder.findMany({
        where: { status: ReminderStatus.PENDING, dueAt: { lte: now } },
        include: { user: { select: { id: true, email: true, name: true } } },
        take: 50,
      });

      for (const rem of due) {
        if (rem.inAppAlert) {
          await this.notifications.createAndPush({
            userId: rem.userId,
            type: NotificationType.REMINDER,
            title: `Reminder: ${rem.title}`,
            message: rem.description || `Your scheduled reminder "${rem.title}" is due now.`,
            metadata: { reminderId: rem.id, noteId: rem.noteId },
          });
        }

        if (rem.emailAlert && rem.user?.email) {
          await this.mailer.sendMail(
            rem.user.email,
            `VoiceFlow Reminder: ${rem.title}`,
            `<p>Hi ${rem.user.name},</p><p>Reminder due: <strong>${rem.title}</strong></p><p>${rem.description || ''}</p>`,
          );
        }

        const nextDue = this.computeNextDueDate(rem.dueAt, rem.frequency);
        if (nextDue) {
          await this.prisma.reminder.update({
            where: { id: rem.id },
            data: { dueAt: nextDue, lastSentAt: now },
          });
        } else {
          await this.prisma.reminder.update({
            where: { id: rem.id },
            data: { status: ReminderStatus.SENT, lastSentAt: now },
          });
        }
      }
    } catch (err) {
      this.logger.warn(`Reminder scheduler cycle skipped: ${(err as Error).message}`);
    }
  }

  private computeNextDueDate(current: Date, freq: ReminderFrequency): Date | null {
    if (freq === ReminderFrequency.ONCE) return null;
    const next = new Date(current);
    if (freq === ReminderFrequency.DAILY) next.setDate(next.getDate() + 1);
    if (freq === ReminderFrequency.WEEKLY) next.setDate(next.getDate() + 7);
    if (freq === ReminderFrequency.MONTHLY) next.setMonth(next.getMonth() + 1);
    return next;
  }
}
