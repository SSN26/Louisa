import { Inject, Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async dispatch(params: {
    tenantId: string;
    userId?: string | null;
    channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';
    recipient: string;
    subject: string;
    body: string;
    eventType: string;
  }) {
    let status = 'LOGGED_CONSOLE';
    let providerId: string | null = null;

    if (params.channel === 'EMAIL' && process.env.EMAIL_ENABLED === 'true') {
      try {
        if (process.env.RESEND_API_KEY) {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: `${process.env.EMAIL_FROM_NAME || 'Louisa Lab'} <${process.env.EMAIL_FROM_ADDRESS || 'noreply@louisa.local'}>`,
              to: [params.recipient],
              subject: params.subject,
              text: params.body,
            }),
          });
          if (res.ok) {
            const data: any = await res.json();
            status = 'SENT';
            providerId = data?.id || null;
          } else {
            status = 'FAILED';
          }
        } else if (process.env.SMTP_HOST) {
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            auth: process.env.SMTP_USER
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
              : undefined,
          });
          const info = await transporter.sendMail({
            from: process.env.EMAIL_FROM_ADDRESS || 'noreply@louisa.local',
            to: params.recipient,
            subject: params.subject,
            text: params.body,
          });
          status = 'SENT';
          providerId = info.messageId;
        }
      } catch {
        status = 'FAILED';
      }
    } else if (params.channel === 'SMS' && process.env.SMS_ENABLED === 'true') {
      if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
        status = 'CONFIGURED_READY';
      }
    } else if (params.channel === 'WHATSAPP' && process.env.WHATSAPP_ENABLED === 'true') {
      if (process.env.WHATSAPP_API_URL && process.env.WHATSAPP_ACCESS_TOKEN) {
        status = 'CONFIGURED_READY';
      }
    } else if (params.channel === 'IN_APP') {
      status = 'DELIVERED';
    }

    return this.prisma.notificationLog.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId || null,
        channel: params.channel,
        recipient: params.recipient,
        subject: params.subject,
        body: params.body,
        eventType: params.eventType,
        status,
        providerId,
      },
    });
  }
}
