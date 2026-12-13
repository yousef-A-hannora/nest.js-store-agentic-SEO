/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../../Users/Users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    const secret: string | undefined = configService.get<string>('JWT_SECRET');

    if (!secret) {
      throw new Error('JWT_SECRET is not defined');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: secret,
    });
  }

  async validate(payload: any): Promise<any> {
    const userId = Number(payload?.Id ?? payload?.id);
    if (!userId) {
      throw new UnauthorizedException('Invalid token payload');
    }
    const user = await this.usersService.getOneBy(userId);
    if (!user || user.isDeleted) {
      throw new UnauthorizedException(
        'Account has been suspended or no longer exists',
      );
    }
    return {
      ...payload,
      Id: user.id,
      id: user.id,
      role: user.userType,
      profileCompleted: user.profileCompleted,
    };
  }
}
