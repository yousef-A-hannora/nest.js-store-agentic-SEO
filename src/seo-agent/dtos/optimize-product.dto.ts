import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SeoStatus } from '../../utils/enums';

export class OptimizeProductDto {
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean = true;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  targetLocale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  targetCountry?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  maxCostUsd?: number;

  @IsOptional()
  @IsBoolean()
  force?: boolean = false;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  instructions?: string;
}

export class OptimizeBatchDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 5;

  @IsOptional()
  @IsEnum(SeoStatus)
  status?: SeoStatus = SeoStatus.PENDING;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean = true;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  maxCostUsd?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  targetLocale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  targetCountry?: string;

  @IsOptional()
  @IsBoolean()
  force?: boolean = false;
}
