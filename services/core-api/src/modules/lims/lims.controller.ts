import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { LimsService } from './lims.service';

@ApiTags('LIMS Core & Specialised Labs')
@ApiBearerAuth()
@Controller('api/v1/lims')
export class LimsController {
  constructor(
    @Inject(LimsService) private readonly limsService: LimsService,
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @RequirePermissions('sample:view')
  @Get('catalogue')
  async catalogue(
    @CurrentUser() user: AuthenticatedUser,
    @Query('discipline') discipline?: string
  ) {
    return { items: await this.limsService.listCatalogue(user, discipline) };
  }

  @RequirePermissions('sample:view')
  @Get('clients')
  async listClients(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { clients: [] };
    const clients = await this.prisma.clientOrganization.findMany({
      where: {
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' && user.clientOrgId ? { id: user.clientOrgId } : {}),
      },
      orderBy: { name: 'asc' },
    });
    return { clients };
  }

  @RequirePermissions('sample:register')
  @Post('clients')
  async createClient(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      code: string;
      name: string;
      sector?: string;
      contactPerson: string;
      email: string;
      phone?: string;
      address?: string;
      country?: string;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const client = await this.prisma.clientOrganization.create({
      data: {
        tenantId: user.tenantId,
        code: body.code.trim().toUpperCase(),
        name: body.name.trim(),
        sector: body.sector || 'Agriculture',
        contactPerson: body.contactPerson,
        email: body.email.trim().toLowerCase(),
        phone: body.phone || null,
        address: body.address || null,
        country: body.country || 'Zimbabwe',
      },
    });
    return { client };
  }

  @RequirePermissions('sample:view')
  @Get('samples')
  async listSamples(
    @CurrentUser() user: AuthenticatedUser,
    @Query('discipline') discipline?: string,
    @Query('stage') stage?: string,
    @Query('overdueOnly') overdueOnly?: string
  ) {
    if (!user.tenantId) return { samples: [] };
    const now = new Date();
    const samples = await this.prisma.sample.findMany({
      where: {
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' && user.clientOrgId ? { clientOrgId: user.clientOrgId } : {}),
        ...(discipline ? { discipline: discipline as any } : {}),
        ...(stage ? { workflowStage: stage as any } : {}),
        ...(overdueOnly === 'true'
          ? {
              dueAt: { lt: now },
              workflowStage: { notIn: ['APPROVED', 'REPORT_GENERATED', 'CLIENT_NOTIFIED', 'REJECTED', 'DISPOSED'] },
            }
          : {}),
      },
      include: {
        clientOrg: { select: { id: true, code: true, name: true } },
        allocations: { include: { catalogueItem: true, department: true } },
        results: { include: { parameter: { include: { referenceRanges: true } } } },
        reports: { select: { id: true, reportNumber: true, status: true, version: true, verificationCode: true } },
        soilProfile: true,
        foodBatch: true,
        waterPoint: true,
      },
      orderBy: { receivedAt: 'desc' },
    });
    return { samples };
  }

  @RequirePermissions('sample:view')
  @Get('samples/:id')
  async getSample(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    if (!user.tenantId) throw new Error('Tenant required');
    const sample = await this.prisma.sample.findFirst({
      where: {
        id,
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' && user.clientOrgId ? { clientOrgId: user.clientOrgId } : {}),
      },
      include: {
        clientOrg: true,
        custodyEvents: { orderBy: { occurredAt: 'asc' } },
        allocations: { include: { catalogueItem: true, department: true, equipment: true } },
        results: {
          include: {
            parameter: { include: { referenceRanges: true } },
            enteredBy: { select: { fullName: true, role: true } },
            reviewedBy: { select: { fullName: true, role: true } },
            approvedBy: { select: { fullName: true, role: true } },
          },
        },
        reports: true,
        aiInterpretationLogs: { orderBy: { createdAt: 'desc' } },
        soilProfile: true,
        foodBatch: true,
        waterPoint: true,
      },
    });
    return { sample };
  }

  @RequirePermissions('sample:register')
  @Post('samples')
  async registerSample(@CurrentUser() user: AuthenticatedUser, @Body() body: any) {
    return { sample: await this.limsService.registerSample(user, body) };
  }

  @RequirePermissions('sample:accept_reject')
  @Patch('samples/:id/acceptance')
  async acceptOrReject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { decision: 'ACCEPTED' | 'REJECTED'; reason?: string; storageLocation?: string }
  ) {
    return { sample: await this.limsService.acceptOrRejectSample(user, id, body) };
  }

