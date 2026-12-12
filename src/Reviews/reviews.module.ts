import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReviewsController } from './reviews.controller';
import { reviewsService } from './reviews.service';
import { UsersModule } from '../Users/users.module';
import { Review } from './reviews.entity';
import { ProductEntity } from '../products/product.entity';

@Module({
  controllers: [ReviewsController],
  providers: [reviewsService],
  exports: [reviewsService],
  imports: [
    forwardRef(() => UsersModule),
    TypeOrmModule.forFeature([Review, ProductEntity]),
  ],
})
export class ReviewsModule {}
