import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { AppConfigService } from '../../config/app-config.service';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;

  constructor(private readonly config: AppConfigService) {
    if (config.smtpHost && config.smtpHost.trim().length > 0 && !config.openApiGen) {
      this.transporter = nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: config.smtpPort === 465,
        auth:
          config.smtpUser && config.smtpPass
            ? {
                user: config.smtpUser,
                pass: config.smtpPass,
              }
            : undefined,
      });
    } else {
      this.transporter = null;
    }
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transporter) {
      this.logger.log(
        JSON.stringify({
          transport: 'console',
          from: this.config.smtpFrom,
          to: message.to,
          subject: message.subject,
          text: message.text,
        }),
      );
      return;
    }

    await this.transporter.sendMail({
      from: this.config.smtpFrom,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }

  async sendVerifyEmail(to: string, fullName: string, verifyUrl: string): Promise<void> {
    const safeName = escapeHtml(fullName);
    const safeUrl = escapeHtml(verifyUrl);
    await this.send({
      to,
      subject: 'Verify your Supply Chain Tracking account',
      text: `Hello ${fullName}, your account has been registered and awaits admin approval. Verification reference: ${verifyUrl}`,
      html: `<p>Hello ${safeName},</p><p>Your organization account has been registered and awaits administrator approval.</p><p>Reference: <a href="${safeUrl}">${safeUrl}</a></p>`,
    });
  }

  async sendPasswordReset(to: string, fullName: string, resetUrl: string): Promise<void> {
    const safeName = escapeHtml(fullName);
    const safeUrl = escapeHtml(resetUrl);
    await this.send({
      to,
      subject: 'Password reset request',
      text: `Hello ${fullName}, use the following link within 1 hour to reset your password: ${resetUrl}`,
      html: `<p>Hello ${safeName},</p><p>Use the link below within 1 hour to reset your password:</p><p><a href="${safeUrl}">${safeUrl}</a></p>`,
    });
  }

  async sendTransferReceived(
    to: string,
    batchNumber: string,
    fromOrgName: string,
    transferId: string,
  ): Promise<void> {
    const safeBatch = escapeHtml(batchNumber);
    const safeOrg = escapeHtml(fromOrgName);
    await this.send({
      to,
      subject: `Incoming custody transfer for batch ${batchNumber}`,
      text: `${fromOrgName} initiated a custody transfer for batch ${batchNumber} (Transfer ID: ${transferId}). Please accept or reject before it expires.`,
      html: `<p><strong>${safeOrg}</strong> initiated a custody transfer for batch <strong>${safeBatch}</strong>.</p><p>Transfer ID: <code>${escapeHtml(transferId)}</code></p>`,
    });
  }

  async sendTransferAccepted(
    to: string,
    batchNumber: string,
    toOrgName: string,
    transferId: string,
  ): Promise<void> {
    const safeBatch = escapeHtml(batchNumber);
    const safeOrg = escapeHtml(toOrgName);
    await this.send({
      to,
      subject: `Custody transfer accepted for batch ${batchNumber}`,
      text: `${toOrgName} accepted custody of batch ${batchNumber} (Transfer ID: ${transferId}).`,
      html: `<p><strong>${safeOrg}</strong> accepted custody of batch <strong>${safeBatch}</strong>.</p><p>Transfer ID: <code>${escapeHtml(transferId)}</code></p>`,
    });
  }

  async sendRecallNotice(
    to: string,
    batchNumber: string,
    productName: string,
    reason: string,
  ): Promise<void> {
    await this.send({
      to,
      subject: `URGENT: Batch ${batchNumber} recalled`,
      text: `Batch ${batchNumber} (${productName}) has been recalled. Reason: ${reason}. All active QR tokens have been revoked.`,
      html: `<p><strong>URGENT RECALL:</strong> Batch <strong>${escapeHtml(batchNumber)}</strong> (${escapeHtml(productName)}) has been recalled.</p><p>Reason: ${escapeHtml(reason)}</p><p>All active QR tokens have been revoked.</p>`,
    });
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
