import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { MailService } from './mail.service';

describe('MailService', () => {
  let service: MailService;
  let sendMailMock: jest.Mock<
    Promise<{ messageId: string }>,
    [{ to: string; subject: string; text: string; html: string }]
  >;

  beforeEach(async () => {
    sendMailMock = jest.fn(() => Promise.resolve({ messageId: 'msg-1' }));
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail: sendMailMock } as unknown as Transporter);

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
      }),
    );
    const payload = sendMailMock.mock.calls[0][0] as { text: string };
    expect(payload.text).toContain('123456');
  });

  it('sends password reset OTP email', async () => {
    await service.sendPasswordResetOtp('user@example.com', '654321');

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Password Reset OTP',
      }),
    );
    const payload = sendMailMock.mock.calls[0][0] as { text: string };
    expect(payload.text).toContain('654321');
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
      }),
    );
    const payload = sendMailMock.mock.calls[0][0] as { text: string };
    expect(payload.text).toContain('$199.50');
  });
});
