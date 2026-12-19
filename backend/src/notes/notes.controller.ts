import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser, Public } from '../common/decorators/auth.decorators';
import { CreateNoteDto, ListNotesQueryDto, ShareNoteDto, UpdateNoteDto } from './dto/note.dto';
import { NotesService } from './notes.service';

@ApiTags('Notes')
@Controller('notes')
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @ApiBearerAuth()
  @Get()
  @ApiOperation({ summary: 'List paginated notes with folder, tag, category, favorite, and archive filters' })
  findAll(@CurrentUser('id') userId: string, @Query() query: ListNotesQueryDto) {
    return this.notesService.findAll(userId, query);
  }

  @Public()
  @Get('shared/:shareToken')
  @ApiOperation({ summary: 'View a publicly shared note by share token' })
  getShared(@Param('shareToken') shareToken: string) {
    return this.notesService.getSharedByToken(shareToken);
  }

  @ApiBearerAuth()
  @Get(':id')
  @ApiOperation({ summary: 'Get a single note by ID' })
  findOne(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notesService.findOne(userId, id);
  }

  @ApiBearerAuth()
  @Post()
  @ApiOperation({ summary: 'Create a new note' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateNoteDto) {
    return this.notesService.create(userId, dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @ApiOperation({ summary: 'Update a note (content, pin, favorite, archive, folder, tags)' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateNoteDto,
  ) {
    return this.notesService.update(userId, id, dto);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete a note (move to trash)' })
  softDelete(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notesService.softDelete(userId, id);
  }

  @ApiBearerAuth()
  @Post(':id/restore')
  @ApiOperation({ summary: 'Restore a deleted note from trash' })
  restore(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notesService.restore(userId, id);
  }

  @ApiBearerAuth()
  @Delete(':id/permanent')
  @ApiOperation({ summary: 'Permanently delete a note' })
  permanentDelete(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notesService.permanentDelete(userId, id);
  }

  @ApiBearerAuth()
  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Duplicate an existing note' })
  duplicate(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notesService.duplicate(userId, id);
  }

  @ApiBearerAuth()
  @Get(':id/export')
  @ApiOperation({ summary: 'Export note as Markdown, TXT, or JSON' })
  async exportNote(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Query('format') format: 'md' | 'txt' | 'json' = 'md',
    @Res() res: Response,
  ) {
    const exported = await this.notesService.exportNote(userId, id, format);
    res.setHeader('Content-Type', `${exported.mimeType}; charset=utf-8`);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    return res.send(exported.content);
  }

  @ApiBearerAuth()
  @Post(':id/share')
  @ApiOperation({ summary: 'Create a share link or share note with another user' })
  share(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: ShareNoteDto,
  ) {
    return this.notesService.shareNote(userId, id, dto);
  }
}
