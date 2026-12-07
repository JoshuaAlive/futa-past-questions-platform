import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UploadStatus, UploadType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
  CourseQueryDto,
  CreateCourseDto,
  CreateDepartmentDto,
  CreateSchoolDto,
} from './dto/academic.dto';

@Injectable()
export class AcademicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Public endpoint (used on registration & browse filters): list schools & their departments.
   * Cached in Redis for 5 minutes (Section 8).
   */
  async getSchoolsWithDepartments() {
    const cacheKey = 'academic:schools_with_departments';
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const schools = await this.prisma.school.findMany({
      orderBy: { code: 'asc' },
      include: {
        departments: {
          orderBy: { name: 'asc' },
          include: {
            _count: {
              select: { courses: true },
            },
          },
        },
      },
    });

    await this.redis.set(cacheKey, JSON.stringify(schools), 300);
    return schools;
  }

  /**
   * FR-10, FR-11, FR-15: Paginated course browsing & search by school, department, level, semester, session, or code/name.
   */
  async findCourses(query: CourseQueryDto, userId?: string) {
    const page = query.page || 1;
    const limit = query.limit || 12;
    const skip = (page - 1) * limit;

    const where: Prisma.CourseWhereInput = {};

    if (query.departmentId) {
      where.departmentId = query.departmentId;
    } else if (query.schoolId) {
      where.department = { schoolId: query.schoolId };
    }

    if (query.level) {
      where.level = query.level;
    }

    if (query.semester) {
      where.semester = query.semester;
    }

    if (query.session) {
      where.uploads = {
        some: {
          session: query.session,
          status: UploadStatus.ACTIVE,
        },
      };
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { code: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, courses, userBookmarks] = await Promise.all([
      this.prisma.course.count({ where }),
      this.prisma.course.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ level: 'asc' }, { code: 'asc' }],
        include: {
          department: {
            include: { school: true },
          },
          _count: {
            select: {
              uploads: {
                where: { status: UploadStatus.ACTIVE },
              },
            },
          },
        },
      }),
      userId
        ? this.prisma.bookmark.findMany({
            where: { userId },
            select: { courseId: true },
          })
        : Promise.resolve([]),
    ]);

    const bookmarkedIds = new Set(userBookmarks.map((b) => b.courseId));

    const data = courses.map((course) => ({
      ...course,
      activeUploadCount: course._count.uploads,
      isBookmarked: bookmarkedIds.has(course.id),
    }));

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * FR-12: Course detail page with content grouped by type:
   * Past Questions, Test Questions, Materials, sorted by session (newest first).
   */
  async getCourseDetail(courseId: string, sessionFilter?: string, userId?: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        department: {
          include: { school: true },
        },
      },
    });

    if (!course) {
      throw new NotFoundException('Course not found.');
    }

    const uploadWhere: Prisma.UploadWhereInput = {
      courseId,
      status: UploadStatus.ACTIVE,
      ...(sessionFilter ? { session: sessionFilter } : {}),
    };

    const [uploads, bookmark] = await Promise.all([
      this.prisma.upload.findMany({
        where: uploadWhere,
        orderBy: [{ session: 'desc' }, { createdAt: 'desc' }],
        include: {
          uploader: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
      }),
      userId
        ? this.prisma.bookmark.findUnique({
            where: { userId_courseId: { userId, courseId } },
          })
        : Promise.resolve(null),
    ]);

    const grouped = {
      pastQuestions: uploads.filter((u) => u.type === UploadType.PAST_QUESTION),
      testQuestions: uploads.filter((u) => u.type === UploadType.TEST_QUESTION),
      courseMaterials: uploads.filter((u) => u.type === UploadType.COURSE_MATERIAL),
    };

    const availableSessions = Array.from(new Set(uploads.map((u) => u.session))).sort((a, b) =>
      b.localeCompare(a),
    );

    return {
      course: {
        ...course,
        isBookmarked: Boolean(bookmark),
      },
      grouped,
      totalUploads: uploads.length,
      availableSessions,
    };
  }

  /**
   * FR-14: Toggle bookmark on a course
   */
  async toggleBookmark(userId: string, courseId: string) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Course not found.');

    const existing = await this.prisma.bookmark.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });

    if (existing) {
      await this.prisma.bookmark.delete({ where: { id: existing.id } });
      return { isBookmarked: false, message: 'Removed from bookmarked courses.' };
    }

    await this.prisma.bookmark.create({
      data: { userId, courseId },
    });
    return { isBookmarked: true, message: 'Added to bookmarked courses.' };
  }

  /**
   * FR-14 & FR-15: Paginated list of student's bookmarked courses
   */
  async getBookmarkedCourses(userId: string, page = 1, limit = 12) {
    const skip = (page - 1) * limit;
    const [total, bookmarks] = await Promise.all([
      this.prisma.bookmark.count({ where: { userId } }),
      this.prisma.bookmark.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          course: {
            include: {
              department: { include: { school: true } },
              _count: {
                select: {
                  uploads: { where: { status: UploadStatus.ACTIVE } },
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      data: bookmarks.map((b) => ({
        bookmarkId: b.id,
        bookmarkedAt: b.createdAt,
        ...b.course,
        activeUploadCount: b.course._count.uploads,
        isBookmarked: true,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * FR-14 & FR-15: Paginated list of student's recent downloads
   */
  async getRecentDownloads(userId: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const [total, logs] = await Promise.all([
      this.prisma.downloadLog.count({ where: { userId } }),
      this.prisma.downloadLog.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          upload: {
            include: {
              course: {
                include: { department: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      data: logs,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * FR-9: Admin seed data management (Schools, Departments, Courses)
   */
  async createSchool(dto: CreateSchoolDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.school.findFirst({
      where: { OR: [{ code }, { name: dto.name.trim() }] },
    });
    if (existing) throw new ConflictException('A school with this code or name already exists.');

    const school = await this.prisma.school.create({
      data: { code, name: dto.name.trim() },
    });
    await this.redis.invalidatePrefix('academic:');
    return school;
  }

  async updateSchool(id: string, dto: Partial<CreateSchoolDto>) {
    const school = await this.prisma.school.update({
      where: { id },
      data: {
        ...(dto.code ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.name ? { name: dto.name.trim() } : {}),
      },
    });
    await this.redis.invalidatePrefix('academic:');
    return school;
  }

  async deleteSchool(id: string) {
    await this.prisma.school.delete({ where: { id } });
    await this.redis.invalidatePrefix('academic:');
    return { message: 'School deleted.' };
  }

  async createDepartment(dto: CreateDepartmentDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.department.findUnique({ where: { code } });
    if (existing) throw new ConflictException('A department with this code already exists.');

    const dept = await this.prisma.department.create({
      data: {
        schoolId: dto.schoolId,
        code,
        name: dto.name.trim(),
      },
    });
    await this.redis.invalidatePrefix('academic:');
    return dept;
  }

  async updateDepartment(id: string, dto: Partial<CreateDepartmentDto>) {
    const dept = await this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.schoolId ? { schoolId: dto.schoolId } : {}),
        ...(dto.code ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.name ? { name: dto.name.trim() } : {}),
      },
    });
    await this.redis.invalidatePrefix('academic:');
    return dept;
  }

  async deleteDepartment(id: string) {
    await this.prisma.department.delete({ where: { id } });
    await this.redis.invalidatePrefix('academic:');
    return { message: 'Department deleted.' };
  }

  async createCourse(dto: CreateCourseDto) {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.course.findUnique({ where: { code: normalizedCode } });
    if (existing) throw new ConflictException(`Course ${normalizedCode} already exists.`);

    const course = await this.prisma.course.create({
      data: {
        departmentId: dto.departmentId,
        code: normalizedCode,
        name: dto.name.trim(),
        level: dto.level,
        semester: dto.semester,
        creditUnits: dto.creditUnits,
      },
      include: { department: { include: { school: true } } },
    });
    await this.redis.invalidatePrefix('academic:');
    return course;
  }

  async updateCourse(id: string, dto: Partial<CreateCourseDto>) {
    const course = await this.prisma.course.update({
      where: { id },
      data: {
        ...(dto.departmentId ? { departmentId: dto.departmentId } : {}),
        ...(dto.code ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.level ? { level: dto.level } : {}),
        ...(dto.semester ? { semester: dto.semester } : {}),
        ...(dto.creditUnits ? { creditUnits: dto.creditUnits } : {}),
      },
    });
    await this.redis.invalidatePrefix('academic:');
    return course;
  }

  async deleteCourse(id: string) {
    await this.prisma.course.delete({ where: { id } });
    await this.redis.invalidatePrefix('academic:');
    return { message: 'Course deleted.' };
  }
}
