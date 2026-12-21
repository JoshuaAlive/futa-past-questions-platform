import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

interface EmailJob {
  to: string;
  subject: string;
  html: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private resend: Resend | null = null;
  private readonly brevoApiKey: string | null = null;
  private readonly fromAddress: string;
  private readonly senderName: string;
  private readonly senderEmail: string;
  private queue: EmailJob[] = [];
  private isProcessing = false;

  constructor() {
    this.fromAddress = process.env.EMAIL_FROM || 'FUTA StudyHub <onboarding@resend.dev>';
    const parsed = this.parseFromAddress(this.fromAddress);
    this.senderName = parsed.name;
    this.senderEmail = parsed.email;

    if (process.env.BREVO_API_KEY?.trim()) {
      this.brevoApiKey = process.env.BREVO_API_KEY.trim();
      this.logger.log(`Email provider initialized: Brevo (sender: ${this.senderEmail})`);
    } else if (process.env.RESEND_API_KEY?.trim()) {
      this.resend = new Resend(process.env.RESEND_API_KEY.trim());
      this.logger.log(`Email provider initialized: Resend (sender: ${this.senderEmail})`);
    } else {
      this.logger.warn('No BREVO_API_KEY or RESEND_API_KEY configured; emails will be logged to console only.');
    }
  }

  private parseFromAddress(raw: string): { name: string; email: string } {
    const match = raw.match(/^(.*?)<([^>]+)>$/);
    if (match) {
      return {
        name: match[1].trim().replace(/^["']|["']$/g, '') || 'FUTA StudyHub',
        email: match[2].trim(),
      };
    }
    return {
      name: 'FUTA StudyHub',
      email: raw.trim(),
    };
  }

  /**
   * Enqueues a transactional email so API responses are never blocked (FR-7.8).
   */
  enqueueEmail(job: EmailJob): void {
    this.queue.push(job);
    if (!this.isProcessing) {
      setImmediate(() => this.processQueue());
    }
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    while (this.queue.length > 0) {
      const job = this.queue.shift();
      if (!job) continue;

      try {
        if (this.brevoApiKey) {
          const response = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
              'api-key': this.brevoApiKey,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              sender: {
                name: this.senderName,
                email: this.senderEmail,
              },
              to: [{ email: job.to }],
              subject: job.subject,
              htmlContent: job.html,
            }),
          });

          if (!response.ok) {
            const errorText = await response.text();
            this.logger.error(`Brevo failed for ${job.to} (HTTP ${response.status}): ${errorText}`);
            continue;
          }

          this.logger.log(`Transactional email sent via Brevo to ${job.to}: ${job.subject}`);
        } else if (this.resend) {
          const { error } = await this.resend.emails.send({
            from: this.fromAddress,
            to: job.to,
            subject: job.subject,
            html: job.html,
          });

          if (error) {
            this.logger.error(`Resend failed for ${job.to}: ${error.message}`);
            continue;
          }

          this.logger.log(`Transactional email sent via Resend to ${job.to}: ${job.subject}`);
        } else {
          this.logger.log(
            `[DEV EMAIL PREVIEW] To: ${job.to} | Subject: ${job.subject} | Content: ${job.html.replace(/<[^>]+>/g, ' ').trim()}`,
          );
        }
      } catch (err) {
        this.logger.error(`Failed to send email to ${job.to}: ${(err as Error).message}`);
      }
    }

    this.isProcessing = false;
  }

  sendRegistrationOtp(email: string, name: string, otpCode: string): void {
    this.enqueueEmail({
      to: email,
      subject: 'Verify your FUTA Digital Past Questions Account',
      html: `
        <div style="font-family: sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #4c1d95; margin-top: 0;">FUTA Digital Past Questions</h2>
          <p>Hello <strong>${name}</strong>,</p>
          <p>Use the 6-digit verification code below to verify your email address. This code expires in <strong>10 minutes</strong>:</p>
          <div style="background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 8px; padding: 16px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #4c1d95;">
            ${otpCode}
          </div>
          <p style="color: #64748b; font-size: 13px; margin-top: 20px;">If you did not create an account on FUTA DigitalPQ, please ignore this email.</p>
        </div>
      `,
    });
  }

  sendPasswordResetOtp(email: string, name: string, otpCode: string): void {
    this.enqueueEmail({
      to: email,
      subject: 'Password Reset Code - FUTA Digital Past Questions',
      html: `
        <div style="font-family: sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #4c1d95; margin-top: 0;">Reset Your Password</h2>
          <p>Hello <strong>${name}</strong>,</p>
          <p>You requested to reset your password on FUTA Digital Past Questions. Enter this 6-digit code within <strong>10 minutes</strong>:</p>
          <div style="background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 8px; padding: 16px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #4c1d95;">
            ${otpCode}
          </div>
          <p style="color: #64748b; font-size: 13px; margin-top: 20px;">If you did not request a password reset, your account remains secure.</p>
        </div>
      `,
    });
  }

  sendClassRepRequestReceived(email: string, name: string, departmentName: string, level: number): void {
    this.enqueueEmail({
      to: email,
      subject: 'Class Rep Application Received - FUTA DigitalPQ',
      html: `
        <div style="font-family: sans-serif; max-width: 540px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #4c1d95;">Class Rep Request Received</h2>
          <p>Hello <strong>${name}</strong>,</p>
          <p>We have received your application for Class Representative status for <strong>${departmentName} (${level} Level)</strong>.</p>
          <p>An administrator will review your request shortly and you will receive an email once a decision is made.</p>
        </div>
      `,
    });
  }

  sendClassRepDecision(
    email: string,
    name: string,
    status: 'APPROVED' | 'REJECTED' | 'REVOKED',
    reason?: string,
  ): void {
    const subjectMap = {
      APPROVED: 'Congratulations! Your Class Rep Status is Approved',
      REJECTED: 'Update on Your Class Rep Request - FUTA DigitalPQ',
      REVOKED: 'Notice: Your Class Rep Status Has Been Revoked',
    };

    const bodyMap = {
      APPROVED: `<p>Your Class Representative request has been <strong>approved</strong>! You now have full access to upload past questions, test questions, and course materials for your department.</p>`,
      REJECTED: `<p>Your Class Representative request was not approved at this time.</p>${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}<p>You can submit a new request with updated verification proof from your dashboard.</p>`,
      REVOKED: `<p>Your Class Representative upload privileges have been revoked by an administrator.</p>${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}`,
    };

    this.enqueueEmail({
      to: email,
      subject: subjectMap[status],
      html: `
        <div style="font-family: sans-serif; max-width: 540px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #4c1d95;">FUTA Digital Past Questions</h2>
          <p>Hello <strong>${name}</strong>,</p>
          ${bodyMap[status]}
        </div>
      `,
    });
  }

  sendUploadRemovedNotification(email: string, name: string, title: string, reason?: string): void {
    this.enqueueEmail({
      to: email,
      subject: 'Notice: An Uploaded Item Was Removed - FUTA DigitalPQ',
      html: `
        <div style="font-family: sans-serif; max-width: 540px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #4c1d95;">Content Moderation Notice</h2>
          <p>Hello <strong>${name}</strong>,</p>
          <p>Your upload <strong>"${title}"</strong> was removed by a platform administrator.</p>
          ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
        </div>
      `,
    });
  }
}
