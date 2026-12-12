import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { productService } from './products.service';
import { ProductEntity } from './product.entity';
import { Category } from '../categories/category.entity';
import { Review } from '../Reviews/reviews.entity';
import { roles } from '../utils/enums';
import * as redisUtils from '../utils/redis';
import { SeoService } from '../seo/seo.service';

describe('productService', () => {
  let service: productService;
  let qb: {
    leftJoinAndSelect: jest.Mock;
    where: jest.Mock;
    andWhere: jest.Mock;
    orderBy: jest.Mock;
    skip: jest.Mock;
    take: jest.Mock;
    getManyAndCount: jest.Mock;
  };
  let productRepo: {
    createQueryBuilder: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    remove: jest.Mock;
  };
  let categoryRepo: { findOne: jest.Mock };
  let reviewRepo: { find: jest.Mock };
  let seoService: {
    buildProductSeoMetadata: jest.Mock;
    buildProductStructuredData: jest.Mock;
    findRedirectOrNull: jest.Mock;
    recordSlugRedirect: jest.Mock;
  };
  let invalidateSpy: jest.SpyInstance;

  beforeEach(async () => {
    qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    productRepo = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T extends object>(v: T) =>
        Promise.resolve({ id: 1, ...v }),
      ),
      remove: jest.fn(),
    };
    categoryRepo = { findOne: jest.fn() };
    reviewRepo = { find: jest.fn() };
    seoService = {
      buildProductSeoMetadata: jest.fn().mockReturnValue({
        title: 'SEO Title',
        canonicalUrl: 'https://store.example.com/products/mouse',
      }),
      buildProductStructuredData: jest.fn().mockReturnValue({
        product: { '@type': 'Product' },
      }),
      findRedirectOrNull: jest.fn().mockResolvedValue(null),
      recordSlugRedirect: jest.fn().mockResolvedValue(undefined),
    };
    invalidateSpy = jest
      .spyOn(redisUtils, 'invalidateCacheByPrefix')
      .mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        productService,
        { provide: getRepositoryToken(ProductEntity), useValue: productRepo },
        { provide: getRepositoryToken(Category), useValue: categoryRepo },
        { provide: getRepositoryToken(Review), useValue: reviewRepo },
        { provide: SeoService, useValue: seoService },
      ],
    }).compile();

    service = module.get(productService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('filters, sorts, and paginates products', async () => {
    qb.getManyAndCount.mockResolvedValue([[{ id: 1, title: 'Laptop' }], 11]);

    const result = await service.getAll({
      page: 2,
      limit: 5,
      search: 'Lap',
      categoryId: 3,
      minPrice: 100,
      maxPrice: 1000,
      inStock: true,
      sortBy: 'price',
      sortOrder: 'ASC',
    });

    expect(qb.andWhere).toHaveBeenCalledTimes(5);
    expect(qb.orderBy).toHaveBeenCalledWith('product.price', 'ASC');
    expect(qb.skip).toHaveBeenCalledWith(5);
    expect(qb.take).toHaveBeenCalledWith(5);
    expect(result.meta).toEqual({
      total: 11,
      page: 2,
      limit: 5,
      totalPages: 3,
    });
  });

  it('computes averageRating, reviewCount, seo, and structuredData on getOneBy and getOneBySlug', async () => {
    productRepo.findOne.mockResolvedValue({
      id: 2,
      title: 'Mouse',
      slug: 'mouse',
      price: 25,
    });
    reviewRepo.find.mockResolvedValue([
      { id: 1, rating: 5, comment: 'Great mouse!' },
      { id: 2, rating: 4, comment: 'Solid build.' },
    ]);

    const product = await service.getOneBy(2);
    expect(product.reviewCount).toBe(2);
    expect(product.averageRating).toBe(4.5);
    expect(product.seo).toBeDefined();
    expect(product.structuredData).toBeDefined();

    const bySlug = (await service.getOneBySlug('mouse')) as { slug: string };
    expect(bySlug.slug).toBe('mouse');
    expect(seoService.buildProductSeoMetadata).toHaveBeenCalled();

    const reviews = await service.getProductReviews(2);
    expect(reviews.productId).toBe(2);
    expect(reviews.averageRating).toBe(4.5);
    expect(reviews.reviews).toHaveLength(2);
  });

  it('follows slug redirect in getOneBySlug when old slug is requested', async () => {
    productRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 2, title: 'Mouse', slug: 'new-mouse' });
    seoService.findRedirectOrNull.mockResolvedValueOnce({
      oldSlug: 'old-mouse',
      newSlug: 'new-mouse',
      statusCode: 301,
    });
    reviewRepo.find.mockResolvedValue([]);

    const result = (await service.getOneBySlug('old-mouse')) as {
      redirected: boolean;
      statusCode: number;
      oldSlug: string;
      newSlug: string;
      product: { slug: string };
    };
    expect(result.redirected).toBe(true);
    expect(result.statusCode).toBe(301);
    expect(result.oldSlug).toBe('old-mouse');
    expect(result.newSlug).toBe('new-mouse');
    expect(result.product.slug).toBe('new-mouse');
  });

  it('records slug redirect when product slug is updated', async () => {
    productRepo.findOne
      .mockResolvedValueOnce({
        id: 3,
        title: 'Desk',
        slug: 'old-desk',
        creator: { id: 20 },
      })
      .mockResolvedValueOnce(null);

    await service.Update({ slug: 'modern-desk' }, 3, {
      Id: 20,
      role: roles.TRADER,
      profileCompleted: true,
    });

    expect(seoService.recordSlugRedirect).toHaveBeenCalledWith(
      'old-desk',
      'modern-desk',
    );
  });

  it('generates clean unique slug without timestamp and suffixes collisions', async () => {
    productRepo.findOne.mockResolvedValueOnce(null);
    const first = await service.create(
      {
        title: 'Wireless Keyboard',
        description: 'Mechanical',
        price: 99,
      },
      7,
    );
    expect(first.slug).toBe('wireless-keyboard');
    expect(first.creator).toEqual({ id: 7 });
    expect(invalidateSpy).toHaveBeenCalledWith('products:');

    productRepo.findOne
      .mockResolvedValueOnce({ id: 1, slug: 'wireless-keyboard' })
      .mockResolvedValueOnce(null);
    const second = await service.create(
      {
        title: 'Wireless Keyboard',
        description: 'Mechanical v2',
        price: 109,
      },
      7,
    );
    expect(second.slug).toBe('wireless-keyboard-2');
  });

  it('throws NotFoundException when creating product with invalid categoryId', async () => {
    categoryRepo.findOne.mockResolvedValue(null);

    await expect(
      service.create(
        {
          title: 'Keyboard',
          description: 'Mechanical',
          price: 99,
          categoryId: 999,
        },
        7,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('enforces trader ownership on update/delete and allows admin override', async () => {
    const product = { id: 3, title: 'Desk', creator: { id: 20 } };
    productRepo.findOne.mockResolvedValue(product);

    await expect(
      service.Update({ title: 'Updated Desk' }, 3, {
        Id: 99,
        role: roles.TRADER,
        profileCompleted: true,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.Delete(3, {
        Id: 99,
        role: roles.TRADER,
        profileCompleted: true,
      }),
    ).rejects.toThrow(ForbiddenException);

    const deleted = await service.Delete(3, {
      Id: 1,
      role: roles.ADMIN,
      profileCompleted: true,
    });
    expect(deleted).toEqual({ message: 'object deleted' });
    expect(invalidateSpy).toHaveBeenCalledWith('products:');
  });
});
