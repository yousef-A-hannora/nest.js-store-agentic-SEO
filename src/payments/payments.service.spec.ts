import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaymentsService } from './payments.service';
import { Payment } from './payment.entity';
import { Order } from '../orders/order.entity';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  roles,
} from '../utils/enums';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let paymentRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  let orderRepo: { findOne: jest.Mock; save: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(async () => {
    paymentRepo = {
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T extends object>(v: T) =>
        Promise.resolve({ id: 1, ...v }),
      ),
    };
    orderRepo = {
      findOne: jest.fn(),
      save: jest.fn(<T>(v: T) => Promise.resolve(v)),
    };
    configService = { get: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getRepositoryToken(Payment), useValue: paymentRepo },
        { provide: getRepositoryToken(Order), useValue: orderRepo },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get(PaymentsService);
  });

  it('initiates a payment for an owned unpaid order', async () => {
    orderRepo.findOne.mockResolvedValue({
      id: 1,
      user: { id: 5 },
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: PaymentMethod.CARD,
      totalAmount: 150,
    });
    paymentRepo.findOne.mockResolvedValue(null);

    const payment = await service.initiatePayment(5, { orderId: 1 });
    expect(payment.amount).toBe(150);
    expect(payment.status).toBe(PaymentStatus.UNPAID);
    expect(payment.transactionRef).toMatch(/^pay_/);
  });

  it('prevents non-admin customer from confirming COD payment', async () => {
    paymentRepo.findOne.mockResolvedValue({
      id: 1,
      method: PaymentMethod.COD,
      status: PaymentStatus.UNPAID,
      user: { id: 5 },
    });

    await expect(service.confirmPayment(1, 5, roles.CUSTOMER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('confirms card payment and marks order as PAID', async () => {
    const order = {
      id: 1,
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.UNPAID,
    };
    paymentRepo.findOne.mockResolvedValue({
      id: 1,
      method: PaymentMethod.CARD,
      status: PaymentStatus.UNPAID,
      user: { id: 5 },
      order,
    });

    const result = await service.confirmPayment(1, 5, roles.CUSTOMER);
    expect(result.status).toBe(PaymentStatus.PAID);
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(order.status).toBe(OrderStatus.PAID);
    expect(orderRepo.save).toHaveBeenCalledWith(order);
  });

  it('rejects webhook when secret header mismatches', async () => {
    configService.get.mockReturnValue('top-secret');

    await expect(
      service.handleWebhook(
        { transactionRef: 'pay_1', status: PaymentStatus.PAID },
        'wrong',
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects refunding an unpaid payment', async () => {
    paymentRepo.findOne.mockResolvedValue({
      id: 1,
      status: PaymentStatus.UNPAID,
    });

    await expect(service.refundPayment(1)).rejects.toThrow(BadRequestException);
  });
});
