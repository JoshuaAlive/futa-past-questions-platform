import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequestStatus, Role } from '@prisma/client';
import { ClassRepService } from './class-rep.service';
import {
  CreateClassRepRequestDto,
  ReviewClassRepRequestDto,
  RevokeClassRepDto,
} from './dto/class-rep.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('class-rep')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClassRepController {
  constructor(private readonly classRepService: ClassRepService) {}

  @Post('requests')
  @UseInterceptors(FileInterceptor('proof'))
  submitRequest(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateClassRepRequestDto,
    @UploadedFile() proof?: Express.Multer.File,
  ) {
    return this.classRepService.submitRequest(userId, dto, proof);
  }

  @Get('requests/me')
  getMyRequests(@CurrentUser('id') userId: string) {
    return this.classRepService.getMyRequests(userId);
  }

  @Get('requests')
  @Roles(Role.ADMIN)
  listRequestsForAdmin(
    @Query('status') status?: RequestStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.classRepService.listRequestsForAdmin(
      status,
      Number(page || 1),
      Number(limit || 15),
    );
  }

  @Patch('requests/:id/review')
  @Roles(Role.ADMIN)
  reviewRequest(
    @Param('id') requestId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: ReviewClassRepRequestDto,
  ) {
    return this.classRepService.reviewRequest(requestId, adminId, dto);
  }

  @Patch('users/:userId/revoke')
  @Roles(Role.ADMIN)
  revokeClassRep(
    @Param('userId') targetUserId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: RevokeClassRepDto,
  ) {
    return this.classRepService.revokeClassRepStatus(targetUserId, adminId, dto);
  }
}
