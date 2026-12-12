import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateReviewDTO } from './create-review.dto';

export class UpdateReviewDto extends PartialType(
  OmitType(CreateReviewDTO, ['productId'] as const),
) {}
