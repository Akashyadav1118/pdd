import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReminderStatus } from '@prisma/client';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { CreateReminderDto, RemindersService, UpdateReminderDto } from './reminders.service';

@ApiTags('Reminders')
@ApiBearerAuth()
@Controller('reminders')
export class RemindersController {
  constructor(private readonly remindersService: RemindersService) {}

  @Get()
  @ApiOperation({ summary: 'List reminders optionally filtered by status' })
  findAll(@CurrentUser('id') userId: string, @Query('status') status?: ReminderStatus) {
    return this.remindersService.findAll(userId, status);
  }

  @Post()
  @ApiOperation({ summary: 'Create a one-time or recurring reminder' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateReminderDto) {
    return this.remindersService.create(userId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update or complete a reminder' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReminderDto,
  ) {
    return this.remindersService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a reminder' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.remindersService.remove(userId, id);
  }
}
