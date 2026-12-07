import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateClassRepRequestDto {
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsString()
  @IsNotEmpty()
  matricNumber: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsNotEmpty()
  departmentId: string;

  @Type(() => Number)
  @IsInt()
  @IsIn([200, 300, 400, 500])
  level: number;

  @IsString()
  @IsNotEmpty()
  session: string; // e.g. "2023/2024"

  @IsOptional()
  @IsString()
  note?: string;
}

export class ReviewClassRepRequestDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  reason?: string;
}

export class RevokeClassRepDto {
  @IsOptional()
  @IsString()
  reason?: string;
}
