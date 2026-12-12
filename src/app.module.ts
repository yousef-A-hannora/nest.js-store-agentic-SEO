import { ClassSerializerInterceptor, Module } from '@nestjs/common';
import { UsersModule } from './Users/users.module';
import { productsModule } from './products/products.module';
import { ReviewsModule } from './Reviews/reviews.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductEntity } from './products/product.entity';
import { ConfigModule } from '@nestjs/config';
import { Review } from './Reviews/reviews.entity';
import { User } from './Users/user.entity';
import { AuthModule } from './auth/auth.module';
import { auth } from './auth/auth.entity';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AddressesModule } from './addresses/addresses.module';
import { Address } from './addresses/address.entity';
import { CartModule } from './cart/cart.module';
import { Cart } from './cart/cart.entity';
import { CartItem } from './cart/cart-item.entity';
import { OrdersModule } from './orders/orders.module';
import { Order } from './orders/order.entity';
import { OrderItem } from './orders/order-item.entity';
import { PaymentsModule } from './payments/payments.module';
import { Payment } from './payments/payment.entity';
import { CategoriesModule } from './categories/categories.module';
import { Category } from './categories/category.entity';
import { UploadsModule } from './uploads/uploads.module';

@Module({
  imports: [
    UsersModule,
    productsModule,
    ReviewsModule,
    AuthModule,
    AddressesModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    CategoriesModule,
    UploadsModule,
    ConfigModule.forRoot({
      envFilePath: '.env',
      isGlobal: true,
    }),
    TypeOrmModule.forRoot({
      database: process.env.DATABASE_NAME,
      type: 'postgres',
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      host: 'localhost',
      port: 5432,
      synchronize: true,
      autoLoadEntities: true,
      entities: [
        ProductEntity,
        Review,
        User,
        auth,
        Address,
        Cart,
        CartItem,
        Order,
        OrderItem,
        Payment,
        Category,
      ],
    }),
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ClassSerializerInterceptor,
    },
  ],
  controllers: [],
})
export class AppModule {}
