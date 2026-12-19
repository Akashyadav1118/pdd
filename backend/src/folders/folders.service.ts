import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

export class CreateFolderDto {
  @ApiProperty({ example: 'Sprint Planning' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(250)
  description?: string;

  @ApiPropertyOptional({ example: '#6366f1' })
  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  color?: string;

  @ApiPropertyOptional({ example: 'folder' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  icon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string;
}

export class UpdateFolderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(250)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  icon?: string;
}

@Injectable()
export class FoldersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string) {
    return this.prisma.folder.findMany({
      where: { userId, deletedAt: null },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { notes: { where: { deletedAt: null } } } },
      },
    });
  }

  async create(userId: string, dto: CreateFolderDto) {
    const name = dto.name.trim();
    const existing = await this.prisma.folder.findFirst({
      where: { userId, name, deletedAt: null },
    });
    if (existing) {
      throw new ConflictException('A folder with this name already exists');
    }

    if (dto.parentId) {
      const parent = await this.prisma.folder.findFirst({
        where: { id: dto.parentId, userId, deletedAt: null },
      });
      if (!parent) {
        throw new BadRequestException('Parent folder not found');
      }
    }

    return this.prisma.folder.create({
      data: {
        userId,
        name,
        description: dto.description?.trim(),
        color: dto.color || '#6366f1',
        icon: dto.icon || 'folder',
        parentId: dto.parentId,
      },
      include: { _count: { select: { notes: true } } },
    });
  }

  async update(userId: string, id: string, dto: UpdateFolderDto) {
    const folder = await this.prisma.folder.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!folder) throw new NotFoundException('Folder not found');

    return this.prisma.folder.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
        ...(dto.color !== undefined && { color: dto.color }),
        ...(dto.icon !== undefined && { icon: dto.icon }),
      },
      include: { _count: { select: { notes: true } } },
    });
  }

  async remove(userId: string, id: string) {
    const folder = await this.prisma.folder.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!folder) throw new NotFoundException('Folder not found');

    await this.prisma.$transaction([
      this.prisma.note.updateMany({
        where: { folderId: id, userId },
        data: { folderId: null },
      }),
      this.prisma.folder.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
    ]);

    return { message: 'Folder deleted successfully' };
  }
}
