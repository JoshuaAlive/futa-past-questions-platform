import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReportStatus, Role, UploadStatus, UploadType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AiService } from '../ai/ai.service';
import { CreateUploadDto, ReportUploadDto, UpdateUploadMetadataDto } from './dto/upload.dto';

@Injectable()
export class UploadsService {
  private readonly reportThreshold: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly aiService: AiService,
  ) {
    this.reportThreshold = Number(process.env.REPORT_AUTO_HIDE_THRESHOLD || 3);
  }

  /**
   * FR-21 to FR-25 & FR-30: Class Rep / Admin upload with SHA-256 duplicate detection,
   * Past Question metadata uniqueness check, multi-image PDF combining, and IP audit logging.
   */
  async createUpload(
    user: { id: string; role: Role; isUploadSuspended?: boolean },
    dto: CreateUploadDto,
    files: Express.Multer.File[],
    uploaderIp?: string,
  ) {
    if (user.isUploadSuspended) {
      throw new ForbiddenException(
        'Your upload privileges have been suspended by an administrator.',
      );
    }

    const course = await this.prisma.course.findUnique({
      where: { id: dto.courseId },
      include: { department: true },
    });
    if (!course) {
      throw new NotFoundException('Selected course does not exist.');
    }

    // FR-22: Materials require a title
    if (dto.type === UploadType.COURSE_MATERIAL && (!dto.title || !dto.title.trim())) {
      throw new BadRequestException('Course Materials require a descriptive title.');
    }

    // FR-23 & FR-25 (1): Prepare file(s), combine images if multiple, and compute SHA-256 hash BEFORE storing
    const processed = await this.storageService.prepareAndHashFiles(files);

    // Check SHA-256 exact duplicate
    const existingByHash = await this.prisma.upload.findUnique({
      where: { fileHash: processed.fileHash },
      include: {
        course: true,
        uploader: { select: { id: true, name: true } },
      },
    });

    if (existingByHash && existingByHash.status !== UploadStatus.REMOVED) {
      throw new ConflictException({
        statusCode: 409,
        code: 'DUPLICATE_FILE_HASH',
        message: `Duplicate file detected (SHA-256 match). This exact file already exists as "${existingByHash.title}" under ${existingByHash.course.code} (${existingByHash.session}).`,
        existingItem: {
          id: existingByHash.id,
          title: existingByHash.title,
          courseId: existingByHash.courseId,
          courseCode: existingByHash.course.code,
          session: existingByHash.session,
          semester: existingByHash.semester,
          type: existingByHash.type,
          fileUrl: existingByHash.fileUrl,
        },
      });
    }

    // FR-25 (2): For past questions, enforce uniqueness on course + session + semester + type
    // (admin can override for legitimately different versions)
    if (dto.type === UploadType.PAST_QUESTION) {
      const canOverride = user.role === Role.ADMIN && dto.adminOverride === true;
      if (!canOverride) {
        const existingPq = await this.prisma.upload.findFirst({
          where: {
            courseId: dto.courseId,
            session: dto.session,
            semester: dto.semester,
            type: UploadType.PAST_QUESTION,
            status: { not: UploadStatus.REMOVED },
          },
          include: {
            course: true,
          },
        });

        if (existingPq) {
          throw new ConflictException({
            statusCode: 409,
            code: 'DUPLICATE_PAST_QUESTION_METADATA',
            message: `A Past Question for ${course.code} (${dto.session}, ${dto.semester} Semester) already exists. Duplicate past questions are blocked unless overridden by an Admin.`,
            existingItem: {
              id: existingPq.id,
              title: existingPq.title,
              courseId: existingPq.courseId,
              courseCode: existingPq.course.code,
              session: existingPq.session,
              semester: existingPq.semester,
              type: existingPq.type,
              fileUrl: existingPq.fileUrl,
            },
          });
        }
      }
    }

    // Store file on Cloudinary CDN (or local fallback) only after duplicate checks pass (FR-25: duplicates are ignored, not stored)
    const fileUrl = await this.storageService.uploadFile(processed, 'futa-digitalpq/uploads');

    // Auto-generate clean title if omitted for Past Question or Test Question
    const computedTitle =
      dto.title?.trim() ||
      (dto.type === UploadType.PAST_QUESTION
        ? `${course.code} ${dto.semester === 'FIRST' ? 'First' : 'Second'} Semester Past Question (${dto.session})`
        : `${course.code} Test ${dto.testNumber || ''} Question (${dto.session})`.trim());

    // FR-24 & FR-30: Immediate publish + log uploader, timestamp, and IP for audit
    const upload = await this.prisma.upload.create({
      data: {
        courseId: dto.courseId,
        uploaderId: user.id,
        type: dto.type,
        session: dto.session,
        semester: dto.semester,
        title: computedTitle,
        testNumber: dto.testNumber || null,
        fileUrl,
        fileHash: processed.fileHash,
        fileSize: processed.fileSize,
        mimeType: processed.mimeType,
        uploaderIp: uploaderIp || 'unknown',
        status: UploadStatus.ACTIVE,
      },
      include: {
        course: { include: { department: true } },
        uploader: { select: { id: true, name: true, role: true } },
      },
    });

    // Non-blocking P0 AI extraction for past/test questions (no-op when AI_ENABLED=false)
    if (upload.type === UploadType.PAST_QUESTION || upload.type === UploadType.TEST_QUESTION) {
      this.aiService.enqueuePaperExtraction(upload.id);
    }

    return {
      message: 'Upload published immediately and is now live for all students.',
      upload,
    };
  }

  /**
   * FR-26 & Section 7.7: Class reps can view their own uploads and upload stats (views, downloads)
   */
  async getMyUploads(userId: string, page = 1, limit = 15) {
    const skip = (page - 1) * limit;
    const where = {
      uploaderId: userId,
      status: { not: UploadStatus.REMOVED },
    };

    const [total, uploads, aggregates] = await Promise.all([
      this.prisma.upload.count({ where }),
      this.prisma.upload.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          course: { include: { department: true } },
          _count: { select: { reports: true } },
        },
      }),
      this.prisma.upload.aggregate({
        where,
        _sum: {
          views: true,
          downloads: true,
        },
      }),
    ]);

    return {
      data: uploads,
      stats: {
        totalUploads: total,
        totalViews: aggregates._sum.views || 0,
        totalDownloads: aggregates._sum.downloads || 0,
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * FR-26: Class reps can edit metadata of their own uploads
   */
  async updateOwnUploadMetadata(
    uploadId: string,
    user: { id: string; role: Role },
    dto: UpdateUploadMetadataDto,
  ) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload || upload.status === UploadStatus.REMOVED) {
      throw new NotFoundException('Upload not found.');
    }

    if (upload.uploaderId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('You can only edit metadata for your own uploads.');
    }

    const updated = await this.prisma.upload.update({
      where: { id: uploadId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.session ? { session: dto.session } : {}),
        ...(dto.semester ? { semester: dto.semester } : {}),
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.testNumber !== undefined ? { testNumber: dto.testNumber } : {}),
      },
      include: {
        course: true,
      },
    });

    return {
      message: 'Upload metadata updated.',
      upload: updated,
    };
  }

  /**
   * FR-26: Class reps can delete their own uploads
   */
  async deleteOwnUpload(uploadId: string, user: { id: string; role: Role }) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload) {
      throw new NotFoundException('Upload not found.');
    }

    if (upload.uploaderId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('You can only delete your own uploads.');
    }

    await this.prisma.upload.delete({ where: { id: uploadId } });
    return { message: 'Upload deleted permanently.' };
  }

  /**
   * FR-13: Record in-browser preview / view count
   */
  async recordPreview(uploadId: string) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload || upload.status !== UploadStatus.ACTIVE) {
      throw new NotFoundException('File not found or unavailable.');
    }

    await this.prisma.upload.update({
      where: { id: uploadId },
      data: { views: { increment: 1 } },
    });

    return {
      id: upload.id,
      fileUrl: upload.fileUrl,
      mimeType: upload.mimeType,
      title: upload.title,
    };
  }

  /**
   * FR-13 & FR-14: Record download and return direct Cloudinary CDN URL
   */
  async recordDownload(uploadId: string, userId: string) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload || upload.status !== UploadStatus.ACTIVE) {
      throw new NotFoundException('File not found or unavailable.');
    }

    await this.prisma.$transaction([
      this.prisma.upload.update({
        where: { id: uploadId },
        data: { downloads: { increment: 1 } },
      }),
      this.prisma.downloadLog.create({
        data: {
          userId,
          uploadId,
        },
      }),
    ]);

    return {
      id: upload.id,
      fileUrl: upload.fileUrl,
      title: upload.title,
      mimeType: upload.mimeType,
    };
  }

  /**
   * FR-27 & FR-29: Report content (wrong course, wrong file, inappropriate, spam).
   * Items reaching 3 distinct reports are automatically hidden pending admin review.
   */
  async reportUpload(uploadId: string, reporterId: string, dto: ReportUploadDto) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload || upload.status === UploadStatus.REMOVED) {
      throw new NotFoundException('Upload not found.');
    }

    const existingReport = await this.prisma.report.findUnique({
      where: {
        uploadId_reporterId: {
          uploadId,
          reporterId,
        },
      },
    });

    if (existingReport) {
      throw new ConflictException('You have already submitted a report for this item.');
    }

    await this.prisma.report.create({
      data: {
        uploadId,
        reporterId,
        reason: dto.reason,
        details: dto.details?.trim(),
        status: ReportStatus.PENDING,
      },
    });

    // Count distinct pending reports on this upload (FR-29)
    const distinctReportsCount = await this.prisma.report.count({
      where: {
        uploadId,
        status: ReportStatus.PENDING,
      },
    });

    let autoHidden = false;
    if (distinctReportsCount >= this.reportThreshold && upload.status === UploadStatus.ACTIVE) {
      await this.prisma.upload.update({
        where: { id: uploadId },
        data: { status: UploadStatus.HIDDEN },
      });
      autoHidden = true;
    }

    return {
      message: autoHidden
        ? 'Report submitted. Because this item reached the report threshold, it has been automatically hidden pending administrator review.'
        : 'Report submitted to the moderation queue. Thank you for keeping FUTA DigitalPQ accurate.',
      autoHidden,
      reportCount: distinctReportsCount,
    };
  }
}
