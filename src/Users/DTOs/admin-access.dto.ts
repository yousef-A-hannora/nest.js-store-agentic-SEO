import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { roles } from '../../utils/enums';

export class AdminCreateUserDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @Length(8, 100)
  password: string;

  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsEnum(roles)
  userType: roles;
}

export class UpdateUserRoleDto {
  @IsEnum(roles)
  userType: roles;
}

export class UpdateUserStatusDto {
  @IsBoolean()
  isActive: boolean;
}
