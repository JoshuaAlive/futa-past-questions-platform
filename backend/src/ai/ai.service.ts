import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AiJobStatus, ExplanationStatus, UploadStatus, UploadType } from '@prisma/client';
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
  private readonly inFlightExplanations = new Map<string, Promise<unknown>>();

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

  get userDailyExplainLimit(): number {
    return Number(process.env.AI_USER_DAILY_EXPLAIN_LIMIT || 10);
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

  // =========================================================================
  // P2 — On-Demand Step-by-Step Solutions (Shared Cache + Single-Flight)
  // =========================================================================

  async explainQuestion(uploadId: string, rawQuestionNumber: string, userId: string) {
    const questionNumber = rawQuestionNumber.trim().replace(/^Q/i, '');
    if (!questionNumber) {
      throw new NotFoundException('Invalid question number.');
    }

    const cacheKey = `ai:explain:${uploadId}:${questionNumber.toLowerCase()}`;

    // 1. Check Redis cache first (instant, $0, does NOT count against user limit)
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return {
        cached: true,
        explanation: JSON.parse(cached),
      };
    }

    // 2. Check PostgreSQL persistent cache (instant, $0, does NOT count against user limit)
    const existing = await this.prisma.questionExplanation.findUnique({
      where: {
        uploadId_questionNumber: { uploadId, questionNumber },
      },
      select: {
        id: true,
        uploadId: true,
        questionNumber: true,
        status: true,
        explanationMarkdown: true,
        flagCount: true,
        modelUsed: true,
        updatedAt: true,
      },
    });

    if (
      existing &&
      (existing.status === ExplanationStatus.READY || existing.status === ExplanationStatus.FLAGGED)
    ) {
      await this.redis.set(cacheKey, JSON.stringify(existing), 86400);
      return {
        cached: true,
        explanation: existing,
      };
    }

    if (!this.isEnabled) {
      throw new ServiceUnavailableException(
        'AI explanations are currently disabled. Please check back later.',
      );
    }

    // 3. Enforce per-user daily limit on cache MISSES only
    const day = new Date().toISOString().slice(0, 10);
    const userLimitKey = `ai:user:explain:${userId}:${day}`;
    const userMisses = Number((await this.redis.get(userLimitKey)) || 0);
    if (userMisses >= this.userDailyExplainLimit) {
      throw new HttpException(
        `Daily limit reached (${this.userDailyExplainLimit} new AI explanations/day). Previously generated explanations remain free to view.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 4. Enforce global daily request cap
    const reqKey = this.getTodayKey('requests');
    const usedToday = Number((await this.redis.get(reqKey)) || 0);
    if (usedToday >= this.dailyMaxRequests) {
      throw new HttpException(
        'Daily AI explanation capacity reached. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 5. Single-flight deduplication if many students click the same question at once
    const lockKey = `${uploadId}:${questionNumber.toLowerCase()}`;
    const existingFlight = this.inFlightExplanations.get(lockKey);
    if (existingFlight) {
      const shared = await existingFlight;
      return {
        cached: true,
        explanation: shared,
      };
    }

    const flightPromise = this.generateAndCacheExplanation(
      uploadId,
      questionNumber,
      false,
      userLimitKey,
      userMisses,
    );
    this.inFlightExplanations.set(lockKey, flightPromise);

    try {
      const explanation = await flightPromise;
      return {
        cached: false,
        explanation,
      };
    } finally {
      this.inFlightExplanations.delete(lockKey);
    }
  }

  async flagExplanation(explanationId: string) {
    const existing = await this.prisma.questionExplanation.findUnique({
      where: { id: explanationId },
    });
    if (!existing) {
      throw new NotFoundException('Explanation not found.');
    }

    const nextCount = existing.flagCount + 1;
    const nextStatus = nextCount >= 2 ? ExplanationStatus.FLAGGED : existing.status;

    const updated = await this.prisma.questionExplanation.update({
      where: { id: explanationId },
      data: {
        flagCount: nextCount,
        status: nextStatus,
      },
      select: {
        id: true,
        uploadId: true,
        questionNumber: true,
        status: true,
        flagCount: true,
      },
    });

    await this.redis.del(
      `ai:explain:${existing.uploadId}:${existing.questionNumber.toLowerCase()}`,
    );

    return {
      message:
        nextStatus === ExplanationStatus.FLAGGED
          ? 'Thanks! This solution has been flagged for admin review.'
          : 'Thanks for the feedback. We recorded your report.',
      explanation: updated,
    };
  }

  async adminRegenerateExplanation(explanationId: string) {
    if (!this.isEnabled) {
      throw new ServiceUnavailableException(
        'AI is currently disabled. Set AI_ENABLED=true and GEMINI_API_KEY on the backend.',
      );
    }

    const existing = await this.prisma.questionExplanation.findUnique({
      where: { id: explanationId },
    });
    if (!existing) {
      throw new NotFoundException('Explanation not found.');
    }

    const explanation = await this.generateAndCacheExplanation(
      existing.uploadId,
      existing.questionNumber,
      true,
    );

    return {
      message: 'Explanation regenerated with reasoning model.',
      explanation,
    };
  }

  private async generateAndCacheExplanation(
    uploadId: string,
    questionNumber: string,
    useReasoningModel: boolean,
    userLimitKey?: string,
    prevUserMisses?: number,
  ) {
    const upload = await this.prisma.upload.findUnique({
      where: { id: uploadId },
      include: {
        course: true,
        aiArtifact: true,
      },
    });

    if (!upload || upload.status === UploadStatus.REMOVED) {
      throw new NotFoundException('Upload not found.');
    }

    const parsedQuestions = Array.isArray(upload.aiArtifact?.parsedQuestions)
      ? (upload.aiArtifact?.parsedQuestions as unknown as ParsedQuestion[])
      : [];

    const matchedQuestion = parsedQuestions.find(
      (q) => q.number.trim().toLowerCase() === questionNumber.toLowerCase(),
    );

    if (!matchedQuestion) {
      throw new NotFoundException(
        `Question "${questionNumber}" was not found in this paper's extracted questions.`,
      );
    }

    // Gather sibling sub-questions (e.g. for "1b" or "1c", include "1a" and other parts of Q1)
    // so prompts like "Draw the flowchart of the Algorithm" or "Write a C# program to implement the Algorithm"
    // always have the exact algorithm/table/context from the same exam question.
    const mainNumberMatch = matchedQuestion.number.trim().match(/^(\d+)/);
    const relatedParts = mainNumberMatch
      ? parsedQuestions.filter((q) => {
          if (q.number.trim().toLowerCase() === matchedQuestion.number.trim().toLowerCase()) {
            return false;
          }
          const siblingMatch = q.number.trim().match(/^(\d+)/);
          return siblingMatch?.[1] === mainNumberMatch[1];
        })
      : [];

    const relatedContext =
      relatedParts.length > 0
        ? relatedParts.map((q) => `Q${q.number}: ${q.text}`).join('\n')
        : undefined;

    const result = await this.gemini.explainQuestion({
      courseCode: upload.course.code,
      courseName: upload.course.name,
      session: upload.session,
      semester: upload.semester,
      questionNumber: matchedQuestion.number,
      questionText: matchedQuestion.text,
      relatedContext,
      topics: matchedQuestion.topics || [],
      useReasoningModel,
    });

    const saved = await this.prisma.questionExplanation.upsert({
      where: {
        uploadId_questionNumber: {
          uploadId,
          questionNumber: matchedQuestion.number,
        },
      },
      update: {
        status: ExplanationStatus.READY,
        explanationMarkdown: result.explanationMarkdown,
        flagCount: 0,
        modelUsed: result.modelUsed,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      },
      create: {
        uploadId,
        questionNumber: matchedQuestion.number,
        status: ExplanationStatus.READY,
        explanationMarkdown: result.explanationMarkdown,
        modelUsed: result.modelUsed,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      },
      select: {
        id: true,
        uploadId: true,
        questionNumber: true,
        status: true,
        explanationMarkdown: true,
        flagCount: true,
        modelUsed: true,
        updatedAt: true,
      },
    });

    const cacheKey = `ai:explain:${uploadId}:${matchedQuestion.number.toLowerCase()}`;
    await this.redis.set(cacheKey, JSON.stringify(saved), 86400);

    // Track global + per-user usage counters
    const reqKey = this.getTodayKey('requests');
    const usedToday = Number((await this.redis.get(reqKey)) || 0);
    await this.redis.set(reqKey, String(usedToday + 1), 86400);

    const tokenKey = this.getTodayKey('tokens');
    const prevTokens = Number((await this.redis.get(tokenKey)) || 0);
    await this.redis.set(
      tokenKey,
      String(prevTokens + result.inputTokens + result.outputTokens),
      86400,
    );

    if (userLimitKey && prevUserMisses !== undefined) {
      await this.redis.set(userLimitKey, String(prevUserMisses + 1), 86400);
    }

    this.logger.log(
      `P2 explanation saved for ${upload.course.code} Q${matchedQuestion.number} (${result.modelUsed}).`,
    );

    return saved;
  }
}
