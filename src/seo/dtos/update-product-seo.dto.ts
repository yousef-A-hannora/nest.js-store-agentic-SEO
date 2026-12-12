import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ProductFaqDto,
  ProductImageDto,
} from '../../products/dtos/create-product.dto';
import { SeoStatus } from '../../utils/enums';

export class UpdateProductSeoDto {
  @IsOptional()
  @IsString()
  @MaxLength(70)
  metaTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(170)
  metaDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  focusKeyword?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  canonicalUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  robots?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ogTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  ogDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  ogImage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  h1Title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  thumbnailAlt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images?: ProductImageDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  highlights?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  useCases?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductFaqDto)
  faqs?: ProductFaqDto[];

  @IsOptional()
  @IsObject()
  specifications?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  relatedProductIds?: number[];

  @IsOptional()
  @IsDateString()
  priceValidUntil?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  targetLocale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  targetCountry?: string;

  @IsOptional()
  @IsString()
  @Length(2, 140)
  slug?: string;

  @IsOptional()
  @IsEnum(SeoStatus)
  seoStatus?: SeoStatus;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  seoScore?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  seoAuditNotes?: string[];

  @IsOptional()
  @IsBoolean()
  force?: boolean;
}
