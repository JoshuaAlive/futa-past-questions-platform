import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PDFDocument } from 'pdf-lib';

export interface ProcessedFileResult {
  buffer: Buffer;
  fileHash: string;
  fileSize: number;
  mimeType: string;
  originalName: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // DOCX
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // PPTX
]);

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly isCloudinaryConfigured: boolean;
  private readonly maxFileSizeBytes: number;
  private readonly localUploadsDir: string;

  constructor() {
    const maxMb = Number(process.env.MAX_FILE_SIZE_MB || 10);
    this.maxFileSizeBytes = maxMb * 1024 * 1024;
    this.localUploadsDir = path.join(process.cwd(), 'uploads');

    if (!fs.existsSync(this.localUploadsDir)) {
      fs.mkdirSync(this.localUploadsDir, { recursive: true });
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (cloudName && apiKey && apiSecret) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
      this.isCloudinaryConfigured = true;
      this.logger.log('Cloudinary CDN storage configured');
    } else {
      this.isCloudinaryConfigured = false;
      this.logger.log('Cloudinary credentials not set; serving uploads from local /uploads directory');
    }
  }

  /**
   * Validates file rules (FR-23): PDF, JPG, PNG, DOCX, PPTX, max 10 MB per file.
   * If multiple images are provided, combines them into a single PDF automatically.
   * Computes SHA-256 hash of the final file buffer (FR-25).
   */
  async prepareAndHashFiles(files: Express.Multer.File[]): Promise<ProcessedFileResult> {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file is required for upload.');
    }

    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        throw new BadRequestException(
          `Unsupported file type "${file.mimetype}". Allowed formats: PDF, JPG, PNG, DOCX, PPTX.`,
        );
      }
      if (file.size > this.maxFileSizeBytes) {
        const maxMb = this.maxFileSizeBytes / (1024 * 1024);
        throw new BadRequestException(
          `File "${file.originalname}" exceeds the maximum allowed size of ${maxMb} MB.`,
        );
      }
    }

    // If multiple files are uploaded, they must all be images (JPG/PNG) to be combined into a single PDF (FR-23)
    if (files.length > 1) {
      const allImages = files.every((f) => f.mimetype === 'image/jpeg' || f.mimetype === 'image/jpg' || f.mimetype === 'image/png');
      if (!allImages) {
        throw new BadRequestException(
          'Multiple files can only be uploaded together when combining multiple images (JPG/PNG) into a single PDF.',
        );
      }

      const pdfDoc = await PDFDocument.create();
      for (const imgFile of files) {
        const image =
          imgFile.mimetype === 'image/png'
            ? await pdfDoc.embedPng(imgFile.buffer)
            : await pdfDoc.embedJpg(imgFile.buffer);

        const page = pdfDoc.addPage([image.width, image.height]);
        page.drawImage(image, {
          x: 0,
          y: 0,
          width: image.width,
          height: image.height,
        });
      }

      const pdfBytes = await pdfDoc.save();
      const buffer = Buffer.from(pdfBytes);
      const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

      return {
        buffer,
        fileHash,
        fileSize: buffer.length,
        mimeType: 'application/pdf',
        originalName: 'combined-scan.pdf',
      };
    }

    // Single file
    const single = files[0];
    const fileHash = crypto.createHash('sha256').update(single.buffer).digest('hex');
    return {
      buffer: single.buffer,
      fileHash,
      fileSize: single.size,
      mimeType: single.mimetype,
      originalName: single.originalname,
    };
  }

  /**
   * Uploads buffer to Cloudinary CDN or local static storage.
   */
  async uploadFile(processed: ProcessedFileResult, folder = 'futa-digitalpq'): Promise<string> {
    if (this.isCloudinaryConfigured) {
      return new Promise<string>((resolve, reject) => {
        const resourceType =
          processed.mimeType.startsWith('image/') || processed.mimeType === 'application/pdf'
            ? 'auto'
            : 'raw';

        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder,
            resource_type: resourceType,
            public_id: `${processed.fileHash.slice(0, 16)}-${Date.now()}`,
          },
          (error, result) => {
            if (error || !result) {
              return reject(new BadRequestException(`Cloud storage upload failed: ${error?.message}`));
            }
            resolve(result.secure_url);
          },
        );
        uploadStream.end(processed.buffer);
      });
    }

    // Local fallback
    const ext = path.extname(processed.originalName) || this.extensionFromMime(processed.mimeType);
    const filename = `${processed.fileHash.slice(0, 16)}-${Date.now()}${ext}`;
    const fullPath = path.join(this.localUploadsDir, filename);
    await fs.promises.writeFile(fullPath, processed.buffer);

    const port = process.env.PORT || 4000;
    const baseUrl = process.env.BACKEND_PUBLIC_URL || `http://localhost:${port}`;
    return `${baseUrl}/uploads/${filename}`;
  }

  private extensionFromMime(mimeType: string): string {
    switch (mimeType) {
      case 'application/pdf':
        return '.pdf';
      case 'image/jpeg':
      case 'image/jpg':
        return '.jpg';
      case 'image/png':
        return '.png';
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        return '.docx';
      case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
        return '.pptx';
      default:
        return '.bin';
    }
  }
}
