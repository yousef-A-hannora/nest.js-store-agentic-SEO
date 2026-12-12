import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { z } from 'zod';
import { productService } from '../products/products.service';
import { SeoService } from '../seo/seo.service';
import { CategoriesService } from '../categories/categories.service';
import { SeoStatus } from '../utils/enums';
import { UpdateProductSeoDto } from '../seo/dtos/update-product-seo.dto';

export interface StoreToolExecutionOptions {
  dryRun?: boolean;
  force?: boolean;
}

export interface StoreToolDefinition<
  TShape extends z.ZodRawShape = z.ZodRawShape,
> {
  name: string;
  description: string;
  inputSchema: z.ZodObject<TShape>;
  execute: (
    args: z.infer<z.ZodObject<TShape>>,
    options?: StoreToolExecutionOptions,
  ) => Promise<unknown>;
}

const listProductsSchema = z.object({
  page: z.number().int().min(1).optional().describe('Page number (default 1)'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe('Items per page (max 50)'),
  search: z.string().optional().describe('Search keyword in title/description'),
  categorySlug: z.string().optional().describe('Filter by category slug'),
  inStock: z.boolean().optional().describe('Only include products in stock'),
});

const getProductSchema = z.object({
  id: z.number().int().min(1).optional().describe('Numeric product ID'),
  slug: z.string().optional().describe('Product URL slug'),
});

const auditProductsSeoSchema = z.object({
  status: z
    .nativeEnum(SeoStatus)
    .optional()
    .describe('Optional filter: pending, optimized, needs_review, locked'),
});

const productImageSchema = z.object({
  url: z.string().max(500),
  alt: z.string().max(200),
  title: z.string().max(200).optional(),
});

const productFaqSchema = z.object({
  question: z.string().max(300),
  answer: z.string().max(1000),
});

const updateProductSeoSchema = z.object({
  productId: z.number().int().min(1).describe('Target product ID'),
  metaTitle: z.string().max(70).optional(),
  metaDescription: z.string().max(170).optional(),
  focusKeyword: z.string().max(100).optional(),
  keywords: z.array(z.string()).optional(),
  canonicalUrl: z.string().max(500).optional(),
  robots: z.string().max(50).optional(),
  ogTitle: z.string().max(100).optional(),
  ogDescription: z.string().max(200).optional(),
  ogImage: z.string().max(500).optional(),
  h1Title: z.string().max(140).optional(),
  shortDescription: z.string().max(300).optional(),
  thumbnailAlt: z.string().max(200).optional(),
  images: z.array(productImageSchema).optional(),
  highlights: z.array(z.string()).optional(),
  useCases: z.array(z.string()).optional(),
  faqs: z.array(productFaqSchema).optional(),
  specifications: z.record(z.string(), z.string()).optional(),
  relatedProductIds: z.array(z.number().int()).optional(),
  priceValidUntil: z.string().optional(),
  targetLocale: z.string().max(20).optional(),
  targetCountry: z.string().max(10).optional(),
  slug: z.string().min(2).max(140).optional(),
  seoStatus: z.nativeEnum(SeoStatus).optional(),
  seoScore: z.number().int().min(0).max(100).optional(),
  seoAuditNotes: z.array(z.string()).optional(),
  force: z.boolean().optional(),
});

const emptySchema = z.object({});

@Injectable()
export class McpToolsService {
  constructor(
    private readonly productsService: productService,
    private readonly seoService: SeoService,
    private readonly categoriesService: CategoriesService,
  ) {}

  getToolDefinitions(): StoreToolDefinition[] {
    return [
      {
        name: 'list_products',
        description:
          'List store products with optional pagination, keyword search, category slug filter, and stock filter.',
        inputSchema: listProductsSchema,
        execute: async (args) => {
          const input = args as z.infer<typeof listProductsSchema>;
          return this.productsService.getAll(input);
        },
      },
      {
        name: 'get_product',
        description:
          'Get full details, reviews summary, resolved SEO metadata, and JSON-LD structured data for a product by id or slug.',
        inputSchema: getProductSchema,
        execute: async (args) => {
          const input = args as z.infer<typeof getProductSchema>;
          if (input.id !== undefined) {
            return this.productsService.getOneBy(input.id);
          }
          if (input.slug) {
            return this.productsService.getOneBySlug(input.slug);
          }
          throw new BadRequestException(
            'Either id or slug must be provided to get_product',
          );
        },
      },
      {
        name: 'audit_products_seo',
        description:
          'Audit active products for SEO completeness, returning score (0-100) and specific SEO issues per product.',
        inputSchema: auditProductsSeoSchema,
        execute: async (args) => {
          const input = args as z.infer<typeof auditProductsSeoSchema>;
          return this.seoService.auditProducts(input.status);
        },
      },
      {
        name: 'update_product_seo',
        description:
          'Update a product SEO metadata, Open Graph tags, AI-visibility highlights/useCases/FAQs, image alt texts, or slug (automatically creating a 301 redirect). Respects LOCKED seoStatus unless force=true.',
        inputSchema: updateProductSeoSchema,
        execute: async (args, options) => {
          const input = args as z.infer<typeof updateProductSeoSchema>;
          const { productId, ...dtoFields } = input;
          const dto: UpdateProductSeoDto = {
            ...dtoFields,
            force: options?.force ?? dtoFields.force,
          };

          if (options?.dryRun) {
            const product = await this.productsService.getOneBy(productId);
            if (product.seoStatus === SeoStatus.LOCKED && !dto.force) {
              throw new ConflictException(
                'Product SEO is locked. Pass force=true to override.',
              );
            }
            return {
              dryRun: true,
              productId,
              currentSlug: product.slug,
              proposedChanges: dto,
            };
          }

          return this.seoService.updateProductSeo(productId, dto);
        },
      },
      {
        name: 'list_categories',
        description:
          'List all store categories with their slugs and SEO metadata.',
        inputSchema: emptySchema,
        execute: async () => this.categoriesService.findAll(),
      },
      {
        name: 'get_sitemap',
        description:
          'Return all indexable URLs (homepage, categories, active products) in the store sitemap.',
        inputSchema: emptySchema,
        execute: async () => this.seoService.getSitemapEntries(),
      },
    ];
  }
}
