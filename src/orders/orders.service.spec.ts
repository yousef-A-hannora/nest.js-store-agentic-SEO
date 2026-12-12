import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OrdersService } from './orders.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { Cart } from '../cart/cart.entity';
import { CartItem } from '../cart/cart-item.entity';
import { Address } from '../addresses/address.entity';
import { ProductEntity } from '../products/product.entity';
import { User } from '../Users/user.entity';
import { MailService } from '../mail/mail.service';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  roles,
} from '../utils/enums';

describe('OrdersService', () => {
  let service: OrdersService;
  let orderRepo: { find: jest.Mock; findOne: jest.Mock; save: jest.Mock };
  let userRepo: { findOne: jest.Mock };
  let mailService: { sendOrderConfirmation: jest.Mock };
  let manager: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    delete: jest.Mock;
  };
  let dataSource: { transaction: jest.Mock };

  beforeEach(async () => {
    orderRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(<T>(v: T) => Promise.resolve(v)),
    };
    userRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 1, email: 'ali@example.com' }),
    };
    mailService = {
      sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
    };
    manager = {
      findOne: jest.fn(),
      create: jest.fn(<T>(_entity: unknown, data: T) => data),
      save: jest.fn(<T extends object>(_entity: unknown, data: T) =>
        Promise.resolve({ id: 100, ...data }),
      ),
      delete: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    const emptyRepo = {};
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getRepositoryToken(Order), useValue: orderRepo },
        { provide: getRepositoryToken(OrderItem), useValue: emptyRepo },
        { provide: getRepositoryToken(Cart), useValue: emptyRepo },
        { provide: getRepositoryToken(CartItem), useValue: emptyRepo },
        { provide: getRepositoryToken(Address), useValue: emptyRepo },
        { provide: getRepositoryToken(ProductEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: DataSource, useValue: dataSource },
        { provide: MailService, useValue: mailService },
      ],
    }).compile();

    service = module.get(OrdersService);
  });

  it('rejects checkout when shipping address does not exist', async () => {
    manager.findOne.mockResolvedValueOnce(null);

    await expect(service.checkout(1, { addressId: 9 })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects checkout when cart is empty', async () => {
    manager.findOne
      .mockResolvedValueOnce({ id: 2, recipientName: 'Ali', street: 'St' })
      .mockResolvedValueOnce({ id: 5, items: [] });

    await expect(service.checkout(1, { addressId: 2 })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('creates order, decrements stock, snapshots prices, clears cart, and sends confirmation email', async () => {
    const address = {
      id: 2,
      recipientName: 'Ali',
      phone: '010000',
      street: '10 Tahrir',
      city: 'Cairo',
      state: null,
      country: 'Egypt',
      postalCode: '11511',
    };
    const product = { id: 7, title: 'Laptop', price: 500, stock: 4 };
    const cart = {
      id: 5,
      items: [{ id: 1, product, quantity: 2 }],
    };

    manager.findOne.mockResolvedValueOnce(address).mockResolvedValueOnce(cart);

    const order = await service.checkout(1, {
      addressId: 2,
      paymentMethod: PaymentMethod.CARD,
    });

    expect(product.stock).toBe(2);
    expect(order.totalAmount).toBe(1000);
    expect(order.paymentMethod).toBe(PaymentMethod.CARD);
    expect(order.paymentStatus).toBe(PaymentStatus.UNPAID);
    expect(order.items[0].unitPrice).toBe(500);
    expect(order.items[0].productTitle).toBe('Laptop');
    expect(manager.delete).toHaveBeenCalledWith(CartItem, {
      cart: { id: 5 },
    });
    expect(mailService.sendOrderConfirmation).toHaveBeenCalledWith(
      'ali@example.com',
      { id: 100, totalAmount: 1000, itemCount: 1 },
    );
  });

  it('forbids viewing another user order unless admin or trader', async () => {
    orderRepo.findOne.mockResolvedValue({ id: 10, user: { id: 2 } });

    await expect(service.findOne(10, 1, roles.CUSTOMER)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.findOne(10, 1, roles.ADMIN)).resolves.toBeDefined();
  });

  it('cancels pending order and restores stock', async () => {
    const product = { id: 7, stock: 2 };
    const order = {
      id: 10,
      user: { id: 1 },
      status: OrderStatus.PENDING,
      items: [{ product, quantity: 3 }],
    };
    manager.findOne.mockResolvedValueOnce(order);

    const result = await service.cancelOrder(10, 1);
    expect(product.stock).toBe(5);
    expect(result.status).toBe(OrderStatus.CANCELLED);
  });
});
