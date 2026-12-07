import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ReportStatus, Role, UploadStatus, UploadType } from '@prisma/client';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('reports')
  getReportedContentQueue(
    @Query('status') status?: ReportStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.adminService.getReportedContentQueue(
      status,
      Number(page || 1),
      Number(limit || 15),
    );
  }

  @Post('uploads/:uploadId/resolve-reports')
  resolveUploadReports(
    @Param('uploadId') uploadId: string,
    @Body()
    body: {
      action: 'REMOVE_CONTENT' | 'DISMISS_REPORTS';
      suspendUploader?: boolean;
      reason?: string;
    },
  ) {
    return this.adminService.resolveUploadReports(
      uploadId,
      body.action,
      Boolean(body.suspendUploader),
      body.reason,
    );
  }

  @Get('users')
  listUsers(
    @Query('search') search?: string,
    @Query('role') role?: Role,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.adminService.listUsers(search, role, Number(page || 1), Number(limit || 15));
  }

  @Patch('users/:id')
  updateUserModeration(
    @Param('id') targetUserId: string,
    @CurrentUser('id') adminId: string,
    @Body()
    body: {
      role?: Role;
      isBanned?: boolean;
      isUploadSuspended?: boolean;
    },
  ) {
    return this.adminService.updateUserModeration(targetUserId, adminId, body);
  }

  @Get('uploads')
  listAllUploads(
    @Query('search') search?: string,
    @Query('status') status?: UploadStatus,
    @Query('type') type?: UploadType,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.adminService.listAllUploads(
      search,
      status,
      type,
      Number(page || 1),
      Number(limit || 15),
    );
  }

  @Patch('uploads/:id/status')
  setUploadStatus(
    @Param('id') uploadId: string,
    @Body() body: { status: UploadStatus; reason?: string },
  ) {
    return this.adminService.setUploadStatus(uploadId, body.status, body.reason);
  }
}
