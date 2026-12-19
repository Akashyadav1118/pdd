import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

export class CreateTagDto {
  @ApiProperty({ example: 'architecture' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name: string;

  @ApiPropertyOptional({ example: '#8b5cf6' })
  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  color?: string;
}

export class UpdateTagDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  color?: string;
}

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string) {
    return this.prisma.tag.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { notes: true } } },
    });
  }

  async create(userId: string, dto: CreateTagDto) {
    const normalizedName = dto.name.trim().toLowerCase().replace(/^#/, '');
    const existing = await this.prisma.tag.findUnique({
      where: { userId_name: { userId, name: normalizedName } },
    });
    if (existing) {
      throw new ConflictException('Tag already exists');
    }
    return this.prisma.tag.create({
      data: {
        userId,
        name: normalizedName,
        color: dto.color || '#8b5cf6',
      },
      include: { _count: { select: { notes: true } } },
    });
  }

  async update(userId: string, id: string, dto: UpdateTagDto) {
    const tag = await this.prisma.tag.findFirst({ where: { id, userId } });
    if (!tag) throw new NotFoundException('Tag not found');

    return this.prisma.tag.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim().toLowerCase().replace(/^#/, '') }),
        ...(dto.color !== undefined && { color: dto.color }),
      },
      include: { _count: { select: { notes: true } } },
    });
  }

  async remove(userId: string, id: string) {
    const tag = await this.prisma.tag.findFirst({ where: { id, userId } });
    if (!tag) throw new NotFoundException('Tag not found');
    await this.prisma.tag.delete({ where: { id } });
    return { message: 'Tag deleted successfully' };
  }
}
