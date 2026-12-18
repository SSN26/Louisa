import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('CEO & Executive Intelligence')
@ApiBearerAuth()
@Controller('api/v1/ceo')
export class CeoController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @RequirePermissions('ceo:view_dashboard')
  @Get('intelligence')
  async getExecutiveIntelligence(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return {};
    const tenantId = user.tenantId;
    const now = new Date();
    const monthStart = new Date(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const quarterStart = new Date(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3, 1);
    const yearStart = new Date(now.getUTCFullYear(), 0, 1);

    const [
      samples,
      allocations,
      results,
      equipment,
      qcRuns,
      ncrs,
      audits,
      invoices,
      payments,
      expenses,
      clients,
      departments,
      reports,
    ] = await Promise.all([
      this.prisma.sample.findMany({ where: { tenantId }, include: { clientOrg: true } }),
      this.prisma.testAllocation.findMany({
        where: { tenantId },
        include: { department: true, catalogueItem: true },
      }),
      this.prisma.testResult.findMany({ where: { tenantId } }),
      this.prisma.equipment.findMany({ where: { tenantId } }),
      this.prisma.qcRun.findMany({ where: { tenantId } }),
      this.prisma.nonConformance.findMany({ where: { tenantId } }),
      this.prisma.auditRecord.findMany({ where: { tenantId } }),
      this.prisma.invoice.findMany({ where: { tenantId }, include: { clientOrg: true } }),
      this.prisma.paymentRecord.findMany({ where: { tenantId } }),
      this.prisma.operatingExpense.findMany({ where: { tenantId } }),
      this.prisma.clientOrganization.findMany({ where: { tenantId } }),
      this.prisma.department.findMany({ where: { tenantId } }),
      this.prisma.labReport.findMany({ where: { tenantId } }),
    ]);

    const sumPaymentsSince = (since?: Date) =>
      payments
        .filter((p) => !since || p.paidAt >= since)
        .reduce((acc, p) => acc + p.amount, 0);

    const totalRevenue = sumPaymentsSince();
    const monthlyRevenue = sumPaymentsSince(monthStart);
    const quarterlyRevenue = sumPaymentsSince(quarterStart);
    const annualRevenue = sumPaymentsSince(yearStart);
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amountUsd, 0);
    const outstandingInvoices = invoices.filter((i) => i.status !== 'PAID' && i.status !== 'VOID');
    const outstandingBalance = outstandingInvoices.reduce(
      (acc, i) => acc + Math.max(0, i.totalAmount - i.amountPaid),
      0
    );

    const revenueByDepartment: Record<string, number> = {};
    for (const inv of invoices) {
      const dept = inv.departmentTag || 'GENERAL';
      revenueByDepartment[dept] = Number(((revenueByDepartment[dept] || 0) + inv.totalAmount).toFixed(2));
    }

    const revenueByClient: Record<string, number> = {};
    for (const inv of invoices) {
      const name = inv.clientOrg?.name || inv.clientOrgId;
      revenueByClient[name] = Number(((revenueByClient[name] || 0) + inv.totalAmount).toFixed(2));
    }

    const completedAllocations = allocations.filter((a) => a.completedAt && a.scheduledAt);
    const avgTurnaroundHours = completedAllocations.length
      ? Number(
          (
            completedAllocations.reduce(
              (s, a) => s + (a.completedAt!.getTime() - a.scheduledAt.getTime()) / 3600_000,
              0
            ) / completedAllocations.length
          ).toFixed(2)
        )
      : 0;

    const overdueTests = allocations.filter(
      (a) => !a.completedAt && a.dueAt && a.dueAt < now
    ).length;

    const departmentPerformance = departments.map((d) => {
      const deptAllocs = allocations.filter((a) => a.departmentId === d.id);
      const done = deptAllocs.filter((a) => a.completedAt);
      const avgTat = done.length
        ? Number(
            (
              done.reduce(
                (s, a) => s + (a.completedAt!.getTime() - a.scheduledAt.getTime()) / 3600_000,
                0
              ) / done.length
            ).toFixed(2)
          )
        : 0;
      return {
        departmentCode: d.code,
        departmentName: d.name,
        targetTatHr: d.targetTatHr,
        actualAvgTatHr: avgTat,
        totalTests: deptAllocs.length,
        overdueTests: deptAllocs.filter((a) => !a.completedAt && a.dueAt && a.dueAt < now).length,
      };
    });

    const qcFailures = qcRuns.filter((q) => !q.passed).length;
    const repeatedTests = results.filter((r) => r.isRepeatedTest).length;
    const calibrationCompliantCount = equipment.filter(
      (e) => e.nextCalibrationAt && e.nextCalibrationAt >= now && e.status === 'OPERATIONAL'
    ).length;
    const calibrationCompliancePct = equipment.length
      ? Number(((calibrationCompliantCount / equipment.length) * 100).toFixed(1))
      : 100;

    const avgEquipmentUtilizationPct = equipment.length
      ? Number(
          (equipment.reduce((s, e) => s + e.utilizationPct, 0) / equipment.length).toFixed(1)
        )
      : 0;

    const testCounts: Record<string, number> = {};
    for (const a of allocations) {
      const label = a.catalogueItem.name;
      testCounts[label] = (testCounts[label] || 0) + 1;
    }
    const mostRequestedTests = Object.entries(testCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    const pendingApprovalReports = reports.filter((r) => r.status !== 'RELEASED').length;

    return {
      generatedAt: now.toISOString(),
      dataSource: 'LIVE_POSTGRES_AGGREGATION',
      financialPerformance: {
        totalRevenueUsd: Number(totalRevenue.toFixed(2)),
        monthlyRevenueUsd: Number(monthlyRevenue.toFixed(2)),
        quarterlyRevenueUsd: Number(quarterlyRevenue.toFixed(2)),
        annualRevenueUsd: Number(annualRevenue.toFixed(2)),
        totalBilledUsd: Number(invoices.reduce((s, i) => s + i.totalAmount, 0).toFixed(2)),
        outstandingBalanceUsd: Number(outstandingBalance.toFixed(2)),
        outstandingInvoiceCount: outstandingInvoices.length,
        operatingExpensesUsd: Number(totalExpenses.toFixed(2)),
        netMarginUsd: Number((totalRevenue - totalExpenses).toFixed(2)),
        revenueByDepartment,
        revenueByClient,
      },
      operationalPerformance: {
        totalSamplesReceived: samples.length,
        samplesProcessed: samples.filter((s) =>
          ['APPROVED', 'REPORT_GENERATED', 'CLIENT_NOTIFIED'].includes(s.workflowStage)
        ).length,
        pendingSamples: samples.filter(
          (s) => !['APPROVED', 'REPORT_GENERATED', 'CLIENT_NOTIFIED', 'REJECTED', 'DISPOSED'].includes(s.workflowStage)
        ).length,
        completedTests: completedAllocations.length,
        overdueTests,
        avgTurnaroundHours,
        avgEquipmentUtilizationPct,
        departmentPerformance,
      },
      qualityPerformance: {
        totalQcRuns: qcRuns.length,
        qcFailures,
        openNonConformances: ncrs.filter((n) => n.status !== 'CLOSED').length,
        totalAudits: audits.length,
        auditFindingsCount: audits.reduce((s, a) => s + a.findingsCnt, 0),
        repeatedTests,
        calibrationCompliancePct,
        pendingApprovalReports,
      },
      businessIntelligence: {
        activeClients: clients.filter((c) => c.isActive).length,
        mostRequestedTests,
        businessRisks: [
          ...(overdueTests > 0 ? [`${overdueTests} overdue test allocation(s) breaching SLA.`] : []),
          ...(calibrationCompliancePct < 100
            ? [`Calibration compliance at ${calibrationCompliancePct}% — review overdue instruments.`]
            : []),
          ...(outstandingBalance > 0
            ? [`$${outstandingBalance.toFixed(2)} in outstanding receivables across ${outstandingInvoices.length} invoice(s).`]
            : []),
        ],
      },
    };
  }
}
