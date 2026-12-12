import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SeoService } from './seo.service';
import { ProductEntity } from '../products/product.entity';
import { Category } from '../categories/category.entity';
import { SlugRedirect } from './slug-redirect.entity';
import { ProductCondition, SeoStatus } from '../utils/enums';
import * as redisUtils from '../utils/redis';

describe('SeoService', () => {
  let service: SeoService;
  let productRepo: {
    find: jest.Mock;
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let categoryRepo: { find: jest.Mock };
  let redirectRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let invalidateSpy: jest.SpyInstance;

  beforeEach(async () => {
    productRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(<T>(v: T) => Promise.resolve(v)),
    };
    categoryRepo = { find: jest.fn() };
    redirectRepo = {
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T extends object>(v: T) =>
        Promise.resolve({ id: 1, ...v }),
      ),
      update: jest.fn(),
      delete: jest.fn(),
    };
    invalidateSpy = jest
      .spyOn(redisUtils, 'invalidateCacheByPrefix')
      .mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeoService,
        { provide: getRepositoryToken(ProductEntity), useValue: productRepo },
        { provide: getRepositoryToken(Category), useValue: categoryRepo },
        { provide: getRepositoryToken(SlugRedirect), useValue: redirectRepo },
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

  afterEach(() => {
    jest.restoreAllMocks();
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

  it('builds JSON-LD structured data including priceValidUntil, BreadcrumbList, and FAQPage', () => {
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
      priceValidUntil: new Date('2027-01-31T00:00:00Z'),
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
    const offer = productLd.offers as Record<string, unknown>;
    expect(productLd['@type']).toBe('Product');
    expect(productLd.brand).toEqual({ '@type': 'Brand', name: 'HyperAudio' });
    expect(offer.availability).toBe('https://schema.org/InStock');
    expect(offer.priceValidUntil).toBe('2027-01-31');

    const breadcrumbLd = ld.breadcrumb as { itemListElement: unknown[] };
    expect(breadcrumbLd.itemListElement).toHaveLength(4);
    expect(ld.faq).toBeDefined();
  });

  it('calculates SEO score and audits active products', async () => {
    productRepo.find.mockResolvedValue([
      {
        id: 1,
        title: 'Pro Keyboard',
        slug: 'pro-keyboard',
        seoStatus: SeoStatus.PENDING,
        seoLastOptimizedAt: null,
        targetLocale: 'en-US',
        targetCountry: 'US',
        metaTitle: 'Pro Mechanical Keyboard for Coding & Gaming',
        metaDescription:
          'Shop the Pro Mechanical Keyboard featuring tactile switches, aluminum frame, USB-C connectivity, and RGB backlight for home and office.',
        focusKeyword: 'mechanical keyboard',
        brand: 'KeyCraft',
        thumbnailUrl: 'https://cdn.example.com/kb.jpg',
        thumbnailAlt: 'Pro mechanical keyboard',
        images: [{ url: 'https://cdn.example.com/kb2.jpg', alt: 'Side view' }],
        shortDescription: 'Tactile mechanical keyboard',
        highlights: ['Hot-swappable switches'],
        useCases: ['programming'],
        faqs: [{ question: 'Wired?', answer: 'Yes, USB-C.' }],
        specifications: { layout: 'TKL' },
      },
    ]);

    const audit = await service.auditProducts();
    expect(audit.total).toBe(1);
    expect(audit.items[0].score).toBe(100);
    expect(audit.items[0].issues).toEqual([]);
  });

  it('rejects updating LOCKED product SEO without force, and allows override with force=true', async () => {
    const lockedProduct = {
      id: 5,
      title: 'Locked Item',
      description: 'Locked description',
      slug: 'old-slug',
      seoStatus: SeoStatus.LOCKED,
      images: [],
      keywords: [],
      highlights: [],
      useCases: [],
      faqs: [],
      specifications: {},
    } as unknown as ProductEntity;

    productRepo.findOne.mockResolvedValue(lockedProduct);

    await expect(
      service.updateProductSeo(5, { metaTitle: 'New Title Attempt' }),
    ).rejects.toThrow(ConflictException);

    productRepo.findOne
      .mockResolvedValueOnce(lockedProduct)
      .mockResolvedValueOnce(null);
    redirectRepo.findOne.mockResolvedValueOnce(null);

    const updated = await service.updateProductSeo(5, {
      force: true,
      slug: 'New SEO Slug',
      metaTitle: 'Optimized SEO Title For Locked Item',
      highlights: ['Fast shipping'],
    });

    expect(redirectRepo.update).toHaveBeenCalledWith(
      { entityType: 'product', newSlug: 'old-slug' },
      { newSlug: 'new-seo-slug' },
    );
    expect(redirectRepo.delete).toHaveBeenCalledWith({
      entityType: 'product',
      oldSlug: 'new-seo-slug',
    });
    expect(redirectRepo.save).toHaveBeenCalled();
    expect(updated.slug).toBe('new-seo-slug');
    expect(updated.seoStatus).toBe(SeoStatus.OPTIMIZED);
    expect(updated.seoLastOptimizedAt).toBeInstanceOf(Date);
    expect(invalidateSpy).toHaveBeenCalledWith('products:');
  });

  it('throws NotFoundException when redirect is missing and returns redirect when present', async () => {
    redirectRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.findRedirect('missing-slug')).rejects.toThrow(
      NotFoundException,
    );

    const redirect = {
      id: 1,
      oldSlug: 'old-slug',
      newSlug: 'new-slug',
      statusCode: 301,
    };
    redirectRepo.findOne.mockResolvedValueOnce(redirect);
    await expect(service.findRedirect('old-slug')).resolves.toEqual(redirect);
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
