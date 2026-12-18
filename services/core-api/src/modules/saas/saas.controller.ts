import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import * as bcrypt from 'bcryptjs';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('SaaS Platform Administration')
@ApiBearerAuth()
@Controller('api/v1/saas')
export class SaasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService
  ) {}

  @RequirePermissions('platform:view_analytics')
  @Get('overview')
  async overview() {
    const [tenants, subscriptions, samplesCount, openTickets] = await Promise.all([
      this.prisma.tenant.findMany({
        include: {
          subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
          _count: { select: { users: true, samples: true, labReports: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.subscription.findMany({ where: { status: 'ACTIVE' } }),
      this.prisma.sample.count(),
      this.prisma.platformSupportTicket.count({ where: { status: 'OPEN' } }),
    ]);

    const mrrUsd = subscriptions.reduce((acc, s) => acc + s.monthlyFeeUsd, 0);
    const totalAiTokensUsed = tenants.reduce((acc, t) => acc + t.aiTokensUsed, 0);

    return {
      metrics: {
        totalTenants: tenants.length,
        activeTenants: tenants.filter((t) => t.isActive).length,
        mrrUsd,
        totalSamplesAcrossPlatform: samplesCount,
        totalAiTokensUsed,
        openSupportTickets: openTickets,
      },
      tenants,
    };
  }

  @RequirePermissions('platform:manage_tenants')
  @Post('tenants')
  async createTenant(
    @CurrentUser() actor: AuthenticatedUser,
    @Body()
    body: {
      name: string;
      slug: string;
      code: string;
      primaryDiscipline: string;
      country?: string;
      city?: string;
      ownerEmail: string;
      ownerName: string;
      ownerPassword: string;
      subscriptionPlan?: string;
      monthlyFeeUsd?: number;
    }
  ) {
    const passwordHash = await bcrypt.hash(body.ownerPassword, 10);
    const slug = body.slug.trim().toLowerCase();

    const tenant = await this.prisma.tenant.create({
      data: {
        code: body.code.trim().toUpperCase(),
        slug,
        name: body.name.trim(),
        primaryDiscipline: body.primaryDiscipline as any,
        country: body.country || 'Zimbabwe',
        city: body.city || 'Harare',
        portalUrl: `/lab/${slug}`,
        subscriptionPlan: body.subscriptionPlan || 'Enterprise Lab',
        subscriptionStatus: 'ACTIVE',
        subscriptions: {
          create: {
            planName: body.subscriptionPlan || 'Enterprise Lab',
            monthlyFeeUsd: body.monthlyFeeUsd ?? 499,
            status: 'ACTIVE',
          },
        },
      },
    });

    const owner = await this.prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: body.ownerEmail.trim().toLowerCase(),
        fullName: body.ownerName.trim(),
        role: 'LAB_OWNER',
        passwordHash,
      },
      select: { id: true, email: true, fullName: true, role: true },
    });

    await this.audit.log({
      tenantId: tenant.id,
      userId: actor.userId,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'SAAS_TENANT_CREATED',
      resource: 'Tenant',
      resourceId: tenant.id,
    });

    return { tenant, owner };
  }

  @RequirePermissions('platform:manage_tenants')
  @Patch('tenants/:tenantId/status')
  async updateTenantStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('tenantId') tenantId: string,
    @Body() body: { isActive: boolean; subscriptionStatus?: string }
  ) {
    const tenant = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        isActive: body.isActive,
        ...(body.subscriptionStatus ? { subscriptionStatus: body.subscriptionStatus as any } : {}),
      },
    });
    await this.audit.log({
      tenantId,
      userId: actor.userId,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'SAAS_TENANT_STATUS_UPDATED',
      resource: 'Tenant',
      resourceId: tenantId,
      details: body,
    });
    return { tenant };
  }

  @Get('support-tickets')
  async listTickets(@CurrentUser() user: AuthenticatedUser) {
    const where = user.role === 'SUPER_ADMIN' ? {} : { tenantId: user.tenantId || '__none__' };
    const tickets = await this.prisma.platformSupportTicket.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return { tickets };
  }

  @Post('support-tickets')
  async createTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { subject: string; message: string; priority?: string }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const ticket = await this.prisma.platformSupportTicket.create({
      data: {
        tenantId: user.tenantId,
        createdBy: user.email,
        subject: body.subject,
        message: body.message,
        priority: body.priority || 'NORMAL',
      },
    });
    return { ticket };
  }
}
