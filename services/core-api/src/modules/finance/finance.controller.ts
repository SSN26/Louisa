import { BadRequestException, Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Finance, Invoicing & Sandbox Payments')
@ApiBearerAuth()
@Controller('api/v1/finance')
export class FinanceController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService
  ) {}

  @RequirePermissions('finance:view_reports')
  @Get('summary')
  async summary(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return {};
    const [invoices, payments, expenses, quotations] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { tenantId: user.tenantId },
        include: { clientOrg: true, items: true, payments: true },
        orderBy: { issuedAt: 'desc' },
      }),
      this.prisma.paymentRecord.findMany({
        where: { tenantId: user.tenantId },
        orderBy: { paidAt: 'desc' },
      }),
      this.prisma.operatingExpense.findMany({
        where: { tenantId: user.tenantId },
        orderBy: { incurredAt: 'desc' },
      }),
      this.prisma.serviceQuotation.findMany({
        where: { tenantId: user.tenantId },
        include: { clientOrg: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const totalBilledUsd = invoices.reduce((s, i) => s + i.totalAmount, 0);
    const totalCollectedUsd = payments.reduce((s, p) => s + p.amount, 0);
    const outstandingUsd = invoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.amountPaid), 0);
    const totalExpensesUsd = expenses.reduce((s, e) => s + e.amountUsd, 0);

    return {
      totals: {
        totalBilledUsd: Number(totalBilledUsd.toFixed(2)),
        totalCollectedUsd: Number(totalCollectedUsd.toFixed(2)),
        outstandingUsd: Number(outstandingUsd.toFixed(2)),
        totalExpensesUsd: Number(totalExpensesUsd.toFixed(2)),
        netOperatingPositionUsd: Number((totalCollectedUsd - totalExpensesUsd).toFixed(2)),
      },
      invoices,
      payments,
      expenses,
      quotations,
    };
  }

  @RequirePermissions('finance:manage_invoices')
  @Post('invoices')
  async createInvoice(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      clientOrgId: string;
      departmentTag?: string;
      currency?: string;
      dueDate: string;
      taxRatePct?: number;
      items: Array<{ description: string; quantity: number; unitPrice: number }>;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    if (!body.items?.length) throw new BadRequestException('Invoice requires at least one line item.');

    const subtotal = body.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const taxAmount = Number(((subtotal * (body.taxRatePct || 0)) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const count = (await this.prisma.invoice.count({ where: { tenantId: user.tenantId } })) + 101;
    const invoiceNumber = `INV-${new Date().getUTCFullYear()}-${count}`;

    const invoice = await this.prisma.invoice.create({
      data: {
        tenantId: user.tenantId,
        clientOrgId: body.clientOrgId,
        invoiceNumber,
        departmentTag: body.departmentTag || 'GENERAL',
        currency: body.currency || 'USD',
        subtotal: Number(subtotal.toFixed(2)),
        taxAmount,
        totalAmount,
        dueDate: new Date(body.dueDate),
        items: {
          create: body.items.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: Number((item.quantity * item.unitPrice).toFixed(2)),
          })),
        },
      },
      include: { items: true, clientOrg: true },
    });

    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'INVOICE_CREATED',
      resource: 'Invoice',
      resourceId: invoice.id,
      details: { invoiceNumber, totalAmount },
    });

    return { invoice };
  }

  @RequirePermissions('finance:record_payments')
  @Post('invoices/:invoiceId/payments')
  async recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('invoiceId') invoiceId: string,
    @Body()
    body: {
      provider: 'PAYNOW_ZW_SANDBOX' | 'ECOCASH_SANDBOX' | 'STRIPE_SANDBOX' | 'BANK_EFT';
      amount: number;
      providerRef?: string;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    if (body.amount <= 0) throw new BadRequestException('Payment amount must be positive.');

    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, tenantId: user.tenantId },
    });
    if (!invoice) throw new BadRequestException('Invoice not found.');

    const receiptNumber = `RCP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const payment = await this.prisma.paymentRecord.create({
      data: {
        tenantId: user.tenantId,
        invoiceId: invoice.id,
        receiptNumber,
        provider: body.provider,
        providerRef: body.providerRef || `SBX-${Date.now()}`,
        amount: body.amount,
        currency: invoice.currency,
        sandboxMode: body.provider.includes('SANDBOX') || process.env.PAYMENT_SANDBOX_MODE === 'true',
      },
    });

    const newPaid = Number((invoice.amountPaid + body.amount).toFixed(2));
    const newStatus = newPaid >= invoice.totalAmount ? 'PAID' : 'PARTIAL';

    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: newPaid, status: newStatus as any },
    });

    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'PAYMENT_RECORDED',
      resource: 'PaymentRecord',
      resourceId: payment.id,
      details: { invoiceNumber: invoice.invoiceNumber, amount: body.amount, provider: body.provider },
    });

    return { payment, invoiceStatus: newStatus };
  }
}
