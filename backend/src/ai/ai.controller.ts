import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('status')
  @UseGuards(JwtAuthGuard)
  getStatus() {
    return this.aiService.getStatus();
  }

  @Get('uploads/:uploadId/artifact')
  @UseGuards(JwtAuthGuard)
  getUploadArtifact(@Param('uploadId') uploadId: string) {
    return this.aiService.getUploadArtifact(uploadId);
  }

  @Get('courses/:courseId/repeated-topics')
  @UseGuards(JwtAuthGuard)
  getCourseRepeatedTopics(@Param('courseId') courseId: string) {
    return this.aiService.getCourseRepeatedTopics(courseId);
  }

  @Post('uploads/:uploadId/questions/:questionNumber/explain')
  @UseGuards(JwtAuthGuard)
  explainQuestion(
    @Param('uploadId') uploadId: string,
    @Param('questionNumber') questionNumber: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.aiService.explainQuestion(uploadId, questionNumber, userId);
  }

  @Post('explanations/:id/flag')
  @UseGuards(JwtAuthGuard)
  flagExplanation(@Param('id') explanationId: string) {
    return this.aiService.flagExplanation(explanationId);
  }

  @Post('admin/explanations/:id/regenerate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  regenerateExplanation(@Param('id') explanationId: string) {
    return this.aiService.adminRegenerateExplanation(explanationId);
  }

  @Post('admin/uploads/:uploadId/extract')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  triggerExtraction(
    @Param('uploadId') uploadId: string,
    @Query('force') force?: string,
  ) {
    return this.aiService.triggerExtractionForUpload(uploadId, force === 'true');
  }

  @Post('admin/courses/:courseId/summarize')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  triggerCourseSummary(
    @Param('courseId') courseId: string,
    @Query('force') force?: string,
  ) {
    return this.aiService.triggerCourseSummary(courseId, force === 'true');
  }

  @Post('admin/backfill')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  backfill(@Query('limit') limit?: string) {
    return this.aiService.backfillMissingArtifacts(limit ? Number(limit) : 10);
  }
}
