import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReportStatus, RequestStatus, Role, UploadStatus, UploadType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  /**
   * Section 7.7 & Section 11: Platform analytics & success metrics
   */
  async getDashboardStats() {
    const [
      totalUsers,
      totalClassReps,
      totalUploads,
      activeUploads,
      hiddenUploads,
      pendingClassRepRequests,
      pendingReports,
      totalCourses,
      coursesWithPq,
      downloadAggregate,
      topCoursesRaw,
      departmentsWithCounts,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: Role.CLASS_REP } }),
      this.prisma.upload.count({ where: { status: { not: UploadStatus.REMOVED } } }),
      this.prisma.upload.count({ where: { status: UploadStatus.ACTIVE } }),
      this.prisma.upload.count({ where: { status: UploadStatus.HIDDEN } }),
      this.prisma.classRepRequest.count({ where: { status: RequestStatus.PENDING } }),
      this.prisma.report.count({ where: { status: ReportStatus.PENDING } }),
      this.prisma.course.count(),
      this.prisma.course.count({
        where: {
          uploads: {
            some: {
              type: UploadType.PAST_QUESTION,
              status: UploadStatus.ACTIVE,
            },
          },
        },
      }),
      this.prisma.upload.aggregate({
        _sum: { downloads: true, views: true },
      }),
      this.prisma.course.findMany({
        take: 6,
        include: {
          department: true,
          uploads: {
            where: { status: UploadStatus.ACTIVE },
            select: { downloads: true },
          },
          _count: {
            select: {
              uploads: { where: { status: UploadStatus.ACTIVE } },
            },
          },
        },
      }),
      this.prisma.department.findMany({
        include: {
          school: true,
          courses: {
            include: {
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

    const topCourses = topCoursesRaw
      .map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        department: c.department.code,
        uploadCount: c._count.uploads,
        totalDownloads: c.uploads.reduce((acc, u) => acc + u.downloads, 0),
      }))
      .sort((a, b) => b.totalDownloads - a.totalDownloads)
      .slice(0, 5);

    const uploadsPerDepartment = departmentsWithCounts
      .map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        schoolCode: d.school.code,
        courseCount: d.courses.length,
        uploadCount: d.courses.reduce((sum, c) => sum + c._count.uploads, 0),
      }))
      .sort((a, b) => b.uploadCount - a.uploadCount);

    return {
      overview: {
        totalUsers,
        totalClassReps,
        totalUploads,
        activeUploads,
        hiddenUploads,
        totalDownloads: downloadAggregate._sum.downloads || 0,
        totalViews: downloadAggregate._sum.views || 0,
        pendingClassRepRequests,
        pendingReports,
        totalCourses,
        coursesWithPastQuestion: coursesWithPq,
        coveragePercentage:
          totalCourses > 0 ? Math.round((coursesWithPq / totalCourses) * 100) : 0,
      },
      topCourses,
      uploadsPerDepartment,
    };
  }

  /**
   * Section 7.7: Reported content queue (grouped by upload or paginated list of reports)
   */
  async getReportedContentQueue(status: ReportStatus = ReportStatus.PENDING, page = 1, limit = 15) {
    const skip = (page - 1) * limit;
    const where = status ? { status } : {};

    const [total, reports] = await Promise.all([
      this.prisma.report.count({ where }),
      this.prisma.report.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          reporter: {
            select: { id: true, name: true, email: true, matricNumber: true },
          },
          upload: {
            include: {
              course: { include: { department: true } },
              uploader: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  matricNumber: true,
                  isUploadSuspended: true,
                },
              },
              _count: {
                select: { reports: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      data: reports,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * FR-28: Resolve reports on an upload (either REMOVE content or DISMISS reports & restore if auto-hidden)
   */
  async resolveUploadReports(
    uploadId: string,
    action: 'REMOVE_CONTENT' | 'DISMISS_REPORTS',
    suspendUploader = false,
    reason?: string,
  ) {
    const upload = await this.prisma.upload.findUnique({
      where: { id: uploadId },
      include: { uploader: true },
    });

    if (!upload) {
      throw new NotFoundException('Upload not found.');
    }

    if (action === 'REMOVE_CONTENT') {
      await this.prisma.$transaction([
        this.prisma.upload.update({
          where: { id: uploadId },
          data: { status: UploadStatus.REMOVED },
        }),
        this.prisma.report.updateMany({
          where: { uploadId, status: ReportStatus.PENDING },
          data: { status: ReportStatus.RESOLVED_REMOVED },
        }),
        ...(suspendUploader
          ? [
              this.prisma.user.update({
                where: { id: upload.uploaderId },
                data: { isUploadSuspended: true },
              }),
            ]
          : []),
      ]);

      this.emailService.sendUploadRemovedNotification(
        upload.uploader.email,
        upload.uploader.name,
        upload.title,
        reason,
      );

      return {
        message: suspendUploader
          ? 'Content removed and uploader privileges suspended.'
          : 'Content removed and reports resolved.',
      };
    }

    // DISMISS_REPORTS: Restore upload to ACTIVE if it was auto-hidden
    await this.prisma.$transaction([
      this.prisma.upload.update({
        where: { id: uploadId },
        data: { status: UploadStatus.ACTIVE },
      }),
      this.prisma.report.updateMany({
        where: { uploadId, status: ReportStatus.PENDING },
        data: { status: ReportStatus.DISMISSED },
      }),
    ]);

    return {
      message: 'Reports dismissed and item restored to active status.',
    };
  }

  /**
   * Section 7.7: User management (search, ban/unban, change role, suspend uploaders)
   */
  async listUsers(search?: string, role?: Role, page = 1, limit = 15) {
    const skip = (page - 1) * limit;
    const where: Prisma.UserWhereInput = {};

    if (role) {
      where.role = role;
    }

    if (search?.trim()) {
      const term = search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { matricNumber: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          matricNumber: true,
          level: true,
          role: true,
          isVerified: true,
          isBanned: true,
          isUploadSuspended: true,
          createdAt: true,
          school: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          _count: {
            select: { uploads: true },
          },
        },
      }),
    ]);

    return {
      data: users,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateUserModeration(
    targetUserId: string,
    adminId: string,
    payload: {
      role?: Role;
      isBanned?: boolean;
      isUploadSuspended?: boolean;
    },
  ) {
    if (targetUserId === adminId && (payload.isBanned || (payload.role && payload.role !== Role.ADMIN))) {
      throw new BadRequestException('You cannot ban or demote your own administrator account.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found.');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(payload.role !== undefined ? { role: payload.role } : {}),
        ...(payload.isBanned !== undefined ? { isBanned: payload.isBanned } : {}),
        ...(payload.isUploadSuspended !== undefined
          ? { isUploadSuspended: payload.isUploadSuspended }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isBanned: true,
        isUploadSuspended: true,
      },
    });

    return {
      message: 'User permissions updated.',
      user: updated,
    };
  }

  /**
   * Section 7.7: Content management (view, remove, restore)
   */
  async listAllUploads(
    search?: string,
    status?: UploadStatus,
    type?: UploadType,
    page = 1,
    limit = 15,
  ) {
    const skip = (page - 1) * limit;
    const where: Prisma.UploadWhereInput = {};

    if (status) {
      where.status = status;
    }
    if (type) {
      where.type = type;
    }
    if (search?.trim()) {
      const term = search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { course: { code: { contains: term, mode: 'insensitive' } } },
        { course: { name: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const [total, uploads] = await Promise.all([
      this.prisma.upload.count({ where }),
      this.prisma.upload.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          course: { include: { department: true } },
          uploader: {
            select: {
              id: true,
              name: true,
              email: true,
              matricNumber: true,
              isUploadSuspended: true,
            },
          },
          _count: {
            select: { reports: true },
          },
        },
      }),
    ]);

    return {
      data: uploads,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async setUploadStatus(uploadId: string, status: UploadStatus, reason?: string) {
    const upload = await this.prisma.upload.findUnique({
      where: { id: uploadId },
      include: { uploader: true },
    });
    if (!upload) throw new NotFoundException('Upload not found.');

    const updated = await this.prisma.upload.update({
      where: { id: uploadId },
      data: { status },
    });

    if (status === UploadStatus.REMOVED) {
      this.emailService.sendUploadRemovedNotification(
        upload.uploader.email,
        upload.uploader.name,
        upload.title,
        reason,
      );
    }

    return {
      message: `Upload status updated to ${status}.`,
      upload: updated,
    };
  }
}
