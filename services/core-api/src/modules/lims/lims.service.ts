import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedUser } from '../../common/auth.decorators';

export function classifySoilTexture(sand: number, silt: number, clay: number): string {
  const total = sand + silt + clay;
  if (Math.abs(total - 100) > 2.5) {
    throw new BadRequestException(
      `Sand (${sand}%) + Silt (${silt}%) + Clay (${clay}%) must sum to 100% (±2.5%).`
    );
  }
  if (clay >= 40 && silt < 40 && sand <= 45) return 'Clay';
  if (clay >= 40 && silt >= 40) return 'Silty Clay';
  if (clay >= 35 && sand > 45) return 'Sandy Clay';
  if (clay >= 27 && clay < 40 && sand <= 20) return 'Silty Clay Loam';
  if (clay >= 27 && clay < 40 && sand > 20 && sand <= 45) return 'Clay Loam';
  if (clay >= 20 && clay < 35 && silt < 28 && sand > 45) return 'Sandy Clay Loam';
  if (silt >= 80 && clay < 12) return 'Silt';
  if (silt >= 50 && clay < 27) return 'Silt Loam';
  if (sand >= 85 && silt + 1.5 * clay < 15) return 'Sand';
  if (sand >= 70 && sand < 90 && clay < 15) return 'Loamy Sand';
  if (clay >= 7 && clay < 27 && silt >= 28 && silt < 50 && sand <= 52) return 'Loam';
  return 'Sandy Loam';
}

