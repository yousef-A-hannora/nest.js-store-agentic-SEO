import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface OrderConfirmationMailData {
  id: number;
  totalAmount: number;
  itemCount: number;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly fromAddress: string;
  private readonly isSmtpConfigured: boolean;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') || 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    this.fromAddress =
      this.configService.get<string>('MAIL_FROM') || 'no-reply@store.local';

    this.isSmtpConfigured = Boolean(host && user && pass);

    if (this.isSmtpConfigured) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
    } else {
      this.transporter = nodemailer.createTransport({
        jsonTransport: true,
      });
    }
  }

  private async sendMail(
    to: string,
    subject: string,
    text: string,
    html: string,
  ): Promise<void> {
    await this.transporter.sendMail({
      from: this.fromAddress,
      to,
      subject,
      text,
      html,
    });

    if (!this.isSmtpConfigured) {
      this.logger.log(`[Dev Mail] To: ${to} | Subject: ${subject}`);
    }
  }

  async sendVerificationOtp(email: string, otp: string): Promise<void> {
    const subject = 'Verify your email address';
    const text = `Your verification OTP is: ${otp}. It expires in 5 minutes.`;
    const html = `<p>Your verification OTP is: <strong>${otp}</strong></p><p>It expires in 5 minutes.</p>`;
    await this.sendMail(email, subject, text, html);
  }

  async sendPasswordResetOtp(email: string, otp: string): Promise<void> {
    const subject = 'Password Reset OTP';
    const text = `Your password reset OTP is: ${otp}. It expires in 5 minutes.`;
    const html = `<p>Your password reset OTP is: <strong>${otp}</strong></p><p>It expires in 5 minutes.</p>`;
    await this.sendMail(email, subject, text, html);
  }

  async sendOrderConfirmation(
    email: string,
    order: OrderConfirmationMailData,
  ): Promise<void> {
    const subject = `Order #${order.id} Confirmation`;
    const text = `Thank you for your order #${order.id}. Items: ${order.itemCount}, Total: $${order.totalAmount.toFixed(2)}.`;
    const html = `<p>Thank you for your order <strong>#${order.id}</strong>.</p><p>Items: ${order.itemCount}<br/>Total: <strong>$${order.totalAmount.toFixed(2)}</strong></p>`;
    await this.sendMail(email, subject, text, html);
  }
}
