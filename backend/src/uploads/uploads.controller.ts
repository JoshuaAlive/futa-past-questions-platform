import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { UploadsService } from './uploads.service';
import { CreateUploadDto, ReportUploadDto, UpdateUploadMetadataDto } from './dto/upload.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('uploads')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  /**
   * FR-20: Ordinary students cannot access upload endpoints (enforced by API RolesGuard)
   */
  @Post()
  @Roles(Role.CLASS_REP, Role.ADMIN)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @UseInterceptors(FilesInterceptor('files', 15))
  createUpload(
    @CurrentUser() user: any,
    @Body() dto: CreateUploadDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Ip() ip: string,
  ) {
    return this.uploadsService.createUpload(user, dto, files, ip);
  }

  @Get('mine')
  @Roles(Role.CLASS_REP, Role.ADMIN)
  getMyUploads(
    @CurrentUser('id') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.uploadsService.getMyUploads(userId, Number(page || 1), Number(limit || 15));
  }

  @Patch(':id')
  @Roles(Role.CLASS_REP, Role.ADMIN)
  updateMetadata(
    @Param('id') uploadId: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateUploadMetadataDto,
  ) {
    return this.uploadsService.updateOwnUploadMetadata(uploadId, user, dto);
  }

  @Delete(':id')
  @Roles(Role.CLASS_REP, Role.ADMIN)
  deleteOwnUpload(@Param('id') uploadId: string, @CurrentUser() user: any) {
    return this.uploadsService.deleteOwnUpload(uploadId, user);
  }

  @Post(':id/preview')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  recordPreview(@Param('id') uploadId: string) {
    return this.uploadsService.recordPreview(uploadId);
  }

  @Post(':id/download')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  recordDownload(@Param('id') uploadId: string, @CurrentUser('id') userId: string) {
    return this.uploadsService.recordDownload(uploadId, userId);
  }

  @Post(':id/report')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  reportUpload(
    @Param('id') uploadId: string,
    @CurrentUser('id') reporterId: string,
    @Body() dto: ReportUploadDto,
  ) {
    return this.uploadsService.reportUpload(uploadId, reporterId, dto);
  }
}
