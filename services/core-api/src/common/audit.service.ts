import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async log(params: {
    tenantId?: string | null;
    userId?: string | null;
    userEmail: string;
    userRole: string;
    action: string;
    resource: string;
    resourceId?: string | null;
    details?: Record<string, unknown>;
    ipAddress?: string;
  }): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: params.tenantId ?? null,
          userId: params.userId ?? null,
          userEmail: params.userEmail,
          userRole: params.userRole,
          action: params.action,
          resource: params.resource,
          resourceId: params.resourceId ?? null,
          detailsJson: params.details ? JSON.stringify(params.details) : null,
          ipAddress: params.ipAddress || '127.0.0.1',
        },
      });
    } catch (err) {
      console.error('Audit log failure:', err);
    }
  }
}
