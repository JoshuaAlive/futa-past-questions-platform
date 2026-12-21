import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AcademicService } from './academic.service';
import {
  CourseQueryDto,
  CreateCourseDto,
  CreateDepartmentDto,
  CreateSchoolDto,
} from './dto/academic.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('academic')
export class AcademicController {
  constructor(private readonly academicService: AcademicService) {}

  /**
   * Publicly accessible so the registration form can load schools & departments
   */
  @Get('structure')
  getStructure() {
    return this.academicService.getSchoolsWithDepartments();
  }

  @Get('courses')
  @UseGuards(JwtAuthGuard)
  findCourses(@Query() query: CourseQueryDto, @CurrentUser('id') userId: string) {
    return this.academicService.findCourses(query, userId);
  }

  @Get('courses/:id')
  @UseGuards(JwtAuthGuard)
  getCourseDetail(
    @Param('id') courseId: string,
    @Query('session') session: string | undefined,
    @CurrentUser('id') userId: string,
  ) {
    return this.academicService.getCourseDetail(courseId, session, userId);
  }

  @Post('courses/:id/bookmark')
  @UseGuards(JwtAuthGuard)
  toggleBookmark(@Param('id') courseId: string, @CurrentUser('id') userId: string) {
    return this.academicService.toggleBookmark(userId, courseId);
  }

  @Get('bookmarks')
  @UseGuards(JwtAuthGuard)
  getBookmarks(
    @CurrentUser('id') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.academicService.getBookmarkedCourses(userId, Number(page || 1), Number(limit || 12));
  }

  @Get('recent-downloads')
  @UseGuards(JwtAuthGuard)
  getRecentDownloads(
    @CurrentUser('id') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.academicService.getRecentDownloads(userId, Number(page || 1), Number(limit || 10));
  }

  // Admin CRUD for Seeded Academic Structure (FR-9)
  @Post('schools')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  createSchool(@Body() dto: CreateSchoolDto) {
    return this.academicService.createSchool(dto);
  }

  @Patch('schools/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  updateSchool(@Param('id') id: string, @Body() dto: Partial<CreateSchoolDto>) {
    return this.academicService.updateSchool(id, dto);
  }

  @Delete('schools/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  deleteSchool(@Param('id') id: string) {
    return this.academicService.deleteSchool(id);
  }

  @Post('departments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  createDepartment(@Body() dto: CreateDepartmentDto) {
    return this.academicService.createDepartment(dto);
  }

  @Patch('departments/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  updateDepartment(@Param('id') id: string, @Body() dto: Partial<CreateDepartmentDto>) {
    return this.academicService.updateDepartment(id, dto);
  }

  @Delete('departments/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  deleteDepartment(@Param('id') id: string) {
    return this.academicService.deleteDepartment(id);
  }

  @Post('courses')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.CLASS_REP)
  createCourse(@Body() dto: CreateCourseDto) {
    return this.academicService.createCourse(dto);
  }

  @Patch('courses/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  updateCourse(@Param('id') id: string, @Body() dto: Partial<CreateCourseDto>) {
    return this.academicService.updateCourse(id, dto);
  }

  @Delete('courses/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  deleteCourse(@Param('id') id: string) {
    return this.academicService.deleteCourse(id);
  }
}
