import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SeoService } from './seo.service';
import { ProductEntity } from '../products/product.entity';
import { Category } from '../categories/category.entity';
import { ProductCondition } from '../utils/enums';

describe('SeoService', () => {
  let service: SeoService;
  let productRepo: { find: jest.Mock };
  let categoryRepo: { find: jest.Mock };

  beforeEach(async () => {
    productRepo = { find: jest.fn() };
    categoryRepo = { find: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeoService,
        { provide: getRepositoryToken(ProductEntity), useValue: productRepo },
        { provide: getRepositoryToken(Category), useValue: categoryRepo },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'SITE_URL' ? 'https://store.example.com/' : undefined,
            ),
          },
        },
      ],
    }).compile();

    service = module.get(SeoService);
  });

  it('builds resolved SEO metadata with smart fallbacks', () => {
    const product = {
      id: 10,
      title: 'Wireless Mouse',
      description: 'Ergonomic mouse with silent clicks.',
      shortDescription: 'Ergonomic silent wireless mouse.',
      slug: 'wireless-mouse',
      isActive: true,
      thumbnailUrl: 'https://cdn.example.com/mouse.jpg',
      images: [],
      focusKeyword: 'wireless mouse',
      keywords: [],
      robots: 'index, follow',
    } as unknown as ProductEntity;

    const seo = service.buildProductSeoMetadata(product);
    expect(seo.title).toBe('Wireless Mouse');
    expect(seo.description).toBe('Ergonomic silent wireless mouse.');
    expect(seo.canonicalUrl).toBe(
      'https://store.example.com/products/wireless-mouse',
    );
    expect(seo.keywords).toEqual(['wireless mouse']);
    expect(seo.openGraph.image).toBe('https://cdn.example.com/mouse.jpg');
    expect(seo.twitter.card).toBe('summary_large_image');
  });

  it('builds JSON-LD structured data for Product, BreadcrumbList, and FAQPage', () => {
    const product = {
      id: 11,
      title: 'Gaming Headset',
      description: 'Surround sound gaming headset',
      shortDescription: '7.1 surround sound headset',
      slug: 'gaming-headset',
      sku: 'GH-01',
      gtin: '1234567890123',
      brand: 'HyperAudio',
      price: 79.99,
      currency: 'USD',
      stock: 5,
      condition: ProductCondition.NEW,
      thumbnailUrl: 'https://cdn.example.com/headset.jpg',
      images: [{ url: 'https://cdn.example.com/headset-2.jpg', alt: 'Side' }],
      category: {
        name: 'Headsets',
        slug: 'headsets',
        parent: { name: 'Audio', slug: 'audio' },
      },
      faqs: [{ question: 'Does it work on PS5?', answer: 'Yes, via USB.' }],
    } as unknown as ProductEntity;

    const ld = service.buildProductStructuredData(product, {
      averageRating: 4.8,
      reviewCount: 15,
    });

    const productLd = ld.product as Record<string, unknown>;
    expect(productLd['@type']).toBe('Product');
    expect(productLd.brand).toEqual({ '@type': 'Brand', name: 'HyperAudio' });
    expect(productLd.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.8,
      reviewCount: 15,
    });
    expect((productLd.offers as Record<string, unknown>).availability).toBe(
      'https://schema.org/InStock',
    );

    const breadcrumbLd = ld.breadcrumb as { itemListElement: unknown[] };
    expect(breadcrumbLd.itemListElement).toHaveLength(4);
    expect(ld.faq).toBeDefined();
  });

  it('generates sitemap.xml filtering noindex items and escaping XML chars', async () => {
    categoryRepo.find.mockResolvedValue([
      {
        slug: 'books&media',
        robots: 'index, follow',
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
      {
        slug: 'hidden',
        robots: 'noindex, nofollow',
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    productRepo.find.mockResolvedValue([
      {
        id: 1,
        slug: 'clean-product',
        robots: 'index, follow',
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      },
      {
        id: 2,
        slug: 'private-product',
        robots: 'noindex',
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      },
    ]);

    const xml = await service.generateSitemapXml();
    expect(xml).toContain(
      'https://store.example.com/categories/books&amp;media',
    );
    expect(xml).toContain('https://store.example.com/products/clean-product');
    expect(xml).not.toContain('hidden');
    expect(xml).not.toContain('private-product');
  });

  it('generates robots.txt with sitemap URL', () => {
    const robots = service.generateRobotsTxt();
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Disallow: /api/orders/');
    expect(robots).toContain('Sitemap: https://store.example.com/sitemap.xml');
  });
});
