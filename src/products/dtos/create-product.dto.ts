import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductCondition, SeoStatus } from '../../utils/enums';

export class ProductImageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  url: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  alt: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class ProductFaqDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  question: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  answer: string;
}

export class CreateProductDTO {
  @IsString()
  @IsNotEmpty()
  @Length(3, 100)
  title: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @IsNumber()
  @IsPositive()
  price: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  compareAtPrice?: number;

  @IsOptional()
  @IsString()
  @Length(3, 10)
  currency?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsString()
  @Length(2, 64)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  gtin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand?: string;

  @IsOptional()
  @IsEnum(ProductCondition)
  condition?: ProductCondition;

  @IsOptional()
  @IsString()
  @Length(2, 140)
  slug?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  thumbnailUrl?: string;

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
  @IsObject()
  specifications?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductFaqDto)
  faqs?: ProductFaqDto[];

  @IsOptional()
  @IsInt()
  @IsPositive()
  categoryId?: number;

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
  @IsString()
  @MaxLength(20)
  targetLocale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  targetCountry?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  highlights?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  useCases?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(140)
  h1Title?: string;

  @IsOptional()
  @IsDateString()
  priceValidUntil?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  relatedProductIds?: number[];
}
