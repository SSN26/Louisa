import { Body, Controller, Get, Inject, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportsService } from './reports.service';

@ApiTags('Laboratory Reports & PDF Certificates')
@Controller('api/v1/reports')
export class ReportsController {
  constructor(
    @Inject(ReportsService) private readonly reportsService: ReportsService,
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @ApiBearerAuth()
  @RequirePermissions('sample:view')
  @Get()
  async listReports(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { reports: [] };
    const reports = await this.prisma.labReport.findMany({
      where: {
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' && user.clientOrgId
          ? { sample: { clientOrgId: user.clientOrgId }, status: { in: ['RELEASED', 'AMENDED'] } }
          : {}),
      },
      include: { sample: { include: { clientOrg: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { reports };
  }

  @ApiBearerAuth()
  @RequirePermissions('report:generate_draft')
  @Post('sample/:sampleId')
  async generate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sampleId') sampleId: string,
    @Body() body: any
  ) {
    return { report: await this.reportsService.generateReport(user, sampleId, body) };
  }

  @ApiBearerAuth()
  @RequirePermissions('report:release')
  @Post(':reportId/release')
  async release(@CurrentUser() user: AuthenticatedUser, @Param('reportId') reportId: string) {
    return { report: await this.reportsService.releaseReport(user, reportId) };
  }

  @ApiBearerAuth()
  @Get(':reportId/pdf')
  async downloadPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reportId') reportId: string,
    @Res() res: Response
  ) {
    const { buffer, filename } = await this.reportsService.renderPdfBuffer(user, reportId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Public()
  @Get('verify/:verificationCode')
  async verify(@Param('verificationCode') verificationCode: string) {
    return this.reportsService.verifyByCode(verificationCode);
  }
}