@Injectable()
export class LimsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService
  ) {}

  private assertTenant(user: AuthenticatedUser): string {
    if (!user.tenantId) {
      throw new ForbiddenException('Tenant laboratory context is required.');
    }
    return user.tenantId;
  }

  async listCatalogue(user: AuthenticatedUser, discipline?: string) {
    const tenantId = this.assertTenant(user);
    return this.prisma.testCatalogueItem.findMany({
      where: {
        tenantId,
        isActive: true,
        ...(discipline ? { discipline: discipline as any } : {}),
      },
      include: {
        department: true,
        parameters: { include: { referenceRanges: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async registerSample(
    user: AuthenticatedUser,
    dto: {
      clientOrgId: string;
      discipline: string;
      sampleType: string;
      matrix?: string;
      sourceLocation?: string;
      gpsCoordinates?: string;
      collectedAt: string;
      conditionOnArrival?: string;
      temperatureOnArrival?: number;
      storageLocation?: string;
      priority?: string;
      dueHours?: number;
      metadata?: Record<string, unknown>;
      testCatalogueItemIds?: string[];
      soilProfile?: {
        farmName: string;
        fieldBlock: string;
        agroEcologicalRegion?: string;
        targetCrop?: string;
        soilDepthCm?: string;
        sandPct?: number;
        siltPct?: number;
        clayPct?: number;
      };
      foodBatch?: {
        productName: string;
        batchNumber: string;
        manufacturer?: string;
        shelfLifeDay?: number;
      };
      waterPoint?: {
        siteName: string;
        waterCategory: string;
        watershed?: string;
        complianceStd?: string;
      };
    }
  ) {
    const tenantId = this.assertTenant(user);
    const clientOrg = await this.prisma.clientOrganization.findFirst({
      where: { id: dto.clientOrgId, tenantId },
    });
    if (!clientOrg) {
      throw new NotFoundException('Client organization not found in this laboratory tenant.');
    }

    const seq = (await this.prisma.sample.count({ where: { tenantId } })) + 1001;
    const year = new Date().getUTCFullYear();
    const sampleNumber = `LSA-${year}-${seq}`;
    const barcodeValue = `BC-${tenantId.slice(0, 6).toUpperCase()}-${sampleNumber}`;
    const qrPayload = JSON.stringify({
      system: 'LOUISA',
      sampleNumber,
      barcodeValue,
      tenantId,
      discipline: dto.discipline,
    });

    const dueAt = new Date(Date.now() + (dto.dueHours || 48) * 3600_000);

    const sample = await this.prisma.sample.create({
      data: {
        tenantId,
        clientOrgId: clientOrg.id,
        sampleNumber,
        barcodeValue,
        qrPayload,
        discipline: dto.discipline as any,
        sampleType: dto.sampleType,
        matrix: dto.matrix || null,
        sourceLocation: dto.sourceLocation || null,
        gpsCoordinates: dto.gpsCoordinates || null,
        collectedAt: new Date(dto.collectedAt),
        receivedById: user.userId,
        conditionOnArrival: dto.conditionOnArrival || 'INTACT',
        temperatureOnArrival: dto.temperatureOnArrival ?? null,
        acceptanceStatus: 'PENDING',
        workflowStage: 'REGISTERED',
        storageLocation: dto.storageLocation || 'Reception Cold Room A',
        priority: dto.priority || 'NORMAL',
        dueAt,
        metadataJson: dto.metadata ? JSON.stringify(dto.metadata) : null,
      },
    });

    await this.prisma.chainOfCustodyEvent.create({
      data: {
        tenantId,
        sampleId: sample.id,
        actorUserId: user.userId,
        actorName: user.fullName,
        eventType: 'SAMPLE_REGISTERED',
        fromStage: 'SAMPLE_RECEIVED',
        toStage: 'REGISTERED',
        location: sample.storageLocation,
        notes: `Registered by ${user.fullName} (${user.role}). Condition: ${sample.conditionOnArrival}.`,
      },
    });

    if (dto.soilProfile) {
      let textureClass: string | null = null;
      if (
        dto.soilProfile.sandPct !== undefined &&
        dto.soilProfile.siltPct !== undefined &&
        dto.soilProfile.clayPct !== undefined
      ) {
        textureClass = classifySoilTexture(
          dto.soilProfile.sandPct,
          dto.soilProfile.siltPct,
          dto.soilProfile.clayPct
        );
      }
      await this.prisma.soilFieldProfile.create({
        data: {
          tenantId,
          sampleId: sample.id,
          farmName: dto.soilProfile.farmName,
          fieldBlock: dto.soilProfile.fieldBlock,
          agroEcologicalRegion: dto.soilProfile.agroEcologicalRegion || null,
          targetCrop: dto.soilProfile.targetCrop || null,
          soilDepthCm: dto.soilProfile.soilDepthCm || '0-20',
          sandPct: dto.soilProfile.sandPct ?? null,
          siltPct: dto.soilProfile.siltPct ?? null,
          clayPct: dto.soilProfile.clayPct ?? null,
          textureClass,
        },
      });
    }

    if (dto.foodBatch) {
      await this.prisma.foodBatchRecord.create({
        data: {
          tenantId,
          sampleId: sample.id,
          productName: dto.foodBatch.productName,
          batchNumber: dto.foodBatch.batchNumber,
          manufacturer: dto.foodBatch.manufacturer || null,
          shelfLifeDay: dto.foodBatch.shelfLifeDay ?? null,
          safetyClearanceStatus: 'PENDING_REVIEW',
        },
      });
    }

    if (dto.waterPoint) {
      await this.prisma.waterSourcePoint.create({
        data: {
          tenantId,
          sampleId: sample.id,
          siteName: dto.waterPoint.siteName,
          waterCategory: dto.waterPoint.waterCategory,
          watershed: dto.waterPoint.watershed || null,
          complianceStd: dto.waterPoint.complianceStd || 'WHO / ZINWA Drinking Water',
        },
      });
    }

    if (dto.testCatalogueItemIds?.length) {
      const items = await this.prisma.testCatalogueItem.findMany({
        where: { id: { in: dto.testCatalogueItemIds }, tenantId },
      });
      for (const item of items) {
        await this.prisma.testAllocation.create({
          data: {
            tenantId,
            sampleId: sample.id,
            testCatalogueItemId: item.id,
            departmentId: item.departmentId,
            dueAt: new Date(Date.now() + item.turnaroundHours * 3600_000),
            status: 'SCHEDULED',
          },
        });
      }
    }

    await this.notifications.dispatch({
      tenantId,
      channel: 'IN_APP',
      recipient: clientOrg.email,
      subject: `Sample ${sample.sampleNumber} Registered`,
      body: `Sample ${sample.sampleNumber} (${sample.sampleType}) has been registered at ${sample.receivedAt.toISOString()}.`,
      eventType: 'SAMPLE_REGISTERED',
    });

    await this.audit.log({
      tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'SAMPLE_REGISTERED',
      resource: 'Sample',
      resourceId: sample.id,
      details: { sampleNumber: sample.sampleNumber, discipline: sample.discipline },
    });

    return sample;
  }

  async acceptOrRejectSample(
    user: AuthenticatedUser,
    sampleId: string,
    dto: { decision: 'ACCEPTED' | 'REJECTED'; reason?: string; storageLocation?: string }
  ) {
    const tenantId = this.assertTenant(user);
    const sample = await this.prisma.sample.findFirst({ where: { id: sampleId, tenantId } });
    if (!sample) throw new NotFoundException('Sample not found.');

    if (dto.decision === 'REJECTED' && !dto.reason) {
      throw new BadRequestException('A rejection reason is mandatory.');
    }

    const nextStage = dto.decision === 'ACCEPTED' ? 'ACCEPTED' : 'REJECTED';
    const updated = await this.prisma.sample.update({
      where: { id: sample.id },
      data: {
        acceptanceStatus: dto.decision,
        rejectionReason: dto.decision === 'REJECTED' ? dto.reason : null,
        workflowStage: nextStage as any,
        ...(dto.storageLocation ? { storageLocation: dto.storageLocation } : {}),
      },
    });

    await this.prisma.chainOfCustodyEvent.create({
      data: {
        tenantId,
        sampleId: sample.id,
        actorUserId: user.userId,
        actorName: user.fullName,
        eventType: `SAMPLE_${dto.decision}`,
        fromStage: sample.workflowStage,
        toStage: nextStage,
        location: updated.storageLocation,
        notes: dto.reason || 'Sample integrity verified and accepted for analysis.',
      },
    });

    return updated;
  }

  async allocateTests(
    user: AuthenticatedUser,
    sampleId: string,
    dto: { testCatalogueItemIds: string[]; assignedToUserId?: string; equipmentId?: string }
  ) {
    const tenantId = this.assertTenant(user);
    const sample = await this.prisma.sample.findFirst({ where: { id: sampleId, tenantId } });
    if (!sample) throw new NotFoundException('Sample not found.');
    if (sample.acceptanceStatus === 'REJECTED') {
      throw new BadRequestException('Cannot allocate tests to a rejected sample.');
    }

    const items = await this.prisma.testCatalogueItem.findMany({
      where: { id: { in: dto.testCatalogueItemIds }, tenantId },
    });
    if (!items.length) throw new BadRequestException('No valid catalogue items supplied.');

    const created = [];
    for (const item of items) {
      const alloc = await this.prisma.testAllocation.create({
        data: {
          tenantId,
          sampleId: sample.id,
          testCatalogueItemId: item.id,
          departmentId: item.departmentId,
          assignedToUserId: dto.assignedToUserId || null,
          equipmentId: dto.equipmentId || null,
          dueAt: new Date(Date.now() + item.turnaroundHours * 3600_000),
          status: 'SCHEDULED',
        },
      });
      created.push(alloc);
    }

    await this.prisma.sample.update({
      where: { id: sample.id },
      data: { workflowStage: 'ALLOCATED' },
    });

    await this.prisma.chainOfCustodyEvent.create({
      data: {
        tenantId,
        sampleId: sample.id,
        actorUserId: user.userId,
        actorName: user.fullName,
        eventType: 'TESTS_ALLOCATED',
        fromStage: sample.workflowStage,
        toStage: 'ALLOCATED',
        notes: `Allocated ${created.length} test(s).`,
      },
    });

    return created;
  }

  async enterResult(
    user: AuthenticatedUser,
    dto: {
      sampleId: string;
      testAllocationId: string;
      testParameterId: string;
      numericValue?: number;
      qualitativeValue?: string;
      methodUsed: string;
      notes?: string;
      isRepeatedTest?: boolean;
    }
  ) {
    const tenantId = this.assertTenant(user);
    const [sample, allocation, parameter] = await Promise.all([
      this.prisma.sample.findFirst({ where: { id: dto.sampleId, tenantId } }),
      this.prisma.testAllocation.findFirst({
        where: { id: dto.testAllocationId, sampleId: dto.sampleId, tenantId },
      }),
      this.prisma.testParameter.findFirst({
        where: { id: dto.testParameterId, tenantId },
        include: { referenceRanges: { where: { isActive: true } } },
      }),
    ]);

    if (!sample || !allocation || !parameter) {
      throw new NotFoundException('Sample, allocation, or test parameter not found.');
    }

    // Deterministic reference-range evaluation (NEVER delegated to LLM)
    const activeRange =
      parameter.referenceRanges.find((r) => r.methodCode === dto.methodUsed) ||
      parameter.referenceRanges[0];

    let isOutOfRange = false;
    let isCritical = false;

    if (typeof dto.numericValue === 'number' && activeRange) {
      if (activeRange.minValue !== null && dto.numericValue < activeRange.minValue) {
        isOutOfRange = true;
      }
      if (activeRange.maxValue !== null && dto.numericValue > activeRange.maxValue) {
        isOutOfRange = true;
      }
      if (activeRange.criticalMin !== null && dto.numericValue < activeRange.criticalMin) {
        isCritical = true;
      }
      if (activeRange.criticalMax !== null && dto.numericValue > activeRange.criticalMax) {
        isCritical = true;
      }
    } else if (dto.qualitativeValue && activeRange?.qualitativeTarget) {
      if (
        dto.qualitativeValue.trim().toLowerCase() !==
        activeRange.qualitativeTarget.trim().toLowerCase()
      ) {
        isOutOfRange = true;
        if (sample.discipline === 'FOOD_SAFETY') {
          isCritical = true;
        }
      }
    }

    const uncertaintyValue =
      typeof dto.numericValue === 'number' && parameter.uncertaintyPct
        ? Number(((Math.abs(dto.numericValue) * parameter.uncertaintyPct) / 100).toFixed(4))
        : null;

    const result = await this.prisma.testResult.create({
      data: {
        tenantId,
        sampleId: sample.id,
        testAllocationId: allocation.id,
        testParameterId: parameter.id,
        numericValue: dto.numericValue ?? null,
        qualitativeValue: dto.qualitativeValue ?? null,
        unit: parameter.unit,
        methodUsed: dto.methodUsed,
        uncertaintyValue,
        isOutOfRange,
        isCritical,
        isRepeatedTest: Boolean(dto.isRepeatedTest),
        validationStatus: 'ENTERED',
        enteredByUserId: user.userId,
        notes: dto.notes || null,
      },
    });

    await this.prisma.testAllocation.update({
      where: { id: allocation.id },
      data: { status: 'RESULT_ENTERED', completedAt: new Date() },
    });

    await this.prisma.sample.update({
      where: { id: sample.id },
      data: { workflowStage: 'RESULT_ENTRY' },
    });

    await this.audit.log({
      tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'RESULT_ENTERED',
      resource: 'TestResult',
      resourceId: result.id,
      details: {
        sampleNumber: sample.sampleNumber,
        parameter: parameter.code,
        isOutOfRange,
        isCritical,
      },
    });

    return result;
  }

  async reviewOrApproveResult(
    user: AuthenticatedUser,
    resultId: string,
    stage: 'TECHNICAL_REVIEW' | 'FINAL_APPROVAL',
    notes?: string
  ) {
    const tenantId = this.assertTenant(user);
    const result = await this.prisma.testResult.findFirst({
      where: { id: resultId, tenantId },
      include: { sample: true },
    });
    if (!result) throw new NotFoundException('Test result not found.');
    if (result.lockedAfterApproval) {
      throw new ForbiddenException('Approved result is locked and cannot be modified.');
    }

    if (stage === 'TECHNICAL_REVIEW') {
      const updated = await this.prisma.testResult.update({
        where: { id: result.id },
        data: {
          validationStatus: 'TECHNICALLY_REVIEWED',
          reviewedByUserId: user.userId,
          reviewedAt: new Date(),
          notes: notes || result.notes,
        },
      });
      await this.prisma.sample.update({
        where: { id: result.sampleId },
        data: { workflowStage: 'TECHNICAL_REVIEW' },
      });
      return updated;
    }

    // FINAL_APPROVAL: require explicit permission & preserve original numeric/qualitative measurement
    const updated = await this.prisma.testResult.update({
      where: { id: result.id },
      data: {
        validationStatus: 'APPROVED',
        approvedByUserId: user.userId,
        approvedAt: new Date(),
        lockedAfterApproval: true,
        notes: notes || result.notes,
      },
    });

    await this.prisma.testAllocation.update({
      where: { id: result.testAllocationId },
      data: { status: 'APPROVED' },
    });

    await this.prisma.sample.update({
      where: { id: result.sampleId },
      data: { workflowStage: 'APPROVED' },
    });

    await this.audit.log({
      tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'RESULT_FINAL_APPROVED',
      resource: 'TestResult',
      resourceId: result.id,
      details: { sampleNumber: result.sample.sampleNumber, hash: crypto.randomUUID() },
    });

    return updated;
  }

  async clearFoodBatch(
    user: AuthenticatedUser,
    sampleId: string,
    clearanceStatus: 'CLEARED_FOR_RELEASE' | 'HOLD_NON_CONFORMING'
  ) {
    const tenantId = this.assertTenant(user);
    const batch = await this.prisma.foodBatchRecord.findFirst({
      where: { sampleId, tenantId },
    });
    if (!batch) throw new NotFoundException('Food safety batch record not found.');

    const results = await this.prisma.testResult.findMany({
      where: { sampleId, tenantId },
    });
    if (!results.length) {
      throw new BadRequestException(
        'Food safety clearance blocked: no validated laboratory results exist for this batch.'
      );
    }
    const unapproved = results.filter((r) => r.validationStatus !== 'APPROVED');
    if (unapproved.length > 0) {
      throw new BadRequestException(
        'Food safety clearance blocked: all required test results must have authorised professional approval first.'
      );
    }

    return this.prisma.foodBatchRecord.update({
      where: { id: batch.id },
      data: {
        safetyClearanceStatus: clearanceStatus,
        clearedByUserId: user.userId,
      },
    });
  }
}
