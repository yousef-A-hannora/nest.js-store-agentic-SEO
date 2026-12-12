import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
  ParseIntPipe,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CreateProductDTO } from './dtos/create-product.dto';
import { UpdateProductDTO } from './dtos/update-product.dto';
import { QueryProductsDTO } from './dtos/query-products.dto';
import { productService } from './products.service';
import { ConfigService } from '@nestjs/config';
import { ProductsCacheInterceptor } from '../utils/Interceptors/cashing.interceptor';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles } from '../utils/enums';
import { currentUser } from '../Users/decorators/current-user.decorator';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Controller()
export class ProductsController {
  /**
   * good way to hndle servic,using  Dependancy injection
   */
  constructor(
    private readonly productServiceInstance: productService,
    private readonly Conf: ConfigService,
  ) {}

  //get all products
  @Get('/api/products')
  @UseInterceptors(ProductsCacheInterceptor)
  public getAllProducts(@Query() query: QueryProductsDTO) {
    return this.productServiceInstance.getAll(query);
  }

  @Get('/api/products/slug/:slug')
  public getProductBySlug(@Param('slug') slug: string) {
    return this.productServiceInstance.getOneBySlug(slug);
  }

  @Get('/api/products/:id/reviews')
  public getProductReviews(@Param('id', ParseIntPipe) id: number) {
    return this.productServiceInstance.getProductReviews(id);
  }

  //get a single product by id
  @Get('/api/products/:id')
  public getproductByID(@Param('id', ParseIntPipe) id: number) {
    return this.productServiceInstance.getOneBy(id);
  }

  //create new product
  @Post('api/products')
  @UseGuards(authGuardJWT, rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  public createNewProduct(
    @Body() body: CreateProductDTO,
    @currentUser() payload: JWTPayload,
  ) {
    return this.productServiceInstance.create(body, payload.Id);
  }

  @Patch('api/products/:id')
  @UseGuards(authGuardJWT, rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  public UpdateProduct(
    @Body() updateData: UpdateProductDTO,
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.productServiceInstance.Update(updateData, id, payload);
  }

  @Delete('api/products/:id')
  @UseGuards(authGuardJWT, rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  public DeleteProduct(
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.productServiceInstance.Delete(id, payload);
  }
}
