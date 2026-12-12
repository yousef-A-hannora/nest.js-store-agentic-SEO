import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CartService } from './cart.service';
import { Cart } from './cart.entity';
import { CartItem } from './cart-item.entity';
import { ProductEntity } from '../products/product.entity';

describe('CartService', () => {
  let service: CartService;
  let cartRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  let cartItemRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    remove: jest.Mock;
    delete: jest.Mock;
  };
  let productRepo: { findOne: jest.Mock };

  beforeEach(async () => {
    cartRepo = {
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T extends object>(v: T) =>
        Promise.resolve({ id: 10, ...v }),
      ),
    };
    cartItemRepo = {
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T>(v: T) => Promise.resolve(v)),
      remove: jest.fn(),
      delete: jest.fn(),
    };
    productRepo = { findOne: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CartService,
        { provide: getRepositoryToken(Cart), useValue: cartRepo },
        { provide: getRepositoryToken(CartItem), useValue: cartItemRepo },
        { provide: getRepositoryToken(ProductEntity), useValue: productRepo },
      ],
    }).compile();

    service = module.get(CartService);
  });

  it('creates an empty cart if user does not have one', async () => {
    cartRepo.findOne.mockResolvedValue(null);

    const result = await service.getCart(1);
    expect(result.itemCount).toBe(0);
    expect(result.totalAmount).toBe(0);
    expect(cartRepo.save).toHaveBeenCalled();
  });

  it('throws NotFoundException when adding nonexistent product', async () => {
    productRepo.findOne.mockResolvedValue(null);

    await expect(
      service.addItem(1, { productId: 99, quantity: 1 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when requested quantity exceeds stock', async () => {
    productRepo.findOne.mockResolvedValue({
      id: 1,
      title: 'Phone',
      price: 100,
      stock: 2,
    });
    cartRepo.findOne.mockResolvedValue({ id: 10, items: [] });

    await expect(
      service.addItem(1, { productId: 1, quantity: 3 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('adds new item and calculates itemCount and totalAmount', async () => {
    const product = { id: 1, title: 'Phone', price: 25.5, stock: 5 };
    productRepo.findOne.mockResolvedValue(product);
    cartRepo.findOne
      .mockResolvedValueOnce({ id: 10, items: [] })
      .mockResolvedValueOnce({
        id: 10,
        items: [{ id: 1, product, quantity: 2 }],
      });

    const cart = await service.addItem(1, { productId: 1, quantity: 2 });
    expect(cartItemRepo.save).toHaveBeenCalled();
    expect(cart.itemCount).toBe(2);
    expect(cart.totalAmount).toBe(51);
  });

  it('clears all items from user cart', async () => {
    cartRepo.findOne.mockResolvedValue({ id: 10 });

    const res = await service.clearCart(1);
    expect(cartItemRepo.delete).toHaveBeenCalledWith({ cart: { id: 10 } });
    expect(res).toEqual({ message: 'Cart cleared successfully' });
  });
});
