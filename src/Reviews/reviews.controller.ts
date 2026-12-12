import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  Put,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { reviewsService } from './reviews.service';
import { CreateReviewDTO } from './dtos/create-review.dto';
import { UpdateReviewDto } from './dtos/update-review.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { currentUser } from '../Users/decorators/current-user.decorator';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: reviewsService) {}

  // GET: ~/api/reviews
  @Get('/api/reviews')
  public getAllReviews() {
    return this.reviewsService.getAll();
  }

  @Get('/api/reviews/:id')
  public getOne(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.getOneBy(id);
  }

  @Post('/api/reviews')
  @UseGuards(authGuardJWT)
  public createNewReview(
    @Body() Body: CreateReviewDTO,
    @currentUser() payload: JWTPayload,
  ) {
    return this.reviewsService.create(Body, payload.Id);
  }

  @Put('/api/reviews/:id')
  @UseGuards(authGuardJWT)
  public UpdateNewReview(
    @Body() Body: UpdateReviewDto,
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.reviewsService.update(Body, id, payload);
  }

  @Delete('/api/reviews/:id')
  @UseGuards(authGuardJWT)
  public Delete(
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.reviewsService.delete(id, payload);
  }
}
