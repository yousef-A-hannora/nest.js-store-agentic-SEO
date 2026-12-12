import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import * as nodemailer from 'nodemailer';
import { MailService } from './mail.service';

describe('MailService', () => {
  let service: MailService;
  let sendMailMock: jest.Mock;

  beforeEach(async () => {
    sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-1' });
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail: sendMailMock } as any);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue(undefined) },
        },
      ],
    }).compile();

    service = module.get(MailService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends verification OTP email', async () => {
    await service.sendVerificationOtp('user@example.com', '123456');

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Verify your email address',
        text: expect.stringContaining('123456'),
      }),
    );
  });

  it('sends password reset OTP email', async () => {
    await service.sendPasswordResetOtp('user@example.com', '654321');

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Password Reset OTP',
        text: expect.stringContaining('654321'),
      }),
    );
  });

  it('sends order confirmation email', async () => {
    await service.sendOrderConfirmation('buyer@example.com', {
      id: 42,
      totalAmount: 199.5,
      itemCount: 3,
    });

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'buyer@example.com',
        subject: 'Order #42 Confirmation',
        text: expect.stringContaining('$199.50'),
      }),
    );
  });
});
