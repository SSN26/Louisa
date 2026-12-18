import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedUser } from '../../common/auth.decorators';

function getReportSecret(): string {
  return process.env.REPORT_SIGNING_SECRET || process.env.JWT_SECRET || 'louisa-dev-report-signing';
}

@Injectable()
export class ReportsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService
  ) {}

  private signVerification(reportNumber: string, version: number, sampleId: string): string {
    return crypto
      .createHmac('sha256', getReportSecret())
      .update(`${reportNumber}|v${version}|${sampleId}`)
      .digest('hex')
      .slice(0, 24)
      .toUpperCase();
  }

  async generateReport(
    user: AuthenticatedUser,
    sampleId: string,
    dto: {
      title?: string;
      interpretationSummary?: string;
      scientificFindings?: unknown;
      amendFromReportId?: string;
      amendmentReason?: string;
    }
  ) {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const sample = await this.prisma.sample.findFirst({
      where: { id: sampleId, tenantId: user.tenantId },
      include: {
        results: { include: { parameter: { include: { referenceRanges: true } } } },
      },
    });
    if (!sample) throw new NotFoundException('Sample not found.');
    if (!sample.results.length) {
      throw new BadRequestException('Cannot generate laboratory report before results are entered.');
    }

    const existingCount = await this.prisma.labReport.count({
      where: { tenantId: user.tenantId, sampleId },
    });
    const version = existingCount + 1;
    const reportNumber = `RPT-${sample.sampleNumber}`;
    const verificationCode = `LSA-VRF-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const signatureHmac = this.signVerification(reportNumber, version, sample.id);

    const allReviewed = sample.results.every(
      (r) => r.validationStatus === 'TECHNICALLY_REVIEWED' || r.validationStatus === 'APPROVED'
    );
    const allApproved = sample.results.every((r) => r.validationStatus === 'APPROVED');

    const status = dto.amendFromReportId
      ? 'AMENDED'
      : allApproved
      ? 'APPROVED'
      : allReviewed
      ? 'REVIEWED'
      : 'DRAFT';

    const report = await this.prisma.labReport.create({
      data: {
        tenantId: user.tenantId,
        sampleId: sample.id,
        reportNumber,
        version,
        status: status as any,
        title: dto.title || `Certificate of Analysis — ${sample.sampleNumber}`,
        interpretationSummary: dto.interpretationSummary || null,
        scientificFindingsJson: dto.scientificFindings ? JSON.stringify(dto.scientificFindings) : null,
        reviewedByName: allReviewed ? user.fullName : null,
        approvedByName: allApproved ? user.fullName : null,
        approvedByUserId: allApproved ? user.userId : null,
        verificationCode,
        signatureHmac,
        amendmentReason: dto.amendmentReason || null,
        parentReportId: dto.amendFromReportId || null,
      },
    });

    await this.prisma.sample.update({
      where: { id: sample.id },
      data: { workflowStage: 'REPORT_GENERATED' },
    });

    return report;
  }

  async releaseReport(user: AuthenticatedUser, reportId: string) {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const report = await this.prisma.labReport.findFirst({
      where: { id: reportId, tenantId: user.tenantId },
      include: {
        sample: {
          include: {
            clientOrg: true,
            results: true,
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Report not found.');
    if (report.isImmutable) {
      throw new ForbiddenException('Report is already released and immutable. Create an amended report instead.');
    }

    const unapproved = report.sample.results.filter((r) => r.validationStatus !== 'APPROVED');
    if (unapproved.length > 0) {
      throw new BadRequestException(
        'Cannot release report: all laboratory test results must have authorised final approval first.'
      );
    }

    const released = await this.prisma.labReport.update({
      where: { id: report.id },
      data: {
        status: 'RELEASED',
        approvedByName: user.fullName,
        approvedByUserId: user.userId,
        issuedAt: new Date(),
        isImmutable: true,
      },
    });

    await this.prisma.sample.update({
      where: { id: report.sampleId },
      data: { workflowStage: 'CLIENT_NOTIFIED' },
    });

    await this.notifications.dispatch({
      tenantId: user.tenantId,
      channel: 'EMAIL',
      recipient: report.sample.clientOrg.email,
      subject: `Laboratory Report Released: ${report.reportNumber} v${report.version}`,
      body: `Report ${report.reportNumber} (Verification Code: ${report.verificationCode}) for Sample ${report.sample.sampleNumber} has been approved and released.`,
      eventType: 'REPORT_RELEASED',
    });

    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'REPORT_RELEASED_IMMUTABLE',
      resource: 'LabReport',
      resourceId: released.id,
      details: { reportNumber: released.reportNumber, version: released.version },
    });

    return released;
  }

  async renderPdfBuffer(user: AuthenticatedUser, reportId: string): Promise<{ buffer: Buffer; filename: string }> {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const report = await this.prisma.labReport.findFirst({
      where: {
        id: reportId,
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' && user.clientOrgId
          ? { sample: { clientOrgId: user.clientOrgId }, status: { in: ['RELEASED', 'AMENDED'] } }
          : {}),
      },
      include: {
        tenant: true,
        sample: {
          include: {
            clientOrg: true,
            allocations: { include: { catalogueItem: true } },
            results: {
              include: {
                parameter: { include: { referenceRanges: { where: { isActive: true } } } },
              },
            },
          },
        },
      },
    });

    if (!report) {
      throw new NotFoundException('Report not found or not yet released to client.');
    }

    const verifyUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/verify/${report.verificationCode}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 110, margin: 1 });
    const qrImageBuf = Buffer.from(qrDataUrl.split(',')[1], 'base64');

    const doc = new PDFDocument({ margin: 42, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));

    const done = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });

    // Header & Branding
    doc
      .fillColor(report.tenant.primaryColor || '#0f766e')
      .fontSize(18)
      .text(report.tenant.name, { align: 'left' });
    doc
      .fillColor('#334155')
      .fontSize(9)
      .text(
        `${report.tenant.city}, ${report.tenant.country} | ${report.tenant.contactEmail || ''} | ${report.tenant.contactPhone || ''}`
      );
    if (report.tenant.accreditationRef) {
      doc.text(`Accreditation Reference (Verified Tenant Record): ${report.tenant.accreditationRef}`);
    }
    doc.moveDown(0.5);
    doc
      .fontSize(14)
      .fillColor('#0f172a')
      .text(`${report.title} (v${report.version} — ${report.status})`);

    doc.image(qrImageBuf, doc.page.width - 135, 38, { width: 88 });
    doc
      .fontSize(7)
      .fillColor('#475569')
      .text(`Verify: ${report.verificationCode}`, doc.page.width - 145, 130, { width: 100, align: 'center' });

    doc.moveDown(1);
    doc.fontSize(10).fillColor('#0f172a');
    doc.text(`Report No: ${report.reportNumber} | Sample No: ${report.sample.sampleNumber}`);
    doc.text(`Client: ${report.sample.clientOrg.name} (${report.sample.clientOrg.code})`);
    doc.text(`Sample Type: ${report.sample.sampleType} | Discipline: ${report.sample.discipline}`);
    doc.text(
      `Collected: ${report.sample.collectedAt.toISOString().slice(0, 10)} | Received: ${report.sample.receivedAt.toISOString().slice(0, 10)}`
    );
    doc.text(`Issue Date: ${report.issuedAt ? report.issuedAt.toISOString() : 'PRE-RELEASE DRAFT'}`);
    doc.moveDown(0.8);

    // Table Header
    doc.fontSize(10).fillColor('#0f766e').text('Analytical Results & Reference Standards');
    doc.moveDown(0.3);
    doc.fontSize(8.5).fillColor('#0f172a');

    for (const r of report.sample.results) {
      const range = r.parameter.referenceRanges[0];
      const rangeStr = range
        ? range.minValue !== null || range.maxValue !== null
          ? `${range.minValue ?? '-'} to ${range.maxValue ?? '-'} (${range.sourceStandard} ${range.sourceVersion})`
          : `${range.qualitativeTarget || 'N/A'} (${range.sourceStandard} ${range.sourceVersion})`
        : 'No active reference range';

      const valStr =
        r.numericValue !== null && r.numericValue !== undefined
          ? `${r.numericValue} ${r.unit}${r.uncertaintyValue ? ` (±${r.uncertaintyValue})` : ''}`
          : `${r.qualitativeValue || 'N/A'}`;

      const flag = r.isCritical ? '[CRITICAL]' : r.isOutOfRange ? '[OUT OF RANGE]' : '[WITHIN RANGE]';
      doc.text(
        `• ${r.parameter.name} (${r.methodUsed}): ${valStr} | Ref: ${rangeStr} | ${flag} | Status: ${r.validationStatus}`
      );
      doc.moveDown(0.2);
    }

    doc.moveDown(0.6);
    doc.fontSize(10).fillColor('#0f766e').text('Scientific Interpretation');
    doc
      .fontSize(9)
      .fillColor('#1e293b')
      .text(
        report.interpretationSummary ||
          'Preliminary AI interpretation requires authorised scientist review before release.'
      );

    doc.moveDown(1);
    doc.fontSize(9).fillColor('#0f172a');
    doc.text(`Technical Reviewer: ${report.reviewedByName || 'Pending'}`);
    doc.text(`Authorised Approver: ${report.approvedByName || 'Pending'} | Signature HMAC: ${report.signatureHmac}`);
    doc
      .fontSize(7.5)
      .fillColor('#64748b')
      .text(
        'Generated by Louisa AI Laboratory Intelligence Platform. Released reports are immutable; any correction requires a formal Amended Report.'
      );

    doc.end();
    const buffer = await done;
    return { buffer, filename: `${report.reportNumber}-v${report.version}.pdf` };
  }

  async verifyByCode(verificationCode: string) {
    const report = await this.prisma.labReport.findUnique({
      where: { verificationCode },
      include: {
        tenant: { select: { name: true, code: true, accreditationRef: true, country: true } },
        sample: { select: { sampleNumber: true, sampleType: true, discipline: true } },
      },
    });
    if (!report) throw new NotFoundException('Verification code not found.');
    const expectedHmac = this.signVerification(report.reportNumber, report.version, report.sampleId);
    return {
      verified: expectedHmac === report.signatureHmac,
      reportNumber: report.reportNumber,
      version: report.version,
      status: report.status,
      issuedAt: report.issuedAt,
      approvedByName: report.approvedByName,
      laboratory: report.tenant,
      sample: report.sample,
    };
  }
}
