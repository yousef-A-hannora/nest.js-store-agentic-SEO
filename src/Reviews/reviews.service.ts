import {
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsersService } from '../Users/Users.service';
import { Review } from './reviews.entity';
import { CreateReviewDTO } from './dtos/create-review.dto';
import { UpdateReviewDto } from './dtos/update-review.dto';
import { ProductEntity } from '../products/product.entity';
import { User } from '../Users/user.entity';
import { roles } from '../utils/enums';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Injectable()
export class reviewsService {
  constructor(
    private readonly userService: UsersService,
    @InjectRepository(Review) private readonly Repo: Repository<Review>,
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
  ) {}

  public getAll() {
    return this.Repo.find({
      relations: { user: true, product: true },
    });
  }

  public async getOneBy(id: number) {
    const review = await this.Repo.findOne({
      where: { id },
      relations: { user: true, product: true },
    });
    if (!review)
      throw new HttpException('this review not fount, tr another one', 404);

    return review;
  }

  public async create(DTO: CreateReviewDTO, userId: number) {
    const product = await this.productRepo.findOne({
      where: { id: DTO.productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const review = this.Repo.create({
      rating: DTO.rating,
      comment: DTO.comment,
      user: { id: userId } as User,
      product,
    });
    return this.Repo.save(review);
  }

  public async update(DTO: UpdateReviewDto, id: number, user: JWTPayload) {
    const review = await this.Repo.findOne({
      where: { id },
      relations: { user: true },
    });
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (user.role !== roles.ADMIN && review.user?.id !== user.Id) {
      throw new ForbiddenException(
        'You do not have permission to update this review',
      );
    }

    Object.assign(review, DTO);
    await this.Repo.save(review);
    return { message: 'review updated' };
  }

  public async delete(id: number, user: JWTPayload) {
    const review = await this.Repo.findOne({
      where: { id },
      relations: { user: true },
    });
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (user.role !== roles.ADMIN && review.user?.id !== user.Id) {
      throw new ForbiddenException(
        'You do not have permission to delete this review',
      );
    }

    await this.Repo.remove(review);
    return { message: 'review deleted' };
  }
}
