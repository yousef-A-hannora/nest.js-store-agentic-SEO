import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cart } from './cart.entity';
import { CartItem } from './cart-item.entity';
import { ProductEntity } from '../products/product.entity';
import { AddCartItemDto } from './dtos/add-cart-item.dto';
import { UpdateCartItemDto } from './dtos/update-cart-item.dto';
import { User } from '../Users/user.entity';

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart)
    private readonly cartRepo: Repository<Cart>,
    @InjectRepository(CartItem)
    private readonly cartItemRepo: Repository<CartItem>,
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
  ) {}

  private async getOrCreateCart(userId: number): Promise<Cart> {
    let cart = await this.cartRepo.findOne({
      where: { user: { id: userId } },
      relations: { items: { product: true } },
    });

    if (!cart) {
      cart = this.cartRepo.create({
        user: { id: userId } as User,
        items: [],
      });
      cart = await this.cartRepo.save(cart);
      cart.items = [];
    }

    return cart;
  }

  private formatCart(cart: Cart) {
    const items = cart.items ?? [];
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalAmount = Number(
      items
        .reduce(
          (sum, item) => sum + Number(item.product?.price ?? 0) * item.quantity,
          0,
        )
        .toFixed(2),
    );
    return {
      ...cart,
      itemCount,
      totalAmount,
    };
  }

  async getCart(userId: number) {
    const cart = await this.getOrCreateCart(userId);
    return this.formatCart(cart);
  }

  async addItem(userId: number, dto: AddCartItemDto) {
    const product = await this.productRepo.findOne({
      where: { id: dto.productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const cart = await this.getOrCreateCart(userId);
    const existingItem = cart.items.find(
      (item) => item.product?.id === dto.productId,
    );

    const resultingQuantity =
      (existingItem ? existingItem.quantity : 0) + dto.quantity;

    if (product.stock < resultingQuantity) {
      throw new BadRequestException(
        `Insufficient stock for product "${product.title}"`,
      );
    }

    if (existingItem) {
      existingItem.quantity = resultingQuantity;
      await this.cartItemRepo.save(existingItem);
    } else {
      const newItem = this.cartItemRepo.create({
        cart,
        product,
        quantity: dto.quantity,
      });
      await this.cartItemRepo.save(newItem);
    }

    return this.getCart(userId);
  }

  async updateItemQuantity(
    userId: number,
    itemId: number,
    dto: UpdateCartItemDto,
  ) {
    const item = await this.cartItemRepo.findOne({
      where: { id: itemId, cart: { user: { id: userId } } },
      relations: { product: true, cart: true },
    });
    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    if (item.product.stock < dto.quantity) {
      throw new BadRequestException(
        `Insufficient stock for product "${item.product.title}"`,
      );
    }

    item.quantity = dto.quantity;
    await this.cartItemRepo.save(item);
    return this.getCart(userId);
  }

  async removeItem(userId: number, itemId: number) {
    const item = await this.cartItemRepo.findOne({
      where: { id: itemId, cart: { user: { id: userId } } },
    });
    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    await this.cartItemRepo.remove(item);
    return this.getCart(userId);
  }

  async clearCart(userId: number): Promise<{ message: string }> {
    const cart = await this.cartRepo.findOne({
      where: { user: { id: userId } },
    });
    if (cart) {
      await this.cartItemRepo.delete({ cart: { id: cart.id } });
    }
    return { message: 'Cart cleared successfully' };
  }
}
