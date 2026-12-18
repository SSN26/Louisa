import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { authenticator } from 'otplib';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

// Create an isolated SQLite test Prisma client from schema.prisma so production schema stays PostgreSQL
const coreApiDir = path.resolve(__dirname, '..');
const pgSchemaPath = path.join(coreApiDir, 'prisma', 'schema.prisma');
const testSchemaPath = path.join(coreApiDir, 'prisma', 'schema.test.prisma');
const testDbPath = path.join(coreApiDir, 'prisma', 'louisa-test.db');

let app: INestApplication;
let testPrisma: any;
let seedData: any;

beforeAll(async () => {
  const pgSchema = fs.readFileSync(pgSchemaPath, 'utf8');
  const sqliteSchema = pgSchema
    .replace('provider = "postgresql"', 'provider = "sqlite"')
    .replace(
      'generator client {\n  provider = "prisma-client-js"\n}',
      'generator client {\n  provider = "prisma-client-js"\n  output   = "../node_modules/.prisma/test-client"\n}'
    );
  fs.writeFileSync(testSchemaPath, sqliteSchema, 'utf8');

  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  const env = { ...process.env, DATABASE_URL: `file:${testDbPath}` };
  execSync(`npx prisma generate --schema "${testSchemaPath}"`, { cwd: coreApiDir, env, stdio: 'pipe' });
  execSync(`npx prisma db push --schema "${testSchemaPath}" --skip-generate`, {
    cwd: coreApiDir,
    env,
    stdio: 'pipe',
  });

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require(path.join(coreApiDir, 'node_modules', '.prisma', 'test-client'));
  testPrisma = new PrismaClient({ datasources: { db: { url: `file:${testDbPath}` } } });
  await testPrisma.$connect();

  const { seedLouisaDatabase } = await import('../src/seed');
  seedData = await seedLouisaDatabase(testPrisma);

  process.env.SKIP_PRISMA_AUTO_CONNECT = 'true';
  process.env.JWT_SECRET = 'louisa-integration-test-jwt-secret-2026';

  const { AppModule } = await import('../src/app.module');
  const { PrismaService } = await import('../src/prisma/prisma.service');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(PrismaService)
    .useValue(testPrisma)
    .compile();

  app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await testPrisma?.$disconnect();
  if (fs.existsSync(testSchemaPath)) fs.unlinkSync(testSchemaPath);
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
});

async function loginAs(email: string, tenantSlug?: string, mfaCode?: string) {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({
      email,
      password: process.env.SEED_DEFAULT_PASSWORD || 'LouisaLab#2026!',
      tenantSlug,
      mfaCode,
    });
  return res;
}