  @RequirePermissions('test:allocate')
  @Post('samples/:id/allocate')
  async allocateTests(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { testCatalogueItemIds: string[]; assignedToUserId?: string; equipmentId?: string }
  ) {
    return { allocations: await this.limsService.allocateTests(user, id, body) };
  }

  @RequirePermissions('test:enter_results')
  @Post('results')
  async enterResult(@CurrentUser() user: AuthenticatedUser, @Body() body: any) {
    return { result: await this.limsService.enterResult(user, body) };
  }

  @RequirePermissions('test:technical_review')
  @Post('results/:id/review')
  async reviewResult(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { notes?: string }
  ) {
    return {
      result: await this.limsService.reviewOrApproveResult(user, id, 'TECHNICAL_REVIEW', body.notes),
    };
  }

  @RequirePermissions('test:final_approve')
  @Post('results/:id/approve')
  async approveResult(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { notes?: string }
  ) {
    return {
      result: await this.limsService.reviewOrApproveResult(user, id, 'FINAL_APPROVAL', body.notes),
    };
  }

  @RequirePermissions('test:final_approve')
  @Post('food-safety/:sampleId/clearance')
  async clearFoodBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sampleId') sampleId: string,
    @Body() body: { clearanceStatus: 'CLEARED_FOR_RELEASE' | 'HOLD_NON_CONFORMING' }
  ) {
    return { batch: await this.limsService.clearFoodBatch(user, sampleId, body.clearanceStatus) };
  }

  @RequirePermissions('sample:view')
  @Get('equipment')
  async listEquipment(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { equipment: [], reagents: [] };
    const [equipment, reagents] = await Promise.all([
      this.prisma.equipment.findMany({
        where: { tenantId: user.tenantId },
        include: {
          department: true,
          calibrations: { orderBy: { calibratedAt: 'desc' }, take: 3 },
          maintenances: { orderBy: { performedAt: 'desc' }, take: 3 },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.reagentItem.findMany({
        where: { tenantId: user.tenantId },
        orderBy: { expiryDate: 'asc' },
      }),
    ]);
    return { equipment, reagents };
  }

  @RequirePermissions('equipment:calibrate')
  @Post('equipment/:id/calibrations')
  async recordCalibration(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') equipmentId: string,
    @Body() body: { nextDueAt: string; certificateNo: string; passed: boolean; deviationNotes?: string }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const cal = await this.prisma.calibrationRecord.create({
      data: {
        tenantId: user.tenantId,
        equipmentId,
        nextDueAt: new Date(body.nextDueAt),
        certificateNo: body.certificateNo,
        performedBy: user.fullName,
        passed: body.passed,
        deviationNotes: body.deviationNotes || null,
      },
    });
    await this.prisma.equipment.update({
      where: { id: equipmentId },
      data: {
        lastCalibratedAt: new Date(),
        nextCalibrationAt: new Date(body.nextDueAt),
        status: body.passed ? 'OPERATIONAL' : 'OUT_OF_CALIBRATION',
      },
    });
    return { calibration: cal };
  }

  @RequirePermissions('biotech:manage_experiments')
  @Get('biotech/projects')
  async listBiotechProjects(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { projects: [], materials: [] };
    const [projects, materials] = await Promise.all([
      this.prisma.biotechProject.findMany({
        where: { tenantId: user.tenantId },
        include: { experiments: { orderBy: { createdAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.biologicalMaterial.findMany({
        where: { tenantId: user.tenantId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { projects, materials };
  }

  @RequirePermissions('biotech:manage_experiments')
  @Post('biotech/projects')
  async createBiotechProject(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      projectCode: string;
      title: string;
      biosafetyLevel?: string;
      protocolVersion?: string;
      objectives?: string;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const project = await this.prisma.biotechProject.create({
      data: {
        tenantId: user.tenantId,
        projectCode: body.projectCode,
        title: body.title,
        principalLeadId: user.userId,
        biosafetyLevel: body.biosafetyLevel || 'BSL-1',
        protocolVersion: body.protocolVersion || '1.0',
        objectives: body.objectives || null,
      },
    });
    return { project };
  }
}
