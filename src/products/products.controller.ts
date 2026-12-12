/* eslint-disable @typescript-eslint/no-unsafe-member-access */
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
  UseInterceptors,
} from '@nestjs/common';
import { CreateProductDTO } from './dtos/create-product.dto';
import { UpdateProductDTO } from './dtos/update-product.dto';
import { QueryProductsDTO } from './dtos/query-products.dto';
import { productService } from './products.service';
import { ConfigService } from '@nestjs/config';
import { ProductsCacheInterceptor } from '../utils/Interceptors/cashing.interceptor';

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
  public createNewProduct(@Body() body: CreateProductDTO) {
    return this.productServiceInstance.create(body);
  }

  @Patch('api/products/:id')
  public UpdateProduct(
    @Body() updateData: UpdateProductDTO,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.productServiceInstance.Update(updateData, id);
  }

  @Delete('api/products/:id')
  public DeleteProduct(@Param('id', ParseIntPipe) id: number) {
    return this.productServiceInstance.Delete(id);
  }
}
