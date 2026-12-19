import { Injectable } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../prisma/prisma.service';

export class SearchNotesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: ['keyword', 'semantic', 'hybrid', 'natural'], default: 'hybrid' })
  @IsOptional()
  @IsIn(['keyword', 'semantic', 'hybrid', 'natural'])
  mode?: 'keyword' | 'semantic' | 'hybrid' | 'natural' = 'hybrid';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tag?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  isFavorite?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  isArchived?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
  ) {}

  private parseNaturalLanguageFilters(query: string) {
    const lower = query.toLowerCase();
    const extracted: {
      isFavorite?: boolean;
      isArchived?: boolean;
      dateFrom?: Date;
      cleanQuery: string;
    } = { cleanQuery: query };

    if (/\b(favorite|starred)\b/.test(lower)) extracted.isFavorite = true;
    if (/\barchived\b/.test(lower)) extracted.isArchived = true;
    if (/\btoday\b/.test(lower)) {
      const now = new Date();
      extracted.dateFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (/\bthis week|last 7 days\b/.test(lower)) {
      extracted.dateFrom = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    }

    extracted.cleanQuery = query
      .replace(/\b(find|show|search|my|notes|about|from|today|this week|favorite|starred|archived)\b/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    return extracted;
  }

  async search(userId: string, dto: SearchNotesDto) {
    const rawQuery = dto.q?.trim() || '';
    const nlParsed = dto.mode === 'natural' && rawQuery
      ? this.parseNaturalLanguageFilters(rawQuery)
      : { cleanQuery: rawQuery };

    const effectiveQuery = nlParsed.cleanQuery || rawQuery;
    const isFavorite = dto.isFavorite ?? nlParsed.isFavorite;
    const isArchived = dto.isArchived ?? nlParsed.isArchived ?? false;
    const dateFrom = dto.dateFrom ? new Date(dto.dateFrom) : nlParsed.dateFrom;
    const dateTo = dto.dateTo ? new Date(dto.dateTo) : undefined;

    const baseWhere: any = {
      userId,
      deletedAt: null,
      isArchived,
      ...(dto.folderId && { folderId: dto.folderId }),
      ...(dto.category && { category: dto.category }),
      ...(isFavorite !== undefined && { isFavorite }),
      ...(dto.tag && { tags: { some: { tag: { name: dto.tag.toLowerCase() } } } }),
      ...((dateFrom || dateTo) && {
        createdAt: {
          ...(dateFrom && { gte: dateFrom }),
          ...(dateTo && { lte: dateTo }),
        },
      }),
    };

    const candidates = await this.prisma.note.findMany({
      where:
        dto.mode === 'keyword' && effectiveQuery
          ? {
              ...baseWhere,
              OR: [
                { title: { contains: effectiveQuery, mode: 'insensitive' } },
                { content: { contains: effectiveQuery, mode: 'insensitive' } },
                { shortSummary: { contains: effectiveQuery, mode: 'insensitive' } },
                { tags: { some: { tag: { name: { contains: effectiveQuery, mode: 'insensitive' } } } } },
              ],
            }
          : baseWhere,
      include: {
        folder: { select: { id: true, name: true, color: true } },
        tags: { include: { tag: true } },
      },
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
      take: 200,
    });

    const queryEmbedding =
      effectiveQuery && dto.mode !== 'keyword'
        ? await this.aiService.generateEmbedding(effectiveQuery)
        : null;

    const scored = candidates
      .map((note) => {
        let keywordScore = 0;
        let semanticScore = 0;
        if (effectiveQuery) {
          const qLower = effectiveQuery.toLowerCase();
          if (note.title.toLowerCase().includes(qLower)) keywordScore += 0.6;
          if (note.content.toLowerCase().includes(qLower)) keywordScore += 0.3;
          if (note.tags.some((nt) => nt.tag.name.toLowerCase().includes(qLower))) keywordScore += 0.25;

          if (queryEmbedding) {
            const noteVec = Array.isArray(note.embedding)
              ? (note.embedding as number[])
              : this.aiService.localEmbedding(`${note.title} ${note.content}`);
            semanticScore = this.aiService.cosineSimilarity(queryEmbedding, noteVec);
          }
        }
        const totalScore = effectiveQuery ? keywordScore * 0.55 + semanticScore * 0.45 : 1;
        return {
          ...note,
          tags: note.tags.map((nt) => nt.tag),
          relevanceScore: Number(totalScore.toFixed(4)),
          semanticScore: Number(semanticScore.toFixed(4)),
        };
      })
      .filter((item) => {
        if (!effectiveQuery) return true;
        if (dto.mode === 'keyword') return item.relevanceScore > 0;
        return item.relevanceScore > 0.05;
      })
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    const page = dto.page || 1;
    const limit = dto.limit || 20;
    const start = (page - 1) * limit;

    return {
      query: rawQuery,
      mode: dto.mode,
      items: scored.slice(start, start + limit),
      meta: {
        total: scored.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(scored.length / limit)),
      },
    };
  }
}
