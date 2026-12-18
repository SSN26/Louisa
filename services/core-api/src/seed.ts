import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

export async function seedLouisaDatabase(prisma: PrismaClient) {
  const passwordHash = await bcrypt.hash(process.env.SEED_DEFAULT_PASSWORD || 'LouisaLab#2026!', 10);

  // 1. Platform Super Admin (tenantId = null)
  const existingSuper = await prisma.user.findFirst({
    where: { email: 'superadmin@louisa.ai', tenantId: null },
  });
  if (!existingSuper) {
    await prisma.user.create({
      data: {
        email: 'superadmin@louisa.ai',
        fullName: 'Louisa Platform Super Administrator',
        role: 'SUPER_ADMIN',
        passwordHash,
      },
    });
  }

  // 2. Primary Zimbabwe Commercial Laboratory Tenant (Harare Analytical & Agri-Food Labs)
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'harare-national-labs' },
    update: {},
    create: {
      code: 'HRE-LAB-01',
      slug: 'harare-national-labs',
      name: 'Harare Analytical & Scientific Laboratories (Pvt) Ltd',
      primaryDiscipline: 'GENERAL_MULTI',
      country: 'Zimbabwe',
      city: 'Harare',
      address: '148 Borrowdale Road, Harare, Zimbabwe',
      contactEmail: 'lab@harareanalytical.co.zw',
      contactPhone: '+263 242 000 100',
      accreditationRef: 'SADCAS TEST-0042 (Tenant Reference)',
      portalUrl: '/lab/harare-national-labs',
      subscriptionPlan: 'Enterprise AI Lab',
      subscriptionStatus: 'ACTIVE',
      subscriptions: {
        create: {
          planName: 'Enterprise AI Lab',
          monthlyFeeUsd: 890,
          status: 'ACTIVE',
        },
      },
    },
  });

  // 3. Departments
  const deptSpecs = [
    { code: 'SOIL', name: 'Soil & Agricultural Chemistry', discipline: 'SOIL_AGRI', targetTatHr: 48 },
    { code: 'FOOD', name: 'Food Safety & Microbiology', discipline: 'FOOD_SAFETY', targetTatHr: 36 },
    { code: 'WATER', name: 'Environmental & Water Quality', discipline: 'ENVIRONMENTAL_WATER', targetTatHr: 24 },
    { code: 'BIOTECH', name: 'Biotechnology & Molecular Research', discipline: 'BIOTECH_RESEARCH', targetTatHr: 72 },
  ] as const;

  const depts: Record<string, any> = {};
  for (const d of deptSpecs) {
    depts[d.code] = await prisma.department.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: d.code } },
      update: {},
      create: { tenantId: tenant.id, ...d },
    });
  }

  // 4. Client Organization
  const clientOrg = await prisma.clientOrganization.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'ZIM-AGRI-01' } },
    update: {},
    create: {
      tenantId: tenant.id,
      code: 'ZIM-AGRI-01',
      name: 'Mazowe Valley Commercial Farms',
      sector: 'Agriculture & Food Processing',
      contactPerson: 'Tendai Moyo',
      email: 'quality@mazowefarms.co.zw',
      phone: '+263 772 000 200',
      country: 'Zimbabwe',
    },
  });

  // 5. Role Accounts for Tenant
  const staffAccounts = [
    { email: 'ceo@harareanalytical.co.zw', fullName: 'Dr. Chiedza Mutasa', role: 'CEO_DIRECTOR', dept: null },
    { email: 'manager@harareanalytical.co.zw', fullName: 'Farai Ndlovu', role: 'LAB_MANAGER', dept: null },
    { email: 'quality@harareanalytical.co.zw', fullName: 'Rumbidzai Chikwanda', role: 'QUALITY_MANAGER', dept: null },
    { email: 'senior@harareanalytical.co.zw', fullName: 'Dr. Tawanda Sibanda', role: 'SENIOR_SCIENTIST', dept: depts.SOIL.id },
    { email: 'scientist@harareanalytical.co.zw', fullName: 'Nyasha Dube', role: 'LAB_SCIENTIST', dept: depts.FOOD.id },
    { email: 'reception@harareanalytical.co.zw', fullName: 'Kudzai Ncube', role: 'SAMPLE_RECEPTION', dept: null },
    { email: 'finance@harareanalytical.co.zw', fullName: 'Tatenda Gumbo', role: 'FINANCE_OFFICER', dept: null },
    { email: 'researcher@harareanalytical.co.zw', fullName: 'Dr. Kudakwashe Marufu', role: 'RESEARCHER', dept: depts.BIOTECH.id },
    { email: 'client@mazowefarms.co.zw', fullName: 'Tendai Moyo', role: 'CLIENT', dept: null, clientOrgId: clientOrg.id },
  ];

  for (const acc of staffAccounts) {
    await prisma.user.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email: acc.email } },
      update: {},
      create: {
        tenantId: tenant.id,
        departmentId: acc.dept,
        clientOrgId: acc.clientOrgId || null,
        email: acc.email,
        fullName: acc.fullName,
        role: acc.role as any,
        passwordHash,
      },
    });
  }

  // 6. Validated Test Catalogue & Versioned Reference Ranges
  const soilCat = await prisma.testCatalogueItem.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'SOIL-COMP-01' } },
    update: {},
    create: {
      tenantId: tenant.id,
      departmentId: depts.SOIL.id,
      code: 'SOIL-COMP-01',
      name: 'Comprehensive Soil Fertility Panel (CaCl2 pH + NPK + OC + EC)',
      category: 'Soil Chemistry',
      discipline: 'SOIL_AGRI',
      methodology: '0.01M CaCl2 pH / Mehlich-3 / Walkley-Black',
      methodStandard: 'ISO 10390 / ZIM-AGRI-M3',
      unitPriceUsd: 45,
      turnaroundHours: 48,
      accredited: true,
    },
  });

  const soilParams = [
    {
      code: 'SOIL_PH_CACL2',
      name: 'Soil pH (0.01M CaCl2)',
      unit: 'pH units',
      methodCode: 'ISO-10390-CACL2',
      min: 5.5,
      max: 7.0,
      critMin: 4.5,
      critMax: 8.5,
      std: 'Zimbabwe Soil Fertility Guide (DR&SS) / ISO 10390',
      ver: '2024.1',
    },
    {
      code: 'SOIL_N_TOTAL',
      name: 'Available Nitrogen (NO3-N + NH4-N)',
      unit: 'mg/kg',
      methodCode: 'KJELDAHL-KCL',
      min: 20.0,
      max: 80.0,
      critMin: 8.0,
      critMax: 200.0,
      std: 'FAO / SADC Soil Fertility Reference',
      ver: '2024.1',
    },
    {
      code: 'SOIL_P_MEHLICH3',
      name: 'Extractable Phosphorus (P)',
      unit: 'mg/kg',
      methodCode: 'MEHLICH-3',
      min: 15.0,
      max: 50.0,
      critMin: 5.0,
      critMax: 150.0,
      std: 'ZIM-AGRI Mehlich-3 Standard',
      ver: '2024.1',
    },
    {
      code: 'SOIL_K_EXCH',
      name: 'Exchangeable Potassium (K)',
      unit: 'mg/kg',
      methodCode: 'MEHLICH-3',
      min: 120.0,
      max: 320.0,
      critMin: 60.0,
      critMax: 800.0,
      std: 'ZIM-AGRI Mehlich-3 Standard',
      ver: '2024.1',
    },
    {
      code: 'SOIL_EC',
      name: 'Electrical Conductivity (1:5)',
      unit: 'dS/m',
      methodCode: 'ISO-11265',
      min: 0.05,
      max: 0.8,
      critMin: null,
      critMax: 2.0,
      std: 'FAO Saline Soil Classification',
      ver: '2024.1',
    },
  ];

  for (const sp of soilParams) {
    const param = await prisma.testParameter.upsert({
      where: {
        tenantId_testCatalogueItemId_code: {
          tenantId: tenant.id,
          testCatalogueItemId: soilCat.id,
          code: sp.code,
        },
      },
      update: {},
      create: {
        tenantId: tenant.id,
        testCatalogueItemId: soilCat.id,
        code: sp.code,
        name: sp.name,
        unit: sp.unit,
        methodCode: sp.methodCode,
      },
    });
    const existingRange = await prisma.referenceRange.findFirst({
      where: { tenantId: tenant.id, testParameterId: param.id },
    });
    if (!existingRange) {
      await prisma.referenceRange.create({
        data: {
          tenantId: tenant.id,
          testParameterId: param.id,
          discipline: 'SOIL_AGRI',
          matrix: 'Agricultural Soil',
          methodCode: sp.methodCode,
          minValue: sp.min,
          maxValue: sp.max,
          criticalMin: sp.critMin,
          criticalMax: sp.critMax,
          sourceStandard: sp.std,
          sourceVersion: sp.ver,
        },
      });
    }
  }

  // Water Safety Catalogue
  const waterCat = await prisma.testCatalogueItem.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'WATER-POT-01' } },
    update: {},
    create: {
      tenantId: tenant.id,
      departmentId: depts.WATER.id,
      code: 'WATER-POT-01',
      name: 'Potable Water Physical-Microbiological Compliance Panel',
      category: 'Water Quality',
      discipline: 'ENVIRONMENTAL_WATER',
      methodology: 'Membrane Filtration / Nephelometry / Potentiometry',
      methodStandard: 'WHO Drinking Water 4th Ed / ZINWA SAZ 560',
      unitPriceUsd: 55,
      turnaroundHours: 24,
      accredited: true,
    },
  });

  const waterPhParam = await prisma.testParameter.upsert({
    where: {
      tenantId_testCatalogueItemId_code: {
        tenantId: tenant.id,
        testCatalogueItemId: waterCat.id,
        code: 'WATER_PH',
      },
    },
    update: {},
    create: {
      tenantId: tenant.id,
      testCatalogueItemId: waterCat.id,
      code: 'WATER_PH',
      name: 'Drinking Water pH',
      unit: 'pH units',
      methodCode: 'ISO-10523',
    },
  });
  if (!(await prisma.referenceRange.findFirst({ where: { testParameterId: waterPhParam.id } }))) {
    await prisma.referenceRange.create({
      data: {
        tenantId: tenant.id,
        testParameterId: waterPhParam.id,
        discipline: 'ENVIRONMENTAL_WATER',
        matrix: 'Drinking Water',
        methodCode: 'ISO-10523',
        minValue: 6.5,
        maxValue: 8.5,
        criticalMin: 5.5,
        criticalMax: 9.5,
        sourceStandard: 'WHO Guidelines for Drinking-water Quality / SAZ 560',
        sourceVersion: '4th Ed + Addendum',
      },
    });
  }

  // Food Safety Catalogue
  const foodCat = await prisma.testCatalogueItem.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'FOOD-PATH-01' } },
    update: {},
    create: {
      tenantId: tenant.id,
      departmentId: depts.FOOD.id,
      code: 'FOOD-PATH-01',
      name: 'Food Pathogen Screen (Salmonella spp. & E. coli)',
      category: 'Food Microbiology',
      discipline: 'FOOD_SAFETY',
      methodology: 'ISO 6579-1 / ISO 16649-2',
      methodStandard: 'ISO 6579-1:2017',
      unitPriceUsd: 65,
      turnaroundHours: 36,
      accredited: true,
    },
  });

  const salmParam = await prisma.testParameter.upsert({
    where: {
      tenantId_testCatalogueItemId_code: {
        tenantId: tenant.id,
        testCatalogueItemId: foodCat.id,
        code: 'FOOD_SALMONELLA',
      },
    },
    update: {},
    create: {
      tenantId: tenant.id,
      testCatalogueItemId: foodCat.id,
      code: 'FOOD_SALMONELLA',
      name: 'Salmonella spp. (per 25g)',
      unit: 'Qualitative',
      methodCode: 'ISO-6579-1',
      dataType: 'QUALITATIVE',
    },
  });
  if (!(await prisma.referenceRange.findFirst({ where: { testParameterId: salmParam.id } }))) {
    await prisma.referenceRange.create({
      data: {
        tenantId: tenant.id,
        testParameterId: salmParam.id,
        discipline: 'FOOD_SAFETY',
        matrix: 'Ready-to-Eat Food',
        methodCode: 'ISO-6579-1',
        qualitativeTarget: 'Not Detected in 25g',
        sourceStandard: 'Codex Alimentarius / SAZ Food Safety Microbiological Criteria',
        sourceVersion: '2023.2',
      },
    });
  }

  // 7. Verified Scientific Knowledge Base Chunks for RAG
  const existingChunks = await prisma.scientificKnowledgeChunk.count({ where: { tenantId: tenant.id } });
  if (existingChunks === 0) {
    await prisma.scientificKnowledgeChunk.createMany({
      data: [
        {
          tenantId: tenant.id,
          docCode: 'SOP-SOIL-001',
          docTitle: 'Soil pH Determination in 0.01M Calcium Chloride (CaCl2)',
          docVersion: 'v3.2',
          sectionTitle: 'Section 4.1 — Method Scope & Interference Warning',
          discipline: 'SOIL_AGRI',
          content:
            'Soil pH measured in 0.01M CaCl2 (ISO 10390) typically reads 0.5 to 0.8 units lower than 1:5 water pH due to salt displacement of exchangeable H+ and Al3+. Never directly compare CaCl2 pH values against water-pH reference tables without explicitly noting the methodology difference.',
          allowedRolesJson: JSON.stringify(['ALL']),
          isVerified: true,
        },
        {
          tenantId: tenant.id,
          docCode: 'SOP-FOOD-004',
          docTitle: 'Microbiological Food Safety Clearance & Hold Protocol',
          docVersion: 'v2.4',
          sectionTitle: 'Section 7.0 — Mandatory Human Sign-Off',
          discipline: 'FOOD_SAFETY',
          content:
            'Detection of Salmonella spp. in 25g constitutes a critical food safety non-conformance requiring immediate batch hold and NCR initiation. Software or AI assistants must never release or clear a food batch without validated laboratory results and authorised Senior Scientist or Quality Manager approval.',
          allowedRolesJson: JSON.stringify(['LAB_OWNER', 'LAB_MANAGER', 'QUALITY_MANAGER', 'SENIOR_SCIENTIST', 'LAB_SCIENTIST']),
          isVerified: true,
        },
        {
          tenantId: tenant.id,
          docCode: 'SOP-WATER-002',
          docTitle: 'Potable Water Compliance Evaluation (WHO / ZINWA / SAZ 560)',
          docVersion: 'v4.0',
          sectionTitle: 'Section 3.2 — Physical & Microbiological Thresholds',
          discipline: 'ENVIRONMENTAL_WATER',
          content:
            'Drinking water pH must remain within 6.5 to 8.5 pH units to ensure effective chlorination and prevent pipe corrosion. E. coli and thermotolerant coliforms must be 0 CFU/100 mL.',
          allowedRolesJson: JSON.stringify(['ALL']),
          isVerified: true,
        },
      ],
    });
  }

  // 8. Human-Reviewed Shona & Ndebele Lab Terminology Adapter Terms
  const existingTerms = await prisma.languageAdapterTerm.count();
  if (existingTerms === 0) {
    await prisma.languageAdapterTerm.createMany({
      data: [
        {
          languageCode: 'sn',
          englishTerm: 'Soil pH',
          translatedTerm: 'Huwandu hweAsidhi kana Arikaraini muIvhu (Soil pH)',
          domainContext: 'SOIL_AGRI',
          reviewStatus: 'HUMAN_REVIEWED',
          reviewedBy: 'Dr. Tawanda Sibanda (Agronomy Lead)',
        },
        {
          languageCode: 'sn',
          englishTerm: 'Sample registered',
          translatedTerm: 'Sampuli yanyoreswa murabhoritari',
          domainContext: 'LIMS',
          reviewStatus: 'HUMAN_REVIEWED',
          reviewedBy: 'Kudzai Ncube',
        },
        {
          languageCode: 'nd',
          englishTerm: 'Soil pH',
          translatedTerm: 'Izinga le-Asidi loba i-Alkaline emhlabathini (Soil pH)',
          domainContext: 'SOIL_AGRI',
          reviewStatus: 'HUMAN_REVIEWED',
          reviewedBy: 'Farai Ndlovu',
        },
        {
          languageCode: 'nd',
          englishTerm: 'Water quality',
          translatedTerm: 'Ubunjani bamanzi',
          domainContext: 'ENVIRONMENTAL_WATER',
          reviewStatus: 'HUMAN_REVIEWED',
          reviewedBy: 'Farai Ndlovu',
        },
      ],
    });
  }

  return { tenant, clientOrg };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedLouisaDatabase(prisma)
    .then((res) => {
      console.log('Seeded Louisa tenant:', res.tenant.slug);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
