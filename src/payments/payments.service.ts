import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { Payment } from './payment.entity';
import { Order } from '../orders/order.entity';
import { CreatePaymentDto } from './dtos/create-payment.dto';
import { ConfirmPaymentDto } from './dtos/confirm-payment.dto';
import { PaymentWebhookDto } from './dtos/payment-webhook.dto';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  roles,
} from '../utils/enums';
import { User } from '../Users/user.entity';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly configService: ConfigService,
  ) {}

  async initiatePayment(
    userId: number,
    dto: CreatePaymentDto,
  ): Promise<Payment> {
    const order = await this.orderRepo.findOne({
      where: { id: dto.orderId },
      relations: { user: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    if (order.user?.id !== userId) {
      throw new ForbiddenException('You can only pay for your own orders');
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Cannot pay for a cancelled order');
    }
    if (order.paymentStatus === PaymentStatus.PAID) {
      throw new BadRequestException('Order is already paid');
    }

    const existing = await this.paymentRepo.findOne({
      where: { order: { id: order.id } },
      relations: { order: true },
    });
    if (existing) {
      if (existing.status === PaymentStatus.PAID) {
        throw new BadRequestException('Payment is already completed');
      }
      return existing;
    }

    const method = dto.method ?? order.paymentMethod ?? PaymentMethod.COD;
    const transactionRef = `pay_${randomBytes(12).toString('hex')}`;

    const payment = this.paymentRepo.create({
      order,
      user: { id: userId } as User,
      method,
      status: PaymentStatus.UNPAID,
      amount: Number(order.totalAmount),
      currency: dto.currency ?? 'USD',
      transactionRef,
      paidAt: null,
    });

    return this.paymentRepo.save(payment);
  }

  async findByOrder(
    orderId: number,
    userId: number,
    role: roles,
  ): Promise<Payment> {
    const payment = await this.paymentRepo.findOne({
      where: { order: { id: orderId } },
      relations: { order: true, user: true },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found for this order');
    }

    if (
      role !== roles.ADMIN &&
      role !== roles.TRADER &&
      payment.user?.id !== userId
    ) {
      throw new ForbiddenException('You do not have access to this payment');
    }

    return payment;
  }

  async confirmPayment(
    paymentId: number,
    userId: number,
    role: roles,
    dto: ConfirmPaymentDto = {},
  ): Promise<Payment> {
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId },
      relations: { order: true, user: true },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (
      payment.status === PaymentStatus.PAID ||
      payment.status === PaymentStatus.REFUNDED
    ) {
      throw new BadRequestException(
        `Payment cannot be confirmed from status "${payment.status}"`,
      );
    }

    const isPrivileged = role === roles.ADMIN || role === roles.TRADER;
    if (payment.method === PaymentMethod.COD && !isPrivileged) {
      throw new ForbiddenException(
        'Only admin or trader can confirm cash-on-delivery payments',
      );
    }
    if (!isPrivileged && payment.user?.id !== userId) {
      throw new ForbiddenException(
        'You do not have permission to confirm this payment',
      );
    }

    if (dto.transactionRef) {
      payment.transactionRef = dto.transactionRef;
    }
    payment.status = PaymentStatus.PAID;
    payment.paidAt = new Date();
    await this.paymentRepo.save(payment);

    if (payment.order) {
      payment.order.paymentStatus = PaymentStatus.PAID;
      if (payment.order.status === OrderStatus.PENDING) {
        payment.order.status = OrderStatus.PAID;
      }
      await this.orderRepo.save(payment.order);
    }

    return payment;
  }

  async handleWebhook(
    dto: PaymentWebhookDto,
    webhookSecretHeader?: string,
  ): Promise<Payment> {
    const expectedSecret = this.configService.get<string>(
      'PAYMENT_WEBHOOK_SECRET',
    );
    if (expectedSecret && webhookSecretHeader !== expectedSecret) {
      throw new UnauthorizedException('Invalid webhook secret');
    }

    const payment = await this.paymentRepo.findOne({
      where: { transactionRef: dto.transactionRef },
      relations: { order: true },
    });
    if (!payment) {
      throw new NotFoundException(
        'Payment not found for transaction reference',
      );
    }

    payment.status = dto.status;
    if (dto.status === PaymentStatus.PAID) {
      payment.paidAt = payment.paidAt ?? new Date();
    }
    await this.paymentRepo.save(payment);

    if (payment.order) {
      payment.order.paymentStatus = dto.status;
      if (
        dto.status === PaymentStatus.PAID &&
        payment.order.status === OrderStatus.PENDING
      ) {
        payment.order.status = OrderStatus.PAID;
      }
      await this.orderRepo.save(payment.order);
    }

    return payment;
  }

  async refundPayment(paymentId: number): Promise<Payment> {
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId },
      relations: { order: true },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (payment.status !== PaymentStatus.PAID) {
      throw new BadRequestException('Only paid payments can be refunded');
    }

    payment.status = PaymentStatus.REFUNDED;
    await this.paymentRepo.save(payment);

    if (payment.order) {
      payment.order.paymentStatus = PaymentStatus.REFUNDED;
      await this.orderRepo.save(payment.order);
    }

    return payment;
  }
}
