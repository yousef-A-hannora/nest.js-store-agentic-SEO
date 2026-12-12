import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class CreateAddressDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  recipientName: string;

  @IsString()
  @IsNotEmpty()
  @Length(5, 30)
  phone: string;

  @IsString()
  @IsNotEmpty()
  @Length(3, 255)
  street: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  city: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  state?: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  country: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 20)
  postalCode: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
