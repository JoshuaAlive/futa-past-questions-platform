import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ReportReason, Semester, UploadType } from '@prisma/client';

export class CreateUploadDto {
  @IsString()
  @IsNotEmpty()
  courseId: string;

  @IsEnum(UploadType)
  type: UploadType;

  @IsString()
  @Matches(/^\d{4}\/\d{4}$/, {
    message: 'Academic session must be in format "YYYY/YYYY" (e.g. "2023/2024").',
  })
  session: string;

  @IsEnum(Semester)
  semester: Semester;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  testNumber?: number;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  adminOverride?: boolean;
}

export class UpdateUploadMetadataDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}\/\d{4}$/, {
    message: 'Academic session must be in format "YYYY/YYYY" (e.g. "2023/2024").',
  })
  session?: string;

  @IsOptional()
  @IsEnum(Semester)
  semester?: Semester;

  @IsOptional()
  @IsEnum(UploadType)
  type?: UploadType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  testNumber?: number;
}

export class ReportUploadDto {
  @IsEnum(ReportReason)
  reason: ReportReason;

  @IsOptional()
  @IsString()
  details?: string;
}
