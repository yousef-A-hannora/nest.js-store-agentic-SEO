import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { auth } from './auth.entity';
import { UsersService } from '../Users/Users.service';
import { MailService } from '../mail/mail.service';
import { redisClient } from '../utils/redis';
import { roles } from '../utils/enums';

describe('AuthService', () => {
  let service: AuthService;
  let authRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let userService: { getOneBy: jest.Mock };
  let mailService: {
    sendVerificationOtp: jest.Mock;
    sendPasswordResetOtp: jest.Mock;
  };

  beforeEach(async () => {
    authRepo = {
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T>(v: T) => Promise.resolve(v)),
      update: jest.fn(),
    };
    userService = { getOneBy: jest.fn() };
    mailService = {
      sendVerificationOtp: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetOtp: jest.fn().mockResolvedValue(undefined),
    };

    jest.spyOn(redisClient, 'set').mockResolvedValue('OK');
    jest.spyOn(redisClient, 'get').mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(auth), useValue: authRepo },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('test-secret') },
        },
        { provide: UsersService, useValue: userService },
        { provide: MailService, useValue: mailService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('generates and regenerates 6-digit OTPs and sends email', async () => {
    const otp1 = await service.generateOTPForUser('a@example.com', 'verify');
    expect(otp1).toMatch(/^\d{6}$/);
    expect(mailService.sendVerificationOtp).toHaveBeenCalledWith(
      'a@example.com',
      otp1,
    );

    const otp2 = await service.regenerateOTP('a@example.com', 'reset');
    expect(otp2).toMatch(/^\d{6}$/);
    expect(mailService.sendPasswordResetOtp).toHaveBeenCalledWith(
      'a@example.com',
      otp2,
    );
  });

  it('rejects login for soft-deleted users', async () => {
    userService.getOneBy.mockResolvedValue({
      id: 1,
      email: 'deleted@example.com',
      isDeleted: true,
      password: 'hash',
      profileCompleted: true,
    });

    await expect(
      service.login({ email: 'deleted@example.com', password: 'password123' }),
    ).rejects.toThrow(HttpException);
  });

  it('rejects refresh token when associated user is soft-deleted', async () => {
    const tokenSecret = 'secret123';
    const hashed = await bcrypt.hash(tokenSecret, 4);
    authRepo.findOne.mockResolvedValue({
      tokenId: 'tid1',
      refreshToken: hashed,
      expiresAt: new Date(Date.now() + 60_000),
      revoked: false,
      user: { id: 1, isDeleted: true, userType: roles.CUSTOMER },
    });

    await expect(
      service.generateAccessTokenByRefreshToken(`tid1.${tokenSecret}`),
    ).rejects.toThrow(HttpException);
  });
});
