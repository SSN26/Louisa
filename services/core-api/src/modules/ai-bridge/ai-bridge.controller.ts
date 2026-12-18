import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { roleHasPermission, HIGH_RISK_VOICE_ACTIONS } from '@louisa/shared';
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CeoController } from '../ceo/ceo.controller';

@ApiTags('NVIDIA AI Scientific Intelligence & Voice Bridge')
@ApiBearerAuth()
@Controller('api/v1/ai')
export class AiBridgeController {
  private readonly aiEngineUrl = (process.env.AI_ENGINE_URL || 'http://localhost:8000').replace(
    /\/+$/,
    ''
  );

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CeoController) private readonly ceoController: CeoController
  ) {}

  private async postAiEngine(path: string, payload: unknown) {
    const res = await fetch(`${this.aiEngineUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Louisa-Service-Token': process.env.SERVICE_SHARED_SECRET || 'louisa-internal-dev',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new BadRequestException(`AI Engine error (${res.status}): ${text.slice(0, 240)}`);
    }
    return res.json();
  }

  @RequirePermissions('ai:use_assistant')
  @Post('interpret/sample/:sampleId')
  async interpretSample(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sampleId') sampleId: string,
    @Body() body: { languageCode?: string }
  ) {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const sample = await this.prisma.sample.findFirst({
      where: {
        id: sampleId,
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' && user.clientOrgId ? { clientOrgId: user.clientOrgId } : {}),
      },
      include: {
        soilProfile: true,
        foodBatch: true,
        waterPoint: true,
        results: {
          include: { parameter: { include: { referenceRanges: { where: { isActive: true } } } } },
        },
      },
    });
    if (!sample) throw new BadRequestException('Sample not found.');

    const historicalSamples = await this.prisma.sample.findMany({
      where: {
        tenantId: user.tenantId,
        clientOrgId: sample.clientOrgId,
        discipline: sample.discipline,
        id: { not: sample.id },
      },
      include: { results: { include: { parameter: true } } },
      orderBy: { receivedAt: 'desc' },
      take: 3,
    });

    const aiResponse = await this.postAiEngine('/api/ai/interpret-sample', {
      tenant_id: user.tenantId,
      user_role: user.role,
      language_code: body.languageCode || user.preferredLanguage || 'en',
      sample: {
        id: sample.id,
        sample_number: sample.sampleNumber,
        discipline: sample.discipline,
        sample_type: sample.sampleType,
        matrix: sample.matrix,
        workflow_stage: sample.workflowStage,
        soil_profile: sample.soilProfile,
        food_batch: sample.foodBatch,
        water_point: sample.waterPoint,
      },
      results: sample.results.map((r) => {
        const ref =
          r.parameter.referenceRanges.find((rr) => rr.methodCode === r.methodUsed) ||
          r.parameter.referenceRanges[0];
        return {
          parameter_code: r.parameter.code,
          parameter_name: r.parameter.name,
          numeric_value: r.numericValue,
          qualitative_value: r.qualitativeValue,
          unit: r.unit,
          method_used: r.methodUsed,
          uncertainty_value: r.uncertaintyValue,
          validation_status: r.validationStatus,
          reference_range: ref
            ? {
                method_code: ref.methodCode,
                min_value: ref.minValue,
                max_value: ref.maxValue,
                critical_min: ref.criticalMin,
                critical_max: ref.criticalMax,
                qualitative_target: ref.qualitativeTarget,
                source_standard: ref.sourceStandard,
                source_version: ref.sourceVersion,
              }
            : null,
        };
      }),
      historical_results: historicalSamples.map((hs) => ({
        sample_number: hs.sampleNumber,
        received_at: hs.receivedAt.toISOString(),
        results: hs.results.map((hr) => ({
          parameter_code: hr.parameter.code,
          numeric_value: hr.numericValue,
          unit: hr.unit,
          method_used: hr.methodUsed,
        })),
      })),
    });

    const log = await this.prisma.aiInterpretationLog.create({
      data: {
        tenantId: user.tenantId,
        sampleId: sample.id,
        requestedByUserId: user.userId,
        nvidiaModel: aiResponse.nvidia_model || 'deterministic+nvidia-nim',
        promptHash: crypto.createHash('sha256').update(JSON.stringify(aiResponse)).digest('hex'),
        deterministicSummaryJson: JSON.stringify(aiResponse.parameter_findings || []),
        aiNarrative: aiResponse.narrative || '',
        citationsJson: JSON.stringify(aiResponse.citations || []),
        confidenceScore: Number(aiResponse.overall_confidence || 0.9),
        requiresHumanApproval: Boolean(aiResponse.requires_professional_approval ?? true),
      },
    });

    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'AI_INTERPRETATION_GENERATED',
      resource: 'AiInterpretationLog',
      resourceId: log.id,
      details: { sampleNumber: sample.sampleNumber, model: log.nvidiaModel },
    });

    return { interpretation: aiResponse, logId: log.id };
  }

  @RequirePermissions('ai:approve_interpretation')
  @Post('interpretations/:logId/approve')
  async approveInterpretation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('logId') logId: string
  ) {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const updated = await this.prisma.aiInterpretationLog.updateMany({
      where: { id: logId, tenantId: user.tenantId },
      data: { approvedByUserId: user.userId, approvedAt: new Date() },
    });
    if (!updated.count) throw new BadRequestException('Interpretation log not found.');
    return { approved: true, approvedBy: user.fullName };
  }

  @RequirePermissions('ai:use_assistant')
  @Post('assistant/query')
  async queryAssistant(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      query: string;
      sessionId?: string;
      languageCode?: string;
      confirmedHighRiskToken?: string;
    }
  ) {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const sessionId = body.sessionId || `sess-${user.userId}`;
    const lang = body.languageCode || user.preferredLanguage || 'en';

    // Fetch tenant-scoped RAG documents filtered by role visibility
    const chunks = await this.prisma.scientificKnowledgeChunk.findMany({
      where: {
        OR: [{ tenantId: user.tenantId }, { tenantId: null }],
        isVerified: true,
      },
      take: 40,
    });

    const permittedChunks = chunks.filter((c) => {
      try {
        const roles: string[] = JSON.parse(c.allowedRolesJson || '["ALL"]');
        return roles.includes('ALL') || roles.includes(user.role);
      } catch {
        return false;
      }
    });

    // Fetch real permission-scoped operational & executive facts
    const [pendingSamples, overdueAllocations, recentSamples] = await Promise.all([
      this.prisma.sample.findMany({
        where: {
          tenantId: user.tenantId,
          ...(user.role === 'CLIENT' && user.clientOrgId ? { clientOrgId: user.clientOrgId } : {}),
          workflowStage: { notIn: ['APPROVED', 'REPORT_GENERATED', 'CLIENT_NOTIFIED', 'REJECTED', 'DISPOSED'] },
        },
        select: { sampleNumber: true, discipline: true, sampleType: true, workflowStage: true, dueAt: true },
        take: 15,
      }),
      this.prisma.testAllocation.findMany({
        where: {
          tenantId: user.tenantId,
          completedAt: null,
          dueAt: { lt: new Date() },
        },
        include: { sample: { select: { sampleNumber: true } }, catalogueItem: { select: { name: true } } },
        take: 15,
      }),
      this.prisma.sample.findMany({
        where: {
          tenantId: user.tenantId,
          ...(user.role === 'CLIENT' && user.clientOrgId ? { clientOrgId: user.clientOrgId } : {}),
        },
        select: { sampleNumber: true, discipline: true, sampleType: true, workflowStage: true },
        orderBy: { receivedAt: 'desc' },
        take: 10,
      }),
    ]);

    let executiveSnapshot: unknown = null;
    if (roleHasPermission(user.role, 'ceo:view_dashboard')) {
      executiveSnapshot = await this.ceoController.getExecutiveIntelligence(user);
    }

    const aiReply = await this.postAiEngine('/api/ai/assistant', {
      tenant_id: user.tenantId,
      user_id: user.userId,
      user_role: user.role,
      language_code: lang,
      query: body.query,
      confirmed_high_risk: Boolean(body.confirmedHighRiskToken),
      high_risk_actions: HIGH_RISK_VOICE_ACTIONS,
      context_facts: {
        pending_samples: pendingSamples,
        overdue_allocations: overdueAllocations.map((o) => ({
          sample_number: o.sample.sampleNumber,
          test_name: o.catalogueItem.name,
          due_at: o.dueAt?.toISOString(),
        })),
        recent_samples: recentSamples,
        executive_snapshot: executiveSnapshot,
      },
      knowledge_chunks: permittedChunks.map((c) => ({
        id: c.id,
        doc_code: c.docCode,
        doc_title: c.docTitle,
        doc_version: c.docVersion,
        section_title: c.sectionTitle,
        discipline: c.discipline,
        content: c.content,
      })),
    });

    await this.prisma.conversationMessage.createMany({
      data: [
        {
          tenantId: user.tenantId,
          userId: user.userId,
          sessionId,
          role: 'USER',
          languageCode: lang,
          content: body.query,
          modality: 'TEXT',
        },
        {
          tenantId: user.tenantId,
          userId: user.userId,
          sessionId,
          role: 'ASSISTANT',
          languageCode: lang,
          content: aiReply.answer || '',
          modality: 'TEXT',
          citationsJson: JSON.stringify(aiReply.citations || []),
        },
      ],
    });

    return { sessionId, ...aiReply };
  }

  @RequirePermissions('ai:use_assistant')
  @Get('assistant/history')
  async history(@CurrentUser() user: AuthenticatedUser, @Query('sessionId') sessionId?: string) {
    if (!user.tenantId) return { messages: [] };
    const messages = await this.prisma.conversationMessage.findMany({
      where: {
        tenantId: user.tenantId,
        userId: user.userId,
        ...(sessionId ? { sessionId } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
    return { messages };
  }

  @RequirePermissions('qms:manage_documents')
  @Post('knowledge-chunks')
  async addKnowledgeChunk(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      docCode: string;
      docTitle: string;
      docVersion: string;
      sectionTitle: string;
      discipline: string;
      content: string;
      allowedRoles?: string[];
    }
  ) {
    if (!user.tenantId) throw new ForbiddenException('Tenant required.');
    const chunk = await this.prisma.scientificKnowledgeChunk.create({
      data: {
        tenantId: user.tenantId,
        docCode: body.docCode,
        docTitle: body.docTitle,
        docVersion: body.docVersion,
        sectionTitle: body.sectionTitle,
        discipline: body.discipline as any,
        content: body.content,
        allowedRolesJson: JSON.stringify(body.allowedRoles || ['ALL']),
        isVerified: true,
      },
    });
    return { chunk };
  }
}
