import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dtos/add-cart-item.dto';
import { UpdateCartItemDto } from './dtos/update-cart-item.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { currentUser } from '../Users/decorators/current-user.decorator';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Controller('api/cart')
@UseGuards(authGuardJWT)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@currentUser() payload: JWTPayload) {
    return this.cartService.getCart(payload.Id);
  }

  @Post('items')
  addItem(
    @Body() dto: AddCartItemDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.cartService.addItem(payload.Id, dto);
  }

  @Patch('items/:itemId')
  updateItem(
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdateCartItemDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.cartService.updateItemQuantity(payload.Id, itemId, dto);
  }

  @Delete('items/:itemId')
  removeItem(
    @Param('itemId', ParseIntPipe) itemId: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.cartService.removeItem(payload.Id, itemId);
  }

  @Delete()
  clearCart(@currentUser() payload: JWTPayload) {
    return this.cartService.clearCart(payload.Id);
  }
}
