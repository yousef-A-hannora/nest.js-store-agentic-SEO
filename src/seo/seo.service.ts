import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { ProductEntity } from '../products/product.entity';
import { Category } from '../categories/category.entity';
import { SlugRedirect } from './slug-redirect.entity';
import { ProductCondition, SeoStatus } from '../utils/enums';
import { invalidateCacheByPrefix } from '../utils/redis';
import { UpdateProductSeoDto } from './dtos/update-product-seo.dto';
import type { ResolvedProductSeo, SitemapEntry } from './seo.types';

@Injectable()
export class SeoService {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(SlugRedirect)
    private readonly redirectRepo: Repository<SlugRedirect>,
    private readonly configService: ConfigService,
  ) {}

  getSiteUrl(): string {
    const raw =
      this.configService.get<string>('SITE_URL') ||
      this.configService.get<string>('FRONTEND_URL') ||
      'http://localhost:3001';
    return raw.replace(/\/+$/, '');
  }

  private toSlug(text: string): string {
    const clean = text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return clean || 'product';
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  buildProductSeoMetadata(product: ProductEntity): ResolvedProductSeo {
    const siteUrl = this.getSiteUrl();
    const productPath = `/products/${product.slug ?? product.id}`;
    const canonicalUrl = product.canonicalUrl || `${siteUrl}${productPath}`;
    const title = product.metaTitle || product.title;
    const rawDesc = product.shortDescription || product.description || '';
    const description =
      product.metaDescription ||
      (rawDesc.length > 160 ? `${rawDesc.slice(0, 157)}...` : rawDesc);
    const robots =
      product.robots ||
      (product.isActive ? 'index, follow' : 'noindex, follow');
    const keywords =
      product.keywords && product.keywords.length > 0
        ? product.keywords
        : product.focusKeyword
          ? [product.focusKeyword]
          : [];
    const primaryImage =
      product.ogImage ||
      product.thumbnailUrl ||
      product.images?.[0]?.url ||
      null;

    return {
      title,
      description,
      canonicalUrl,
      robots,
      keywords,
      openGraph: {
        title: product.ogTitle || title,
        description: product.ogDescription || description,
        image: primaryImage,
        url: canonicalUrl,
        type: 'product',
      },
      twitter: {
        card: primaryImage ? 'summary_large_image' : 'summary',
        title: product.ogTitle || title,
        description: product.ogDescription || description,
        image: primaryImage,
      },
    };
  }

  buildProductStructuredData(
    product: ProductEntity,
    stats: { averageRating: number; reviewCount: number },
  ) {
    const siteUrl = this.getSiteUrl();
    const productUrl =
      product.canonicalUrl ||
      `${siteUrl}/products/${product.slug ?? product.id}`;

    const imageUrls: string[] = [];
    if (product.thumbnailUrl) {
      imageUrls.push(product.thumbnailUrl);
    }
    if (Array.isArray(product.images)) {
      for (const img of product.images) {
        if (img?.url && !imageUrls.includes(img.url)) {
          imageUrls.push(img.url);
        }
      }
    }

    const offer: Record<string, unknown> = {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: product.currency || 'USD',
      price: Number(product.price),
      availability:
        product.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: `https://schema.org/${product.condition || ProductCondition.NEW}`,
    };

    if (product.priceValidUntil) {
      offer.priceValidUntil = new Date(product.priceValidUntil)
        .toISOString()
        .split('T')[0];
    }

    const productSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.shortDescription || product.description,
      url: productUrl,
      image: imageUrls,
      offers: offer,
    };

    if (product.sku) {
      productSchema.sku = product.sku;
    }
    if (product.gtin) {
      productSchema.gtin = product.gtin;
    }
    if (product.brand) {
      productSchema.brand = {
        '@type': 'Brand',
        name: product.brand,
      };
    }
    if (stats.reviewCount > 0) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: stats.averageRating,
        reviewCount: stats.reviewCount,
      };
    }

    const breadcrumbItems: Array<Record<string, unknown>> = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: siteUrl,
      },
    ];

    if (product.category?.parent) {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: breadcrumbItems.length + 1,
        name: product.category.parent.name,
        item: `${siteUrl}/categories/${product.category.parent.slug}`,
      });
    }

    if (product.category) {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: breadcrumbItems.length + 1,
        name: product.category.name,
        item: `${siteUrl}/categories/${product.category.slug}`,
      });
    }

    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: product.title,
      item: productUrl,
    });

    const breadcrumbSchema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    };

    const result: Record<string, unknown> = {
      product: productSchema,
      breadcrumb: breadcrumbSchema,
    };

    if (Array.isArray(product.faqs) && product.faqs.length > 0) {
      result.faq = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: product.faqs.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      };
    }

    return result;
  }

  calculateSeoScore(product: ProductEntity): {
    score: number;
    issues: string[];
  } {
    let score = 0;
    const issues: string[] = [];

    const metaTitleLen = product.metaTitle?.trim().length ?? 0;
    if (metaTitleLen >= 30 && metaTitleLen <= 70) {
      score += 10;
    } else {
      issues.push('metaTitle should be 30-70 characters');
    }

    const metaDescLen = product.metaDescription?.trim().length ?? 0;
    if (metaDescLen >= 100 && metaDescLen <= 170) {
      score += 10;
    } else {
      issues.push('metaDescription should be 100-170 characters');
    }

    if (product.slug && !/\d{10,}/.test(product.slug)) {
      score += 10;
    } else {
      issues.push('slug is missing or contains raw timestamp');
    }

    if (product.focusKeyword?.trim()) {
      score += 10;
    } else {
      issues.push('focusKeyword is missing');
    }

    if (product.brand?.trim()) {
      score += 10;
    } else {
      issues.push('brand is missing');
    }

    if (product.thumbnailUrl?.trim() && product.thumbnailAlt?.trim()) {
      score += 10;
    } else {
      issues.push('thumbnailUrl and thumbnailAlt are required');
    }

    const hasValidImages =
      Array.isArray(product.images) &&
      product.images.length > 0 &&
      product.images.every((img) => Boolean(img?.url && img?.alt?.trim()));
    if (hasValidImages) {
      score += 10;
    } else {
      issues.push('gallery images with alt text are missing');
    }

    if (product.shortDescription?.trim()) {
      score += 10;
    } else {
      issues.push('shortDescription is missing');
    }

    if (
      (Array.isArray(product.highlights) && product.highlights.length > 0) ||
      (Array.isArray(product.useCases) && product.useCases.length > 0)
    ) {
      score += 10;
    } else {
      issues.push('highlights or useCases are missing for AI visibility');
    }

    const hasSpecs =
      product.specifications && Object.keys(product.specifications).length > 0;
    if ((Array.isArray(product.faqs) && product.faqs.length > 0) || hasSpecs) {
      score += 10;
    } else {
      issues.push('faqs or specifications are missing');
    }

    return { score, issues };
  }

  async recordSlugRedirect(
    oldSlug: string,
    newSlug: string,
    entityType = 'product',
  ): Promise<void> {
    if (!oldSlug || oldSlug === newSlug) {
      return;
    }

    await this.redirectRepo.update(
      { entityType, newSlug: oldSlug },
      { newSlug },
    );

    await this.redirectRepo.delete({ entityType, oldSlug: newSlug });

    const existing = await this.redirectRepo.findOne({
      where: { entityType, oldSlug },
    });
    if (existing) {
      existing.newSlug = newSlug;
      existing.statusCode = 301;
      await this.redirectRepo.save(existing);
      return;
    }

    const redirect = this.redirectRepo.create({
      entityType,
      oldSlug,
      newSlug,
      statusCode: 301,
    });
    await this.redirectRepo.save(redirect);
  }

  async findRedirectOrNull(
    oldSlug: string,
    entityType = 'product',
  ): Promise<SlugRedirect | null> {
    return this.redirectRepo.findOne({ where: { entityType, oldSlug } });
  }

  async findRedirect(
    oldSlug: string,
    entityType = 'product',
  ): Promise<SlugRedirect> {
    const redirect = await this.findRedirectOrNull(oldSlug, entityType);
    if (!redirect) {
      throw new NotFoundException('Redirect not found');
    }
    return redirect;
  }

  async auditProducts(status?: SeoStatus) {
    const where = status
      ? { isActive: true, seoStatus: status }
      : { isActive: true };
    const products = await this.productRepo.find({
      where,
      order: { updatedAt: 'DESC' },
    });

    const items = products.map((product) => {
      const audit = this.calculateSeoScore(product);
      return {
        id: product.id,
        title: product.title,
        slug: product.slug,
        seoStatus: product.seoStatus,
        seoLastOptimizedAt: product.seoLastOptimizedAt,
        targetLocale: product.targetLocale,
        targetCountry: product.targetCountry,
        score: audit.score,
        issues: audit.issues,
      };
    });

    return {
      total: items.length,
      items,
    };
  }

  async updateProductSeo(productId: number, dto: UpdateProductSeoDto) {
    const product = await this.productRepo.findOne({
      where: { id: productId },
      relations: { category: { parent: true } },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (product.seoStatus === SeoStatus.LOCKED && !dto.force) {
      throw new ConflictException(
        'Product SEO is locked. Pass force=true to override.',
      );
    }

    const { force: _force, slug, priceValidUntil, ...rest } = dto;
    void _force;

    if (slug !== undefined && slug !== product.slug) {
      const normalizedSlug = this.toSlug(slug);
      const conflict = await this.productRepo.findOne({
        where: { slug: normalizedSlug, id: Not(productId) },
      });
      if (conflict) {
        throw new ConflictException('Slug is already in use');
      }
      if (product.slug && product.slug !== normalizedSlug) {
        await this.recordSlugRedirect(product.slug, normalizedSlug);
      }
      product.slug = normalizedSlug;
    }

    Object.assign(product, rest);

    if (priceValidUntil !== undefined) {
      product.priceValidUntil = new Date(priceValidUntil);
    }

    const audit = this.calculateSeoScore(product);
    product.seoScore = dto.seoScore ?? audit.score;
    product.seoAuditNotes = dto.seoAuditNotes ?? audit.issues;
    product.seoLastOptimizedAt = new Date();
    product.seoStatus = dto.seoStatus ?? SeoStatus.OPTIMIZED;

    const saved = await this.productRepo.save(product);
    await invalidateCacheByPrefix('products:');

    return {
      ...saved,
      seo: this.buildProductSeoMetadata(saved),
      structuredData: this.buildProductStructuredData(saved, {
        averageRating: 0,
        reviewCount: 0,
      }),
    };
  }

  async getSitemapEntries(): Promise<SitemapEntry[]> {
    const siteUrl = this.getSiteUrl();
    const nowIso = new Date().toISOString();

    const [categories, products] = await Promise.all([
      this.categoryRepo.find({ order: { updatedAt: 'DESC' } }),
      this.productRepo.find({
        where: { isActive: true },
        order: { updatedAt: 'DESC' },
      }),
    ]);

    const entries: SitemapEntry[] = [
      {
        loc: siteUrl,
        lastmod: nowIso,
        changefreq: 'daily',
        priority: 1.0,
      },
    ];

    for (const category of categories) {
      if ((category.robots || '').toLowerCase().includes('noindex')) {
        continue;
      }
      entries.push({
        loc: `${siteUrl}/categories/${category.slug}`,
        lastmod: (category.updatedAt ?? new Date()).toISOString(),
        changefreq: 'weekly',
        priority: 0.7,
      });
    }

    for (const product of products) {
      if ((product.robots || '').toLowerCase().includes('noindex')) {
        continue;
      }
      entries.push({
        loc: `${siteUrl}/products/${product.slug ?? product.id}`,
        lastmod: (product.updatedAt ?? new Date()).toISOString(),
        changefreq: 'daily',
        priority: 0.8,
      });
    }

    return entries;
  }

  async generateSitemapXml(): Promise<string> {
    const entries = await this.getSitemapEntries();
    const urlNodes = entries
      .map(
        (entry) =>
          `  <url>\n    <loc>${this.escapeXml(entry.loc)}</loc>\n    <lastmod>${this.escapeXml(entry.lastmod)}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority.toFixed(1)}</priority>\n  </url>`,
      )
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>`;
  }

  generateRobotsTxt(): string {
    const siteUrl = this.getSiteUrl();
    return [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/auth/',
      'Disallow: /api/cart/',
      'Disallow: /api/orders/',
      'Disallow: /api/payments/',
      'Disallow: /api/addresses/',
      `Sitemap: ${siteUrl}/sitemap.xml`,
    ].join('\n');
  }
}
