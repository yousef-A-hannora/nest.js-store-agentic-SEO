import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { reviewsService } from './reviews.service';
import { Review } from './reviews.entity';
import { ProductEntity } from '../products/product.entity';
import { UsersService } from '../Users/Users.service';
import { roles } from '../utils/enums';

describe('reviewsService', () => {
  let service: reviewsService;
  let reviewRepo: {
    find: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    remove: jest.Mock;
  };
  let productRepo: { findOne: jest.Mock };

  beforeEach(async () => {
    reviewRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T extends object>(v: T) =>
        Promise.resolve({ id: 1, ...v }),
      ),
      remove: jest.fn(),
    };
    productRepo = { findOne: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        reviewsService,
        { provide: UsersService, useValue: {} },
        { provide: getRepositoryToken(Review), useValue: reviewRepo },
        { provide: getRepositoryToken(ProductEntity), useValue: productRepo },
      ],
    }).compile();

    service = module.get(reviewsService);
  });

  it('throws NotFoundException when creating review for nonexistent product', async () => {
    productRepo.findOne.mockResolvedValue(null);

    await expect(
      service.create(
        { rating: 5, comment: 'Very good product', productId: 99 },
        1,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('attaches user and product relations when creating review', async () => {
    const product = { id: 2, title: 'Book' };
    productRepo.findOne.mockResolvedValue(product);

    const created = await service.create(
      { rating: 4, comment: 'Great quality item!', productId: 2 },
      7,
    );

    expect(created.user).toEqual({ id: 7 });
    expect(created.product).toEqual(product);
    expect(reviewRepo.save).toHaveBeenCalled();
  });

  it('forbids non-owner non-admin from updating or deleting a review', async () => {
    reviewRepo.findOne.mockResolvedValue({ id: 5, user: { id: 10 } });

    await expect(
      service.update({ rating: 2 }, 5, {
        Id: 3,
        role: roles.CUSTOMER,
        profileCompleted: true,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.delete(5, {
        Id: 3,
        role: roles.CUSTOMER,
        profileCompleted: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows owner or admin to delete review', async () => {
    const review = { id: 5, user: { id: 10 } };
    reviewRepo.findOne.mockResolvedValue(review);

    const result = await service.delete(5, {
      Id: 10,
      role: roles.CUSTOMER,
      profileCompleted: true,
    });
    expect(reviewRepo.remove).toHaveBeenCalledWith(review);
    expect(result).toEqual({ message: 'review deleted' });
  });
});
