# Louisa — NVIDIA-Powered AI Laboratory Intelligence & Management Platform

Louisa is a multi-tenant, enterprise commercial SaaS platform built initially for **Zimbabwe** with architecture ready for **SADC, Africa, and international markets**. It unifies:

- **Enterprise LIMS**: Sample registration, barcodes & QR codes, chain of custody, acceptance/rejection, configurable workflows, test catalogue, equipment calibration, reagent expiry monitoring, and immutable PDF certificates.
- **Deterministic Scientific Intelligence & NVIDIA AI**: Versioned scientific reference databases paired with NVIDIA NIM (`Nemotron`, `NeMo Embeddings`, `Parakeet ASR`, `Magpie TTS`, `NMT`, `NeMo Guardrails`) — **strictly zero OpenAI dependencies**.
- **Multilingual Voice Assistant**: Real-time waveform, live transcription, text alternatives, permission checks, high-risk confirmation gates, and configurable language adapters for **Shona (`sn`)**, **Ndebele (`nd`)**, and **Swahili (`sw`)** alongside natively supported **English (`en`)**, **French (`fr`)**, and **Portuguese (`pt`)**.
- **Specialised Laboratory Modules**: Soil & Agricultural Fertility (USDA texture + Zimbabwe crop advisories), Food Safety & Microbiology (mandatory human clearance gate), Environmental & Water (WHO / ZINWA / EMA standards), and Biotechnology & Research.
- **CEO & Executive Intelligence**: Live PostgreSQL-aggregated financial, operational, turnaround time (TAT), quality, and capacity KPIs with an executive AI assistant.
- **ISO/IEC 17025 QMS & Client Portal**: Document control, Westgard QC Z-scores, NCR/CAPA, internal/external audits, risk register, staff competency, client sample tracking, and Zimbabwe Paynow/EcoCash + Stripe sandbox billing.

## Repository Structure

```text
Louisa/
├── apps/web/                 # Next.js 16 + React 19 + TypeScript + Tailwind CSS v4
├── services/core-api/        # NestJS + Prisma (PostgreSQL) + PDFKit + Socket.IO + Swagger
├── services/ai-engine/       # Python FastAPI + NVIDIA NIM/NeMo + Guardrails + Deterministic Engine
├── packages/shared/          # Shared RBAC permissions, language capability matrix, safety guards
├── infra/                    # PostgreSQL pgvector init, backup/restore scripts, NeMo Guardrails, Kubernetes
└── docs/                     # Deployment, NVIDIA GPU/Language Matrix, Backup/Recovery & Implementation Report
```

## Quick Start (Development)

1. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `JWT_SECRET`, `REPORT_SIGNING_SECRET`, and `NVIDIA_API_KEY`.
2. Start PostgreSQL (with `pgvector`) and Redis:
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
3. Generate Prisma client, push schema, and seed initial Zimbabwe laboratory tenant & reference ranges:
   ```bash
   npx --workspace=services/core-api prisma generate
   npx --workspace=services/core-api prisma db push
   npx --workspace=services/core-api tsx src/seed.ts
   ```
4. Start the 3 services:
   ```bash
   # Terminal 1: FastAPI AI Engine (port 8000)
   cd services/ai-engine && uvicorn app.main:app --reload --port 8000

   # Terminal 2: NestJS Core API (port 4000, Swagger at /api/docs)
   npm run dev:api

   # Terminal 3: Next.js 16 Frontend (port 3000)
   npm run dev:web
   ```

## Documentation

- [Deployment, Backup & Recovery Guide](docs/DEPLOYMENT_AND_BACKUP_GUIDE.md)
- [NVIDIA Infrastructure, GPU & Multilingual Support Matrix](docs/NVIDIA_INFRASTRUCTURE_AND_LANGUAGES.md)
- [Implementation & Validation Report](docs/IMPLEMENTATION_REPORT.md)
