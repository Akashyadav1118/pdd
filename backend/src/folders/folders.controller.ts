import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { CreateFolderDto, FoldersService, UpdateFolderDto } from './folders.service';

@ApiTags('Folders')
@ApiBearerAuth()
@Controller('folders')
export class FoldersController {
  constructor(private readonly foldersService: FoldersService) {}

  @Get()
  @ApiOperation({ summary: 'List all user folders' })
  findAll(@CurrentUser('id') userId: string) {
    return this.foldersService.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a folder' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateFolderDto) {
    return this.foldersService.create(userId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a folder' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateFolderDto,
  ) {
    return this.foldersService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a folder' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.foldersService.remove(userId, id);
  }
}
