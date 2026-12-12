import { IsEmail, IsEnum, IsNumber, IsString, Max, Min } from 'class-validator';

enum otpType {
  verify = 'verify',
  reset = 'reset',
}

export class verifyOTP {
  @IsEmail()
  @IsString()
  email: string;

  @IsNumber()
  @Min(100000)
  @Max(999999)
  otp: number;

  @IsEnum(otpType)
  type: 'verify' | 'reset';
}
