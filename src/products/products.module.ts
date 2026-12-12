import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductsController } from './products.controller';
import { productService } from './products.service';
import { ReviewsModule } from '../Reviews/reviews.module';
import { ProductEntity } from './product.entity';
import { Category } from '../categories/category.entity';
import { Review } from '../Reviews/reviews.entity';
import { SeoModule } from '../seo/seo.module';
import { SlugRedirect } from '../seo/slug-redirect.entity';

@Module({
  controllers: [ProductsController],
  providers: [productService],
  imports: [
    ReviewsModule,
    SeoModule,
    TypeOrmModule.forFeature([ProductEntity, Category, Review, SlugRedirect]),
  ],
  exports: [productService],
})
export class productsModule {}
