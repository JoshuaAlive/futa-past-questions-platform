import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AiJobStatus, UploadStatus, UploadType } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GeminiProvider } from './gemini.provider';
import { ParsedQuestion } from './ai.types';

const SUPPORTED_EXTRACTION_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly queue: string[] = [];
  private readonly queuedIds = new Set<string>();
  private isProcessing = false;
  private readonly summaryQueue: string[] = [];
  private readonly queuedSummaryCourseIds = new Set<string>();
  private isProcessingSummary = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly gemini: GeminiProvider,
  ) {
    if (this.isEnabled) {
      this.logger.log('AI module enabled (P0 extraction active)');
    } else {
      this.logger.log('AI module initialized in disabled mode (AI_ENABLED=false)');
    }
  }

  get isEnabled(): boolean {
    return process.env.AI_ENABLED === 'true' && this.gemini.isConfigured;
  }

  get dailyMaxRequests(): number {
    return Number(process.env.AI_DAILY_MAX_REQUESTS || 200);
  }

  private getTodayKey(suffix: 'requests' | 'tokens'): string {
    const day = new Date().toISOString().slice(0, 10);
    return `ai:daily:${suffix}:${day}`;
  }

  async getStatus() {
    const requestsUsed = Number((await this.redis.get(this.getTodayKey('requests'))) || 0);
    const tokensUsed = Number((await this.redis.get(this.getTodayKey('tokens'))) || 0);

    return {
      enabled: this.isEnabled,
      configured: this.gemini.isConfigured,
      dailyRequestsUsed: requestsUsed,
      dailyMaxRequests: this.dailyMaxRequests,
      dailyTokensUsed: tokensUsed,
      queuedJobs: this.queue.length,
    };
  }

  /**
   * Non-blocking enqueue for P0 Paper Text Extraction & Topic Breakdown.
   * Only processes PAST_QUESTION and TEST_QUESTION uploads with supported MIME types.
   */
  enqueuePaperExtraction(uploadId: string): void {
    if (!this.isEnabled) return;
    if (this.queuedIds.has(uploadId)) return;

    this.queuedIds.add(uploadId);
    this.queue.push(uploadId);

    if (!this.isProcessing) {
      setImmediate(() => this.processQueue());
    }
  }

  /**
   * Read-only endpoint backing GET /api/ai/uploads/:uploadId/artifact.
   * Cached in Redis for fast, zero-cost repeated reads.
   */
  async getUploadArtifact(uploadId: string) {
    const cacheKey = `ai:artifact:${uploadId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const artifact = await this.prisma.uploadAiArtifact.findUnique({
      where: { uploadId },
      select: {
        id: true,
        uploadId: true,
        status: true,
        extractedText: true,
        parsedQuestions: true,
        topics: true,
        modelUsed: true,
        errorMessage: true,
        updatedAt: true,
      },
    });

    const response = artifact
      ? { available: artifact.status === AiJobStatus.COMPLETED, artifact }
      : { available: false, artifact: null };

    if (artifact?.status === AiJobStatus.COMPLETED) {
      await this.redis.set(cacheKey, JSON.stringify(response), 3600);
    }

    return response;
  }

  /**
   * Admin manual trigger to extract/re-extract a single upload.
   */
  async triggerExtractionForUpload(uploadId: string, force = false) {
    if (!this.isEnabled) {
      return {
        queued: false,
        message: 'AI is currently disabled. Set AI_ENABLED=true and GEMINI_API_KEY on the backend.',
      };
    }

    const upload = await this.prisma.upload.findUnique({
      where: { id: uploadId },
      select: { id: true, fileHash: true, mimeType: true, type: true, status: true },
    });
    if (!upload || upload.status === UploadStatus.REMOVED) {
      throw new NotFoundException('Upload not found.');
    }

    if (!SUPPORTED_EXTRACTION_MIME_TYPES.has(upload.mimeType.toLowerCase())) {
      return {
        queued: false,
        message: `MIME type ${upload.mimeType} is not supported for P0 extraction (PDF/images only).`,
      };
    }

    if (!force) {
      const existing = await this.prisma.uploadAiArtifact.findUnique({
        where: { uploadId },
      });
      if (existing?.status === AiJobStatus.COMPLETED) {
        return {
          queued: false,
          message: 'This upload already has a completed AI extraction.',
        };
      }
    }

    await this.prisma.uploadAiArtifact.upsert({
      where: { uploadId },
      update: { status: AiJobStatus.PENDING, errorMessage: null },
      create: {
        uploadId,
        fileHash: upload.fileHash,
        status: AiJobStatus.PENDING,
      },
    });

    await this.redis.del(`ai:artifact:${uploadId}`);
    this.enqueuePaperExtraction(uploadId);

    return {
      queued: true,
      message: 'P0 extraction job queued in the background.',
    };
  }

  /**
   * Admin backfill trigger for existing PAST_QUESTION and TEST_QUESTION uploads
   * that do not yet have a completed UploadAiArtifact.
   */
  async backfillMissingArtifacts(limit = 10) {
    if (!this.isEnabled) {
      return {
        queuedCount: 0,
        message: 'AI is currently disabled. Set AI_ENABLED=true and GEMINI_API_KEY on the backend.',
      };
    }

    const safeLimit = Math.min(Math.max(1, Number(limit) || 10), 50);

    const uploads = await this.prisma.upload.findMany({
      where: {
        status: UploadStatus.ACTIVE,
        type: { in: [UploadType.PAST_QUESTION, UploadType.TEST_QUESTION] },
        mimeType: { in: Array.from(SUPPORTED_EXTRACTION_MIME_TYPES) },
        OR: [
          { aiArtifact: null },
          { aiArtifact: { status: { in: [AiJobStatus.FAILED, AiJobStatus.PENDING] } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      select: { id: true, fileHash: true },
    });

    for (const u of uploads) {
      await this.prisma.uploadAiArtifact.upsert({
        where: { uploadId: u.id },
        update: { status: AiJobStatus.PENDING, errorMessage: null },
        create: {
          uploadId: u.id,
          fileHash: u.fileHash,
          status: AiJobStatus.PENDING,
        },
      });
      this.enqueuePaperExtraction(u.id);
    }

    return {
      queuedCount: uploads.length,
      message:
        uploads.length > 0
          ? `Queued ${uploads.length} upload(s) for background P0 extraction.`
          : 'All eligible uploads already have completed AI extractions.',
    };
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    while (this.queue.length > 0) {
      const uploadId = this.queue.shift();
      if (!uploadId) continue;

      try {
        await this.runExtractionJob(uploadId);
      } catch (err) {
        this.logger.error(`Unexpected error in AI job for ${uploadId}: ${(err as Error).message}`);
      } finally {
        this.queuedIds.delete(uploadId);
      }
    }

    this.isProcessing = false;
  }

  private async runExtractionJob(uploadId: string): Promise<void> {
    const upload = await this.prisma.upload.findUnique({
      where: { id: uploadId },
      include: { course: true },
    });

    if (!upload || upload.status === UploadStatus.REMOVED) return;
    if (
      upload.type !== UploadType.PAST_QUESTION &&
      upload.type !== UploadType.TEST_QUESTION
    ) {
      return;
    }

    if (!SUPPORTED_EXTRACTION_MIME_TYPES.has(upload.mimeType.toLowerCase())) {
      return;
    }

    // Check daily global request cap before making an external LLM call
    const reqKey = this.getTodayKey('requests');
    const usedToday = Number((await this.redis.get(reqKey)) || 0);
    if (usedToday >= this.dailyMaxRequests) {
      this.logger.warn(
        `Daily AI request cap (${this.dailyMaxRequests}) reached; pausing job for ${uploadId}.`,
      );
      await this.prisma.uploadAiArtifact.upsert({
        where: { uploadId },
        update: {
          status: AiJobStatus.FAILED,
          errorMessage: 'Daily AI request limit reached. Will retry on backfill.',
        },
        create: {
          uploadId,
          fileHash: upload.fileHash,
          status: AiJobStatus.FAILED,
          errorMessage: 'Daily AI request limit reached. Will retry on backfill.',
        },
      });
      return;
    }

    // Reuse completed extraction if identical fileHash was already processed
    const reusable = await this.prisma.uploadAiArtifact.findFirst({
      where: {
        fileHash: upload.fileHash,
        status: AiJobStatus.COMPLETED,
        uploadId: { not: uploadId },
      },
    });

    if (reusable) {
      await this.prisma.uploadAiArtifact.upsert({
        where: { uploadId },
        update: {
          fileHash: upload.fileHash,
          status: AiJobStatus.COMPLETED,
          extractedText: reusable.extractedText,
          parsedQuestions: reusable.parsedQuestions ?? undefined,
          topics: reusable.topics ?? undefined,
          modelUsed: reusable.modelUsed,
          inputTokens: 0,
          outputTokens: 0,
          errorMessage: null,
        },
        create: {
          uploadId,
          fileHash: upload.fileHash,
          status: AiJobStatus.COMPLETED,
          extractedText: reusable.extractedText,
          parsedQuestions: reusable.parsedQuestions ?? undefined,
          topics: reusable.topics ?? undefined,
          modelUsed: reusable.modelUsed,
          inputTokens: 0,
          outputTokens: 0,
        },
      });
      await this.redis.del(`ai:artifact:${uploadId}`);
      this.logger.log(`Reused existing AI extraction for duplicate hash on upload ${uploadId}`);
      return;
    }

    await this.prisma.uploadAiArtifact.upsert({
      where: { uploadId },
      update: { status: AiJobStatus.PROCESSING, errorMessage: null },
      create: {
        uploadId,
        fileHash: upload.fileHash,
        status: AiJobStatus.PROCESSING,
      },
    });

    try {
      const fileBuffer = await this.loadFileBuffer(upload.fileUrl);
      const normalizedMime =
        upload.mimeType === 'image/jpg' ? 'image/jpeg' : upload.mimeType.toLowerCase();

      const result = await this.gemini.extractPaperContent({
        courseCode: upload.course.code,
        courseName: upload.course.name,
        session: upload.session,
        semester: upload.semester,
        type: upload.type,
        mimeType: normalizedMime,
        fileBuffer,
      });

      await this.prisma.uploadAiArtifact.update({
        where: { uploadId },
        data: {
          status: AiJobStatus.COMPLETED,
          extractedText: result.extractedText,
          parsedQuestions: result.questions as unknown as object,
          topics: result.topics as unknown as object,
          modelUsed: result.modelUsed,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          errorMessage: null,
        },
      });

      // Update daily usage counters (24h TTL)
      await this.redis.set(reqKey, String(usedToday + 1), 86400);
      const tokenKey = this.getTodayKey('tokens');
      const prevTokens = Number((await this.redis.get(tokenKey)) || 0);
      await this.redis.set(
        tokenKey,
        String(prevTokens + result.inputTokens + result.outputTokens),
        86400,
      );

      await this.redis.del(`ai:artifact:${uploadId}`);
      this.logger.log(
        `P0 extraction completed for ${upload.course.code} (${uploadId}) — ${result.questions.length} question(s), ${result.topics.length} topic(s).`,
      );
      this.enqueueCourseSummary(upload.courseId);
    } catch (err) {
      const message = (err as Error).message || 'Extraction failed';
      await this.prisma.uploadAiArtifact.update({
        where: { uploadId },
        data: {
          status: AiJobStatus.FAILED,
          errorMessage: message.slice(0, 500),
        },
      });
      await this.redis.del(`ai:artifact:${uploadId}`);
      this.logger.error(`P0 extraction failed for ${uploadId}: ${message}`);
    }
  }

  private async loadFileBuffer(fileUrl: string): Promise<Buffer> {
    if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
      const res = await fetch(fileUrl);
      if (!res.ok) {
        throw new Error(`Failed to fetch upload file (HTTP ${res.status})`);
      }
      const arrayBuffer = await res.arrayBuffer();
      return Buffer.from(arrayBuffer);
    }

    const relativePath = fileUrl.replace(/^\/+/, '');
    const absolutePath = path.join(process.cwd(), relativePath);
    return fs.readFile(absolutePath);
  }

  // =========================================================================
  // P1 — Repeated Topics & Exam Pattern Analyzer (per-course, sourceHash cached)
  // =========================================================================

  enqueueCourseSummary(courseId: string): void {
    if (!this.isEnabled) return;
    if (this.queuedSummaryCourseIds.has(courseId)) return;

    this.queuedSummaryCourseIds.add(courseId);
    this.summaryQueue.push(courseId);

    if (!this.isProcessingSummary) {
      setImmediate(() => this.processSummaryQueue());
    }
  }

  async getCourseRepeatedTopics(courseId: string) {
    const cacheKey = `ai:course-summary:${courseId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const summary = await this.prisma.courseTopicSummary.findUnique({
      where: { courseId },
      select: {
        id: true,
        courseId: true,
        sourceHash: true,
        status: true,
        summaryJson: true,
        sessionsCovered: true,
        modelUsed: true,
        errorMessage: true,
        updatedAt: true,
      },
    });

    const response = summary
      ? { available: summary.status === AiJobStatus.COMPLETED, summary }
      : { available: false, summary: null };

    if (summary?.status === AiJobStatus.COMPLETED) {
      await this.redis.set(cacheKey, JSON.stringify(response), 3600);
    }

    return response;
  }

  async triggerCourseSummary(courseId: string, force = false) {
    if (!this.isEnabled) {
      return {
        queued: false,
        message: 'AI is currently disabled. Set AI_ENABLED=true and GEMINI_API_KEY on the backend.',
      };
    }

    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true },
    });
    if (!course) {
      throw new NotFoundException('Course not found.');
    }

    if (force) {
      await this.prisma.courseTopicSummary.deleteMany({ where: { courseId } });
    }

    await this.redis.del(`ai:course-summary:${courseId}`);
    this.enqueueCourseSummary(courseId);

    return {
      queued: true,
      message: `Repeated topics summary queued for ${course.code}.`,
    };
  }

  private async processSummaryQueue(): Promise<void> {
    if (this.isProcessingSummary) return;
    this.isProcessingSummary = true;

    while (this.summaryQueue.length > 0) {
      const courseId = this.summaryQueue.shift();
      if (!courseId) continue;

      try {
        await this.runCourseSummaryJob(courseId);
      } catch (err) {
        this.logger.error(
          `Unexpected error in course summary job for ${courseId}: ${(err as Error).message}`,
        );
      } finally {
        this.queuedSummaryCourseIds.delete(courseId);
      }
    }

    this.isProcessingSummary = false;
  }

  private async runCourseSummaryJob(courseId: string): Promise<void> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, name: true },
    });
    if (!course) return;

    const uploads = await this.prisma.upload.findMany({
      where: {
        courseId,
        status: UploadStatus.ACTIVE,
        type: { in: [UploadType.PAST_QUESTION, UploadType.TEST_QUESTION] },
        aiArtifact: { status: AiJobStatus.COMPLETED },
      },
      orderBy: [{ session: 'desc' }, { createdAt: 'desc' }],
      take: 12,
      include: {
        aiArtifact: true,
      },
    });

    if (uploads.length === 0) {
      return;
    }

    const sourceHash = crypto
      .createHash('sha256')
      .update(
        uploads
          .map((u) => `${u.id}:${u.fileHash}:${u.session}:${u.semester}`)
          .sort()
          .join('|'),
      )
      .digest('hex');

    const existing = await this.prisma.courseTopicSummary.findUnique({
      where: { courseId },
    });

    if (existing?.status === AiJobStatus.COMPLETED && existing.sourceHash === sourceHash) {
      this.logger.log(`Course summary for ${course.code} is already up to date (sourceHash match).`);
      return;
    }

    const reqKey = this.getTodayKey('requests');
    const usedToday = Number((await this.redis.get(reqKey)) || 0);
    if (usedToday >= this.dailyMaxRequests) {
      this.logger.warn(
        `Daily AI request cap (${this.dailyMaxRequests}) reached; pausing summary for ${course.code}.`,
      );
      return;
    }

    await this.prisma.courseTopicSummary.upsert({
      where: { courseId },
      update: { sourceHash, status: AiJobStatus.PROCESSING, errorMessage: null },
      create: { courseId, sourceHash, status: AiJobStatus.PROCESSING },
    });

    try {
      const papers = uploads.map((u) => {
        const rawTopics = Array.isArray(u.aiArtifact?.topics)
          ? (u.aiArtifact?.topics as string[])
          : [];
        const rawQuestions = Array.isArray(u.aiArtifact?.parsedQuestions)
          ? (u.aiArtifact?.parsedQuestions as unknown as ParsedQuestion[])
          : [];
        return {
          session: u.session,
          semester: u.semester,
          type: u.type,
          topics: rawTopics,
          questionSummaries: rawQuestions.map(
            (q) => `Q${q.number}: ${q.text.slice(0, 120)}`,
          ),
        };
      });

      const result = await this.gemini.summarizeRepeatedTopics({
        courseCode: course.code,
        courseName: course.name,
        papers,
      });

      await this.prisma.courseTopicSummary.update({
        where: { courseId },
        data: {
          sourceHash,
          status: AiJobStatus.COMPLETED,
          summaryJson: {
            overview: result.overview,
            topics: result.topics,
          } as unknown as object,
          sessionsCovered: result.sessionsCovered as unknown as object,
          modelUsed: result.modelUsed,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          errorMessage: null,
        },
      });

      await this.redis.set(reqKey, String(usedToday + 1), 86400);
      const tokenKey = this.getTodayKey('tokens');
      const prevTokens = Number((await this.redis.get(tokenKey)) || 0);
      await this.redis.set(
        tokenKey,
        String(prevTokens + result.inputTokens + result.outputTokens),
        86400,
      );

      await this.redis.del(`ai:course-summary:${courseId}`);
      this.logger.log(
        `P1 course summary completed for ${course.code} — ${result.topics.length} repeated topic(s) across ${result.sessionsCovered.length} session(s).`,
      );
    } catch (err) {
      const message = (err as Error).message || 'Course summary failed';
      await this.prisma.courseTopicSummary.update({
        where: { courseId },
        data: {
          status: AiJobStatus.FAILED,
          errorMessage: message.slice(0, 500),
        },
      });
      await this.redis.del(`ai:course-summary:${courseId}`);
      this.logger.error(`P1 course summary failed for ${course.code}: ${message}`);
    }
  }
}
