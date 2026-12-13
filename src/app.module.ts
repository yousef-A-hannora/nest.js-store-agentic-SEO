import { ClassSerializerInterceptor, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './Users/users.module';
import { productsModule } from './products/products.module';
import { ReviewsModule } from './Reviews/reviews.module';
import { ProductEntity } from './products/product.entity';
import { Review } from './Reviews/reviews.entity';
import { User } from './Users/user.entity';
import { AuthModule } from './auth/auth.module';
import { auth } from './auth/auth.entity';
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
import { MailModule } from './mail/mail.module';
import { SeoModule } from './seo/seo.module';
import { SlugRedirect } from './seo/slug-redirect.entity';
import { McpModule } from './mcp/mcp.module';
import { SeoAgentModule } from './seo-agent/seo-agent.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: '.env',
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 240 }]),
    MailModule,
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
    SeoModule,
    McpModule,
    SeoAgentModule,
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        database: config.get<string>('DATABASE_NAME'),
        type: 'postgres',
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        host: config.get<string>('DB_HOST') || 'localhost',
        port: Number(config.get<string>('DB_PORT') || 5432),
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
          SlugRedirect,
        ],
      }),
    }),
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ClassSerializerInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
  controllers: [],
})
export class AppModule {}
