import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { Cart } from '../cart/cart.entity';
import { CartItem } from '../cart/cart-item.entity';
import { Address } from '../addresses/address.entity';
import { ProductEntity } from '../products/product.entity';
import { CreateOrderDto } from './dtos/create-order.dto';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  roles,
} from '../utils/enums';
import { User } from '../Users/user.entity';
import { MailService } from '../mail/mail.service';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(Cart)
    private readonly cartRepo: Repository<Cart>,
    @InjectRepository(CartItem)
    private readonly cartItemRepo: Repository<CartItem>,
    @InjectRepository(Address)
    private readonly addressRepo: Repository<Address>,
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
  ) {}

  async checkout(userId: number, dto: CreateOrderDto): Promise<Order> {
    const savedOrder = await this.dataSource.transaction(async (manager) => {
      const address = await manager.findOne(Address, {
        where: { id: dto.addressId, user: { id: userId } },
      });
      if (!address) {
        throw new NotFoundException('Shipping address not found');
      }

      const cart = await manager.findOne(Cart, {
        where: { user: { id: userId } },
        relations: { items: { product: true } },
      });

      if (!cart || !cart.items || cart.items.length === 0) {
        throw new BadRequestException('Your cart is empty');
      }

      let totalAmount = 0;
      const orderItems: OrderItem[] = [];

      for (const cartItem of cart.items) {
        const product = cartItem.product;
        if (!product) {
          throw new BadRequestException(
            'Product in cart is no longer available',
          );
        }
        if (product.stock < cartItem.quantity) {
          throw new BadRequestException(
            `Insufficient stock for product "${product.title}"`,
          );
        }

        product.stock -= cartItem.quantity;
        await manager.save(ProductEntity, product);

        const unitPrice = Number(product.price);
        totalAmount += unitPrice * cartItem.quantity;

        const orderItem = manager.create(OrderItem, {
          product,
          productTitle: product.title,
          unitPrice,
          quantity: cartItem.quantity,
        });
        orderItems.push(orderItem);
      }

      const shippingAddress = {
        recipientName: address.recipientName,
        phone: address.phone,
        street: address.street,
        city: address.city,
        state: address.state,
        country: address.country,
        postalCode: address.postalCode,
      };

      const order = manager.create(Order, {
        user: { id: userId } as User,
        items: orderItems,
        status: OrderStatus.PENDING,
        totalAmount: Number(totalAmount.toFixed(2)),
        paymentMethod: dto.paymentMethod ?? PaymentMethod.COD,
        paymentStatus: PaymentStatus.UNPAID,
        shippingAddress,
        notes: dto.notes ?? null,
      });

      const savedOrder = await manager.save(Order, order);
      await manager.delete(CartItem, { cart: { id: cart.id } });

      return savedOrder;
    });

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (user?.email) {
      await this.mailService
        .sendOrderConfirmation(user.email, {
          id: savedOrder.id,
          totalAmount: savedOrder.totalAmount,
          itemCount: savedOrder.items?.length ?? 0,
        })
        .catch((err: unknown) =>
          this.logger.warn(
            `Failed to send order confirmation email for order #${savedOrder.id}: ${String(err)}`,
          ),
        );
    }

    return savedOrder;
  }

  async findUserOrders(userId: number): Promise<Order[]> {
    return this.orderRepo.find({
      where: { user: { id: userId } },
      relations: { items: { product: true } },
      order: { createdAt: 'DESC' },
    });
  }

  async findAll(): Promise<Order[]> {
    return this.orderRepo.find({
      relations: { user: true, items: { product: true } },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: number, userId: number, role: roles): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { id },
      relations: { user: true, items: { product: true } },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (
      role !== roles.ADMIN &&
      role !== roles.TRADER &&
      order.user?.id !== userId
    ) {
      throw new ForbiddenException('You do not have access to this order');
    }

    return order;
  }

  async cancelOrder(id: number, userId: number): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id },
        relations: { user: true, items: { product: true } },
      });
      if (!order) {
        throw new NotFoundException('Order not found');
      }
      if (order.user?.id !== userId) {
        throw new ForbiddenException('You can only cancel your own orders');
      }
      if (order.status !== OrderStatus.PENDING) {
        throw new BadRequestException('Only pending orders can be cancelled');
      }

      for (const item of order.items) {
        if (item.product) {
          item.product.stock += item.quantity;
          await manager.save(ProductEntity, item.product);
        }
      }

      order.status = OrderStatus.CANCELLED;
      return manager.save(Order, order);
    });
  }

  async updateStatus(id: number, status: OrderStatus): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { id },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    order.status = status;
    return this.orderRepo.save(order);
  }
}
