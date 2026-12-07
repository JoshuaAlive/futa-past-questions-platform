import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { StorageService } from '../storage/storage.service';
import {
  CreateClassRepRequestDto,
  ReviewClassRepRequestDto,
  RevokeClassRepDto,
} from './dto/class-rep.dto';

@Injectable()
export class ClassRepService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly storageService: StorageService,
  ) {}

  /**
   * FR-16 & FR-17: Submit a class rep request (only one pending request per student; rejected students can resubmit).
   */
  async submitRequest(
    userId: string,
    dto: CreateClassRepRequestDto,
    proofFile?: Express.Multer.File,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    if (user.role === Role.CLASS_REP || user.role === Role.ADMIN) {
      throw new BadRequestException('You already have Class Representative or Admin privileges.');
    }

    const existingPending = await this.prisma.classRepRequest.findFirst({
      where: {
        userId,
        status: RequestStatus.PENDING,
      },
    });
    if (existingPending) {
      throw new ConflictException(
        'You already have a pending Class Representative request under review.',
      );
    }

    const department = await this.prisma.department.findUnique({
      where: { id: dto.departmentId },
    });
    if (!department) {
      throw new BadRequestException('Selected department does not exist.');
    }

    let proofUrl: string | undefined;
    if (proofFile) {
      const processed = await this.storageService.prepareAndHashFiles([proofFile]);
      proofUrl = await this.storageService.uploadFile(processed, 'futa-digitalpq/class-rep-proofs');
    }

    const request = await this.prisma.classRepRequest.create({
      data: {
        userId,
        fullName: dto.fullName.trim(),
        matricNumber: dto.matricNumber.trim().toUpperCase(),
        phone: dto.phone.trim(),
        departmentId: dto.departmentId,
        level: dto.level,
        session: dto.session.trim(),
        proofUrl,
        note: dto.note?.trim(),
        status: RequestStatus.PENDING,
      },
      include: {
        department: { include: { school: true } },
      },
    });

    this.emailService.sendClassRepRequestReceived(
      user.email,
      user.name,
      department.name,
      dto.level,
    );

    return {
      message: 'Class Representative application submitted successfully.',
      request,
    };
  }

  /**
   * Get student's own Class Rep request history
   */
  async getMyRequests(userId: string) {
    const requests = await this.prisma.classRepRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        department: { include: { school: true } },
      },
    });
    return requests;
  }

  /**
   * FR-15 & FR-18: Paginated admin queue of Class Rep requests
   */
  async listRequestsForAdmin(status?: RequestStatus, page = 1, limit = 15) {
    const skip = (page - 1) * limit;
    const where = status ? { status } : {};

    const [total, requests] = await Promise.all([
      this.prisma.classRepRequest.count({ where }),
      this.prisma.classRepRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              matricNumber: true,
              role: true,
              level: true,
            },
          },
          department: { include: { school: true } },
          reviewer: {
            select: { id: true, name: true },
          },
        },
      }),
    ]);

    return {
      data: requests,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * FR-18: Admin approves or rejects a Class Rep request with an optional reason.
   * Approval promotes user to CLASS_REP. Both outcomes trigger an email.
   */
  async reviewRequest(requestId: string, adminId: string, dto: ReviewClassRepRequestDto) {
    const request = await this.prisma.classRepRequest.findUnique({
      where: { id: requestId },
      include: { user: true },
    });

    if (!request) {
      throw new NotFoundException('Class Rep request not found.');
    }

    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException(`This request has already been ${request.status.toLowerCase()}.`);
    }

    const nextStatus =
      dto.decision === 'APPROVED' ? RequestStatus.APPROVED : RequestStatus.REJECTED;

    const [updatedRequest] = await this.prisma.$transaction([
      this.prisma.classRepRequest.update({
        where: { id: requestId },
        data: {
          status: nextStatus,
          reviewedBy: adminId,
          reason: dto.reason?.trim() || null,
        },
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
          department: true,
        },
      }),
      ...(dto.decision === 'APPROVED'
        ? [
            this.prisma.user.update({
              where: { id: request.userId },
              data: {
                role: Role.CLASS_REP,
                isUploadSuspended: false,
              },
            }),
          ]
        : []),
    ]);

    this.emailService.sendClassRepDecision(
      request.user.email,
      request.user.name,
      dto.decision,
      dto.reason,
    );

    return {
      message: `Class Representative request ${dto.decision.toLowerCase()}.`,
      request: updatedRequest,
    };
  }

  /**
   * FR-19: Admin can revoke class rep status at any time.
   */
  async revokeClassRepStatus(targetUserId: string, adminId: string, dto: RevokeClassRepDto) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found.');

    if (user.role !== Role.CLASS_REP) {
      throw new BadRequestException('This user is not currently a Class Representative.');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: targetUserId },
        data: { role: Role.STUDENT },
      }),
      this.prisma.classRepRequest.updateMany({
        where: { userId: targetUserId, status: RequestStatus.APPROVED },
        data: {
          status: RequestStatus.REVOKED,
          reviewedBy: adminId,
          reason: dto.reason?.trim() || 'Revoked by administrator',
        },
      }),
    ]);

    this.emailService.sendClassRepDecision(user.email, user.name, 'REVOKED', dto.reason);

    return {
      message: `Class Representative status revoked for ${user.name}.`,
    };
  }
}