describe('Louisa Enterprise Core API Integration Suite', () => {
  it('enforces authentication, RBAC, MFA TOTP, and strict multi-tenant isolation', async () => {
    const unauth = await request(app.getHttpServer()).get('/api/v1/lims/samples');
    expect(unauth.status).toBe(401);

    // Super admin provisions a second isolated tenant
    const superLogin = await loginAs('superadmin@louisa.ai');
    expect(superLogin.status).toBe(201);
    const superToken = superLogin.body.accessToken;

    const createTenantB = await request(app.getHttpServer())
      .post('/api/v1/saas/tenants')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: 'Bulawayo Water Lab',
        slug: 'bulawayo-water',
        code: 'BYO-02',
        primaryDiscipline: 'ENVIRONMENTAL_WATER',
        ownerEmail: 'owner@byowater.co.zw',
        ownerName: 'Bulawayo Owner',
        ownerPassword: 'LouisaLab#2026!',
      });
    expect(createTenantB.status).toBe(201);
    const tenantBId = createTenantB.body.tenant.id;

    // Tenant A scientist tries to spoof x-tenant-id to Tenant B -> 403 Forbidden
    const sciLogin = await loginAs('scientist@harareanalytical.co.zw', 'harare-national-labs');
    expect(sciLogin.status).toBe(201);
    const sciToken = sciLogin.body.accessToken;

    const spoofAttempt = await request(app.getHttpServer())
      .get('/api/v1/lims/samples')
      .set('Authorization', `Bearer ${sciToken}`)
      .set('x-tenant-id', tenantBId);
    expect(spoofAttempt.status).toBe(403);

    // Client role cannot access CEO dashboard -> 403 Forbidden
    const clientLogin = await loginAs('client@mazowefarms.co.zw', 'harare-national-labs');
    expect(clientLogin.status).toBe(201);
    const ceoDenied = await request(app.getHttpServer())
      .get('/api/v1/ceo/intelligence')
      .set('Authorization', `Bearer ${clientLogin.body.accessToken}`);
    expect(ceoDenied.status).toBe(403);

    // MFA TOTP setup & verification flow
    const mfaSetup = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${sciToken}`);
    expect(mfaSetup.status).toBe(201);
    const validCode = authenticator.generate(mfaSetup.body.secret);

    const mfaEnable = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/enable')
      .set('Authorization', `Bearer ${sciToken}`)
      .send({ code: validCode });
    expect(mfaEnable.status).toBe(201);
    expect(mfaEnable.body.mfaEnabled).toBe(true);

    const mfaChallenge = await loginAs('scientist@harareanalytical.co.zw', 'harare-national-labs');
    expect(mfaChallenge.body.mfaRequired).toBe(true);
    const mfaVerified = await loginAs(
      'scientist@harareanalytical.co.zw',
      'harare-national-labs',
      authenticator.generate(mfaSetup.body.secret)
    );
    expect(mfaVerified.body.accessToken).toBeTruthy();
  });

  it('executes full LIMS sample workflow, deterministic reference checks, immutable PDF report & QR verify', async () => {
    const seniorLogin = await loginAs('senior@harareanalytical.co.zw', 'harare-national-labs');
    const seniorToken = seniorLogin.body.accessToken;

    const catRes = await request(app.getHttpServer())
      .get('/api/v1/lims/catalogue?discipline=SOIL_AGRI')
      .set('Authorization', `Bearer ${seniorToken}`);
    expect(catRes.status).toBe(200);
    const soilCat = catRes.body.items[0];
    const phParam = soilCat.parameters.find((p: any) => p.code === 'SOIL_PH_CACL2');

    // Register soil sample with USDA texture calculation
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/lims/samples')
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({
        clientOrgId: seedData.clientOrg.id,
        discipline: 'SOIL_AGRI',
        sampleType: 'Composite Topsoil',
        collectedAt: new Date().toISOString(),
        testCatalogueItemIds: [soilCat.id],
        soilProfile: {
          farmName: 'Mazowe Estate',
          fieldBlock: 'Block C4',
          targetCrop: 'Maize',
          sandPct: 45,
          siltPct: 35,
          clayPct: 20,
        },
      });
    expect(regRes.status).toBe(201);
    const sampleId = regRes.body.sample.id;

    // Accept sample
    const accRes = await request(app.getHttpServer())
      .patch(`/api/v1/lims/samples/${sampleId}/acceptance`)
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({ decision: 'ACCEPTED' });
    expect(accRes.status).toBe(200);
    expect(accRes.body.sample.acceptanceStatus).toBe('ACCEPTED');

    // Retrieve allocation & enter out-of-range soil pH (4.9 < 5.5)
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/lims/samples/${sampleId}`)
      .set('Authorization', `Bearer ${seniorToken}`);
    expect(detail.body.sample.soilProfile.textureClass).toBe('Loam');
    const allocationId = detail.body.sample.allocations[0].id;

    const resultRes = await request(app.getHttpServer())
      .post('/api/v1/lims/results')
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({
        sampleId,
        testAllocationId: allocationId,
        testParameterId: phParam.id,
        numericValue: 4.9,
        methodUsed: 'ISO-10390-CACL2',
      });
    expect(resultRes.status).toBe(201);
    expect(resultRes.body.result.isOutOfRange).toBe(true);
    expect(resultRes.body.result.isCritical).toBe(false);
    const resultId = resultRes.body.result.id;

    // Cannot release report before technical review + final approval
    const draftRep = await request(app.getHttpServer())
      .post(`/api/v1/reports/sample/${sampleId}`)
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({ interpretationSummary: 'Acidic topsoil; preliminary agronomist lime review advised.' });
    expect(draftRep.status).toBe(201);
    const reportId = draftRep.body.report.id;

    const blockedRelease = await request(app.getHttpServer())
      .post(`/api/v1/reports/${reportId}/release`)
      .set('Authorization', `Bearer ${seniorToken}`);
    expect(blockedRelease.status).toBe(400);

    // Technical review -> Final approval -> Result locked
    await request(app.getHttpServer())
      .post(`/api/v1/lims/results/${resultId}/review`)
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({});
    const approvedRes = await request(app.getHttpServer())
      .post(`/api/v1/lims/results/${resultId}/approve`)
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({});
    expect(approvedRes.body.result.lockedAfterApproval).toBe(true);

    // Re-approving locked result is forbidden
    const lockCheck = await request(app.getHttpServer())
      .post(`/api/v1/lims/results/${resultId}/approve`)
      .set('Authorization', `Bearer ${seniorToken}`)
      .send({});
    expect(lockCheck.status).toBe(403);

    // Release immutable report & render binary PDF + QR verification
    const releaseRes = await request(app.getHttpServer())
      .post(`/api/v1/reports/${reportId}/release`)
      .set('Authorization', `Bearer ${seniorToken}`);
    expect(releaseRes.status).toBe(201);
    expect(releaseRes.body.report.isImmutable).toBe(true);

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/reports/${reportId}/pdf`)
      .set('Authorization', `Bearer ${seniorToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 5).toString('ascii')).toBe('%PDF-');

    const verifyRes = await request(app.getHttpServer()).get(
      `/api/v1/reports/verify/${releaseRes.body.report.verificationCode}`
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);
  });

  it('computes Westgard QC Z-scores, real finance totals, and live CEO executive metrics', async () => {
    const qmLogin = await loginAs('quality@harareanalytical.co.zw', 'harare-national-labs');
    const qcRes = await request(app.getHttpServer())
      .post('/api/v1/qms/qc-runs')
      .set('Authorization', `Bearer ${qmLogin.body.accessToken}`)
      .send({
        testCode: 'SOIL_PH_CACL2',
        controlLot: 'CRM-700',
        measuredValue: 7.15,
        targetMean: 7.0,
        targetSd: 0.05,
      });
    expect(qcRes.status).toBe(201);
    expect(qcRes.body.qcRun.zScore).toBe(3);
    expect(qcRes.body.qcRun.passed).toBe(false);

    // Finance invoice + Paynow sandbox payment
    const finLogin = await loginAs('finance@harareanalytical.co.zw', 'harare-national-labs');
    const invRes = await request(app.getHttpServer())
      .post('/api/v1/finance/invoices')
      .set('Authorization', `Bearer ${finLogin.body.accessToken}`)
      .send({
        clientOrgId: seedData.clientOrg.id,
        departmentTag: 'SOIL',
        dueDate: new Date(Date.now() + 7 * 86400_000).toISOString(),
        items: [{ description: 'Soil Fertility Panel', quantity: 2, unitPrice: 45 }],
      });
    expect(invRes.status).toBe(201);
    expect(invRes.body.invoice.totalAmount).toBe(90);

    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/finance/invoices/${invRes.body.invoice.id}/payments`)
      .set('Authorization', `Bearer ${finLogin.body.accessToken}`)
      .send({ provider: 'PAYNOW_ZW_SANDBOX', amount: 90 });
    expect(payRes.status).toBe(201);
    expect(payRes.body.invoiceStatus).toBe('PAID');

    // CEO dashboard reflects exact DB revenue & QC failure
    const ceoLogin = await loginAs('ceo@harareanalytical.co.zw', 'harare-national-labs');
    const ceoRes = await request(app.getHttpServer())
      .get('/api/v1/ceo/intelligence')
      .set('Authorization', `Bearer ${ceoLogin.body.accessToken}`);
    expect(ceoRes.status).toBe(200);
    expect(ceoRes.body.dataSource).toBe('LIVE_POSTGRES_AGGREGATION');
    expect(ceoRes.body.financialPerformance.totalRevenueUsd).toBe(90);
    expect(ceoRes.body.qualityPerformance.qcFailures).toBe(1);
  });
});
