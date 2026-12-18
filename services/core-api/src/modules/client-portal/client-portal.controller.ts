import { BadRequestException, Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Client & Customer Portal')
@ApiBearerAuth()
@Controller('api/v1/client-portal')
export class ClientPortalController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @RequirePermissions('sample:view')
  @Get('overview')
  async overview(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId || !user.clientOrgId) {
      throw new BadRequestException('Client organisation context required.');
    }
    const [clientOrg, requests, samples, reports, invoices] = await Promise.all([
      this.prisma.clientOrganization.findFirst({
        where: { id: user.clientOrgId, tenantId: user.tenantId },
      }),
      this.prisma.sampleRequest.findMany({
        where: { tenantId: user.tenantId, clientOrgId: user.clientOrgId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.sample.findMany({
        where: { tenantId: user.tenantId, clientOrgId: user.clientOrgId },
        include: {
          custodyEvents: { orderBy: { occurredAt: 'desc' }, take: 5 },
          allocations: { include: { catalogueItem: true } },
        },
        orderBy: { receivedAt: 'desc' },
      }),
      this.prisma.labReport.findMany({
        where: {
          tenantId: user.tenantId,
          sample: { clientOrgId: user.clientOrgId },
          status: { in: ['RELEASED', 'AMENDED'] },
        },
        include: { sample: true },
        orderBy: { issuedAt: 'desc' },
      }),
      this.prisma.invoice.findMany({
        where: { tenantId: user.tenantId, clientOrgId: user.clientOrgId },
        include: { items: true, payments: true },
        orderBy: { issuedAt: 'desc' },
      }),
    ]);

    return { clientOrg, requests, samples, reports, invoices };
  }

  @RequirePermissions('client:submit_requests')
  @Post('sample-requests')
  async submitSampleRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      sampleType: string;
      discipline: string;
      requestedTests: string[];
      notes?: string;
    }
  ) {
    if (!user.tenantId || !user.clientOrgId) {
      throw new BadRequestException('Client organisation context required.');
    }
    const count = (await this.prisma.sampleRequest.count({ where: { tenantId: user.tenantId } })) + 1;
    const reqNumber = `REQ-${new Date().getUTCFullYear()}-${String(count).padStart(4, '0')}`;
    const request = await this.prisma.sampleRequest.create({
      data: {
        tenantId: user.tenantId,
        clientOrgId: user.clientOrgId,
        requestNumber: reqNumber,
        sampleType: body.sampleType,
        discipline: body.discipline as any,
        requestedTestsJson: JSON.stringify(body.requestedTests || []),
        notes: body.notes || null,
      },
    });
    return { request };
  }

  @RequirePermissions('client:submit_requests')
  @Post('invoices/:invoiceId/pay-sandbox')
  async payInvoiceSandbox(
    @CurrentUser() user: AuthenticatedUser,
    @Param('invoiceId') invoiceId: string,
    @Body() body: { provider: 'PAYNOW_ZW_SANDBOX' | 'ECOCASH_SANDBOX' | 'STRIPE_SANDBOX' }
  ) {
    if (!user.tenantId || !user.clientOrgId) {
      throw new BadRequestException('Client organisation context required.');
    }
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, tenantId: user.tenantId, clientOrgId: user.clientOrgId },
    });
    if (!invoice) throw new BadRequestException('Invoice not found.');
    const remaining = Number((invoice.totalAmount - invoice.amountPaid).toFixed(2));
    if (remaining <= 0) throw new BadRequestException('Invoice is already settled.');

    const payment = await this.prisma.paymentRecord.create({
      data: {
        tenantId: user.tenantId,
        invoiceId: invoice.id,
        receiptNumber: `RCP-SBX-${Date.now()}`,
        provider: body.provider,
        providerRef: `CLIENT-SBX-${Date.now()}`,
        amount: remaining,
        currency: invoice.currency,
        sandboxMode: true,
      },
    });

    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: invoice.totalAmount, status: 'PAID' },
    });

    return { payment, status: 'PAID' };
  }
}
