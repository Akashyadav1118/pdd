import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNoteDto, ListNotesQueryDto, ShareNoteDto, UpdateNoteDto } from './dto/note.dto';

@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
  ) {}

  private formatNote(note: any) {
    return {
      ...note,
      tags: Array.isArray(note.tags) ? note.tags.map((nt: any) => nt.tag || nt) : [],
    };
  }

  private async syncTags(userId: string, noteId: string, tagNames: string[]) {
    await this.prisma.noteTag.deleteMany({ where: { noteId } });
    const unique = Array.from(
      new Set(
        tagNames
          .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
          .filter(Boolean),
      ),
    ).slice(0, 15);

    for (const name of unique) {
      const tag = await this.prisma.tag.upsert({
        where: { userId_name: { userId, name } },
        update: {},
        create: { userId, name, color: '#8b5cf6' },
      });
      await this.prisma.noteTag.create({
        data: { noteId, tagId: tag.id },
      });
    }
  }

  async findAll(userId: string, query: ListNotesQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 12;
    const skip = (page - 1) * limit;

    const where: any = {
      userId,
      deletedAt: query.includeDeleted ? { not: null } : null,
      ...(query.folderId && { folderId: query.folderId }),
      ...(query.category && { category: query.category }),
      ...(query.isFavorite !== undefined && { isFavorite: query.isFavorite }),
      ...(query.isPinned !== undefined && { isPinned: query.isPinned }),
      ...(query.isArchived !== undefined
        ? { isArchived: query.isArchived }
        : query.includeDeleted
        ? {}
        : { isArchived: false }),
      ...(query.tag && {
        tags: { some: { tag: { name: query.tag.toLowerCase() } } },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.note.findMany({
        where,
        orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: limit,
        include: {
          folder: { select: { id: true, name: true, color: true } },
          tags: { include: { tag: true } },
          audioFiles: {
            select: {
              id: true,
              originalName: true,
              durationSeconds: true,
              format: true,
              processingStatus: true,
              storageUrl: true,
            },
          },
        },
      }),
      this.prisma.note.count({ where }),
    ]);

    return {
      items: items.map((n) => this.formatNote(n)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findOne(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, userId },
      include: {
        folder: true,
        tags: { include: { tag: true } },
        audioFiles: true,
        reminders: true,
        sharedNotes: {
          select: {
            id: true,
            shareToken: true,
            sharedWithEmail: true,
            permission: true,
            isPublicLink: true,
            expiresAt: true,
            createdAt: true,
          },
        },
      },
    });
    if (!note) throw new NotFoundException('Note not found');
    return this.formatNote(note);
  }

  async create(userId: string, dto: CreateNoteDto) {
    if (dto.folderId) {
      const folder = await this.prisma.folder.findFirst({
        where: { id: dto.folderId, userId, deletedAt: null },
      });
      if (!folder) throw new BadRequestException('Target folder not found');
    }

    const wordCount = dto.content.trim().split(/\s+/).filter(Boolean).length;
    const embedding = await this.aiService.generateEmbedding(`${dto.title} ${dto.content}`);

    const note = await this.prisma.note.create({
      data: {
        userId,
        folderId: dto.folderId || null,
        title: dto.title.trim(),
        content: dto.content.trim(),
        category: dto.category || 'General',
        isPinned: dto.isPinned ?? false,
        isFavorite: dto.isFavorite ?? false,
        sourceType: dto.sourceType || 'TEXT',
        wordCount,
        embedding,
      },
    });

    if (dto.tags?.length) {
      await this.syncTags(userId, note.id, dto.tags);
    }

    if (dto.autoAnalyze) {
      await this.aiService.processAndSaveNote(userId, note.id, dto.content);
    }

    await this.prisma.activityLog.create({
      data: { userId, action: 'NOTE_CREATED', resource: 'note', resourceId: note.id },
    });

    return this.findOne(userId, note.id);
  }

  async update(userId: string, id: string, dto: UpdateNoteDto) {
    const existing = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Note not found');

    if (dto.folderId) {
      const folder = await this.prisma.folder.findFirst({
        where: { id: dto.folderId, userId, deletedAt: null },
      });
      if (!folder) throw new BadRequestException('Target folder not found');
    }

    const nextTitle = dto.title !== undefined ? dto.title.trim() : existing.title;
    const nextContent = dto.content !== undefined ? dto.content.trim() : existing.content;
    const wordCount = nextContent.split(/\s+/).filter(Boolean).length;

    const updateData: any = {
      ...(dto.title !== undefined && { title: nextTitle }),
      ...(dto.content !== undefined && { content: nextContent, wordCount }),
      ...(dto.folderId !== undefined && { folderId: dto.folderId }),
      ...(dto.category !== undefined && { category: dto.category }),
      ...(dto.isPinned !== undefined && { isPinned: dto.isPinned }),
      ...(dto.isFavorite !== undefined && { isFavorite: dto.isFavorite }),
      ...(dto.isArchived !== undefined && { isArchived: dto.isArchived }),
      ...(dto.actionItems !== undefined && { actionItems: dto.actionItems }),
    };

    if (dto.title !== undefined || dto.content !== undefined) {
      updateData.embedding = await this.aiService.generateEmbedding(`${nextTitle} ${nextContent}`);
    }

    await this.prisma.note.update({ where: { id }, data: updateData });

    if (dto.tags !== undefined) {
      await this.syncTags(userId, id, dto.tags);
    }

    await this.prisma.activityLog.create({
      data: { userId, action: 'NOTE_UPDATED', resource: 'note', resourceId: id },
    });

    return this.findOne(userId, id);
  }

  async softDelete(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!note) throw new NotFoundException('Note not found');

    await this.prisma.note.update({
      where: { id },
      data: { deletedAt: new Date(), isPinned: false },
    });

    await this.prisma.activityLog.create({
      data: { userId, action: 'NOTE_DELETED', resource: 'note', resourceId: id },
    });

    return { message: 'Note moved to trash' };
  }

  async restore(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: { not: null } },
    });
    if (!note) throw new NotFoundException('Deleted note not found');

    await this.prisma.note.update({
      where: { id },
      data: { deletedAt: null },
    });

    await this.prisma.activityLog.create({
      data: { userId, action: 'NOTE_RESTORED', resource: 'note', resourceId: id },
    });

    return this.findOne(userId, id);
  }

  async permanentDelete(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({ where: { id, userId } });
    if (!note) throw new NotFoundException('Note not found');
    await this.prisma.note.delete({ where: { id } });
    return { message: 'Note permanently deleted' };
  }

  async duplicate(userId: string, id: string) {
    const source = await this.findOne(userId, id);
    return this.create(userId, {
      title: `${source.title} (Copy)`,
      content: source.content,
      folderId: source.folderId || undefined,
      category: source.category,
      tags: source.tags.map((t: any) => t.name),
      sourceType: source.sourceType as any,
    });
  }

  async exportNote(userId: string, id: string, format: 'md' | 'txt' | 'json' = 'md') {
    const note = await this.findOne(userId, id);
    const safeFilename = note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || 'note';

    if (format === 'json') {
      return {
        filename: `${safeFilename}.json`,
        mimeType: 'application/json',
        content: JSON.stringify(note, null, 2),
      };
    }

    if (format === 'txt') {
      const txt = [
        note.title,
        '='.repeat(note.title.length),
        `Category: ${note.category}`,
        `Created: ${new Date(note.createdAt).toISOString()}`,
        '',
        note.content,
        note.shortSummary ? `\nSummary:\n${note.shortSummary}` : '',
        Array.isArray(note.keyPoints) && note.keyPoints.length
          ? `\nKey Points:\n${note.keyPoints.map((k: string) => `- ${k}`).join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');
      return { filename: `${safeFilename}.txt`, mimeType: 'text/plain', content: txt };
    }

    const md = [
      `# ${note.title}`,
      '',
      `- **Category:** ${note.category}`,
      `- **Tags:** ${note.tags.map((t: any) => `#${t.name}`).join(', ') || 'None'}`,
      `- **Updated:** ${new Date(note.updatedAt).toISOString()}`,
      '',
      '## Content',
      note.content,
      note.shortSummary ? `\n## AI Summary\n${note.shortSummary}` : '',
      Array.isArray(note.keyPoints) && note.keyPoints.length
        ? `\n## Key Points\n${note.keyPoints.map((k: string) => `- ${k}`).join('\n')}`
        : '',
      Array.isArray(note.actionItems) && note.actionItems.length
        ? `\n## Action Items\n${note.actionItems
            .map((a: any) => `- [${a.completed ? 'x' : ' '}] ${a.text}`)
            .join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    return { filename: `${safeFilename}.md`, mimeType: 'text/markdown', content: md };
  }

  async shareNote(userId: string, id: string, dto: ShareNoteDto) {
    const note = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!note) throw new NotFoundException('Note not found');

    let sharedWithId: string | undefined;
    if (dto.sharedWithEmail) {
      const recipient = await this.prisma.user.findUnique({
        where: { email: dto.sharedWithEmail.toLowerCase() },
        select: { id: true },
      });
      sharedWithId = recipient?.id;
    }

    const shareToken = crypto.randomBytes(24).toString('hex');
    const share = await this.prisma.sharedNote.create({
      data: {
        noteId: id,
        ownerId: userId,
        sharedWithId,
        sharedWithEmail: dto.sharedWithEmail?.toLowerCase(),
        shareToken,
        permission: dto.permission || 'VIEW',
        isPublicLink: dto.isPublicLink ?? true,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });

    if (sharedWithId) {
      await this.prisma.notification.create({
        data: {
          userId: sharedWithId,
          type: 'SHARE',
          title: 'Note Shared With You',
          message: `A note titled "${note.title}" has been shared with you.`,
          metadata: { noteId: note.id, shareToken },
        },
      });
    }

    return share;
  }

  async getSharedByToken(shareToken: string) {
    const shared = await this.prisma.sharedNote.findUnique({
      where: { shareToken },
      include: {
        owner: { select: { name: true } },
        note: {
          include: {
            tags: { include: { tag: true } },
            folder: { select: { name: true, color: true } },
          },
        },
      },
    });
    if (!shared || !shared.note || shared.note.deletedAt) {
      throw new NotFoundException('Shared note not found');
    }
    if (shared.expiresAt && shared.expiresAt < new Date()) {
      throw new NotFoundException('Shared link has expired');
    }
    return {
      permission: shared.permission,
      ownerName: shared.owner.name,
      note: this.formatNote(shared.note),
    };
  }
}
