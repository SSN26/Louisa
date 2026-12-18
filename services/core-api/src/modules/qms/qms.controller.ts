import { Body, Controller, Get, Inject, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Quality Management System (ISO/IEC 17025)')
@ApiBearerAuth()
@Controller('api/v1/qms')
export class QmsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService
  ) {}

  @RequirePermissions('qms:view')
  @Get('overview')
  async overview(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return {};
    const [documents, qcRuns, ncrs, capas, audits, risks, competencies] = await Promise.all([
      this.prisma.qmsDocument.findMany({ where: { tenantId: user.tenantId }, orderBy: { updatedAt: 'desc' } }),
      this.prisma.qcRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { runAt: 'desc' }, take: 50 }),
      this.prisma.nonConformance.findMany({
        where: { tenantId: user.tenantId },
        include: { capaActions: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.capaAction.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.auditRecord.findMany({ where: { tenantId: user.tenantId }, orderBy: { scheduledAt: 'desc' } }),
      this.prisma.riskRegisterItem.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.competencyRecord.findMany({
        where: { tenantId: user.tenantId },
        include: { user: { select: { fullName: true, role: true } } },
      }),
    ]);

    return {
      complianceDisclaimer:
        'Louisa supports configurable ISO/IEC 17025 quality workflows, records, and audit trails. Software usage does not by itself grant accreditation or guarantee regulatory compliance.',
      documents,
      qcRuns,
      ncrs,
      capas,
      audits,
      risks,
      competencies,
    };
  }

  @RequirePermissions('qms:manage_documents')
  @Post('documents')
  async createDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      docCode: string;
      title: string;
      category: string;
      version: string;
      isoClause?: string;
      content: string;
      reviewDueAt: string;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const doc = await this.prisma.qmsDocument.create({
      data: {
        tenantId: user.tenantId,
        docCode: body.docCode.trim().toUpperCase(),
        title: body.title,
        category: body.category,
        version: body.version,
        isoClause: body.isoClause || null,
        content: body.content,
        reviewDueAt: new Date(body.reviewDueAt),
        ownerUserId: user.userId,
      },
    });
    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'QMS_DOCUMENT_CREATED',
      resource: 'QmsDocument',
      resourceId: doc.id,
    });
    return { document: doc };
  }

  @RequirePermissions('qms:view')
  @Post('qc-runs')
  async recordQcRun(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: { testCode: string; controlLot: string; measuredValue: number; targetMean: number; targetSd: number }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    if (body.targetSd <= 0) throw new Error('targetSd must be > 0');
    const zScore = Number(((body.measuredValue - body.targetMean) / body.targetSd).toFixed(3));
    const passed = Math.abs(zScore) <= 2.0; // Westgard 1-2s warning/control boundary
    const qcRun = await this.prisma.qcRun.create({
      data: {
        tenantId: user.tenantId,
        testCode: body.testCode,
        controlLot: body.controlLot,
        measuredValue: body.measuredValue,
        targetMean: body.targetMean,
        targetSd: body.targetSd,
        zScore,
        passed,
        operatorName: user.fullName,
      },
    });
    return { qcRun };
  }

  @RequirePermissions('qms:manage_ncr_capa')
  @Post('ncrs')
  async createNcr(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      title: string;
      description: string;
      severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      sourceModule: string;
      sampleId?: string;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const count = (await this.prisma.nonConformance.count({ where: { tenantId: user.tenantId } })) + 1;
    const ncr = await this.prisma.nonConformance.create({
      data: {
        tenantId: user.tenantId,
        ncrNumber: `NCR-${new Date().getUTCFullYear()}-${String(count).padStart(4, '0')}`,
        title: body.title,
        description: body.description,
        severity: body.severity,
        sourceModule: body.sourceModule,
        sampleId: body.sampleId || null,
        raisedById: user.userId,
      },
    });
    return { ncr };
  }

  @RequirePermissions('qms:manage_ncr_capa')
  @Post('capas')
  async createCapa(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      ncrId: string;
      actionType?: string;
      rootCause: string;
      actionPlan: string;
      ownerName: string;
      dueDate: string;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const capa = await this.prisma.capaAction.create({
      data: {
        tenantId: user.tenantId,
        ncrId: body.ncrId,
        actionType: body.actionType || 'CORRECTIVE',
        rootCause: body.rootCause,
        actionPlan: body.actionPlan,
        ownerName: body.ownerName,
        dueDate: new Date(body.dueDate),
      },
    });
    return { capa };
  }
}
