import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (host && user && pass && !user.includes('ethereal-user')) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.configService.get<number>('SMTP_PORT', 587),
        secure: this.configService.get<string>('SMTP_SECURE') === 'true',
        auth: { user, pass },
      });
    }
  }

  async sendMail(to: string, subject: string, html: string): Promise<boolean> {
    const from = this.configService.get<string>('EMAIL_FROM', 'VoiceFlow AI <noreply@voiceflow.local>');
    if (!this.transporter) {
      this.logger.log(`[Email Simulated in Dev] To=${to} Subject="${subject}"`);
      return true;
    }

    try {
      await this.transporter.sendMail({ from, to, subject, html });
      return true;
    } catch (err) {
      this.logger.warn(`Failed to send email to ${to}: ${(err as Error).message}`);
      return false;
    }
  }
}
