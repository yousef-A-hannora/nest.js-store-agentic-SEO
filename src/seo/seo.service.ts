import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductEntity } from '../products/product.entity';
import { Category } from '../categories/category.entity';
import { ProductCondition } from '../utils/enums';
import type { ResolvedProductSeo, SitemapEntry } from './seo.types';

@Injectable()
export class SeoService {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    private readonly configService: ConfigService,
  ) {}

  getSiteUrl(): string {
    const raw =
      this.configService.get<string>('SITE_URL') ||
      this.configService.get<string>('FRONTEND_URL') ||
      'http://localhost:3001';
    return raw.replace(/\/+$/, '');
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

    const productSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.shortDescription || product.description,
      url: productUrl,
      image: imageUrls,
      offers: {
        '@type': 'Offer',
        url: productUrl,
        priceCurrency: product.currency || 'USD',
        price: Number(product.price),
        availability:
          product.stock > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        itemCondition: `https://schema.org/${product.condition || ProductCondition.NEW}`,
      },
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
