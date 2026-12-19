import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import {
  AdminService,
  AdminUpdateSubscriptionDto,
  AdminUpdateUserDto,
  ModerateNoteDto,
} from './admin.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get system health, AI usage, and platform analytics (Admin only)' })
  getOverview() {
    return this.adminService.getSystemOverview();
  }

  @Get('users')
  @ApiOperation({ summary: 'List all platform users (Admin only)' })
  listUsers() {
    return this.adminService.listUsers();
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user role or account status (Admin only)' })
  updateUser(
    @CurrentUser('id') adminId: string,
    @Param('id') userId: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.adminService.updateUser(adminId, userId, dto);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'List all subscriptions (Admin only)' })
  listSubscriptions() {
    return this.adminService.listSubscriptions();
  }

  @Patch('subscriptions/:id')
  @ApiOperation({ summary: 'Update subscription plan/limits (Admin only)' })
  updateSubscription(
    @CurrentUser('id') adminId: string,
    @Param('id') id: string,
    @Body() dto: AdminUpdateSubscriptionDto,
  ) {
    return this.adminService.updateSubscription(adminId, id, dto);
  }

  @Get('moderation/notes')
  @ApiOperation({ summary: 'List notes for moderation review (Admin only)' })
  listModerationNotes() {
    return this.adminService.listNotesForModeration();
  }

  @Patch('moderation/notes/:id')
  @ApiOperation({ summary: 'Flag or clear a note during content moderation (Admin only)' })
  moderateNote(
    @CurrentUser('id') adminId: string,
    @Param('id') id: string,
    @Body() dto: ModerateNoteDto,
  ) {
    return this.adminService.moderateNote(adminId, id, dto);
  }

  @Get('logs')
  @ApiOperation({ summary: 'View platform audit & activity logs (Admin only)' })
  getLogs(@Query('limit') limit?: string) {
    return this.adminService.getActivityLogs(limit ? Number(limit) : 100);
  }
}
