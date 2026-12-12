import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { productService } from './products.service';
import { ProductEntity } from './product.entity';
import { Category } from '../categories/category.entity';
import { Review } from '../Reviews/reviews.entity';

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
      create: jest.fn((v) => v),
      save: jest.fn(async (v) => ({ id: 1, ...v })),
      remove: jest.fn(),
    };
    categoryRepo = { findOne: jest.fn() };
    reviewRepo = { find: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        productService,
        { provide: getRepositoryToken(ProductEntity), useValue: productRepo },
        { provide: getRepositoryToken(Category), useValue: categoryRepo },
        { provide: getRepositoryToken(Review), useValue: reviewRepo },
      ],
    }).compile();

    service = module.get(productService);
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

  it('computes averageRating and reviewCount for a product', async () => {
    productRepo.findOne.mockResolvedValue({
      id: 2,
      title: 'Mouse',
      price: 25,
    });
    reviewRepo.find.mockResolvedValue([
      { id: 1, rating: 5, comment: 'Great mouse!' },
      { id: 2, rating: 4, comment: 'Solid build.' },
    ]);

    const product = await service.getOneBy(2);
    expect(product.reviewCount).toBe(2);
    expect(product.averageRating).toBe(4.5);

    const reviews = await service.getProductReviews(2);
    expect(reviews.productId).toBe(2);
    expect(reviews.averageRating).toBe(4.5);
    expect(reviews.reviews).toHaveLength(2);
  });

  it('throws NotFoundException when creating product with invalid categoryId', async () => {
    categoryRepo.findOne.mockResolvedValue(null);

    await expect(
      service.create({
        title: 'Keyboard',
        description: 'Mechanical',
        price: 99,
        userId: 1,
        categoryId: 999,
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
