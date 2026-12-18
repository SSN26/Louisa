# Louisa Deployment, Backup & Disaster Recovery Guide

## 1. Environment Configuration
1. Copy `.env.example` to `.env` (never commit `.env` to Git).
2. Generate strong secrets for `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SERVICE_SHARED_SECRET`, `MFA_ENCRYPTION_KEY`, and `REPORT_SIGNING_SECRET`.
3. Provide `NVIDIA_API_KEY` (NVIDIA NIM Cloud) or `NGC_API_KEY` (self-hosted NIM GPU containers).
4. Keep `PAYMENT_SANDBOX_MODE=true` for UAT and sandbox payment testing.

## 2. Docker Compose Production Deployment
```bash
docker compose up -d --build
```
To include self-hosted NVIDIA NIM GPU microservices (requires NVIDIA GPU + NVIDIA Container Toolkit + `NGC_API_KEY`):
```bash
docker compose --profile nvidia-gpu up -d --build
```

## 3. Kubernetes Production Deployment
Manifests are provided in `infra/k8s/louisa-production.yaml`:
1. Create namespace and secrets (`louisa-secrets`) with `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `NVIDIA_API_KEY`, and `REPORT_SIGNING_SECRET`.
2. Apply manifests:
   ```bash
   kubectl apply -f infra/k8s/louisa-production.yaml
   ```

## 4. Database Backup & Disaster Recovery
- Automated backup script: `infra/postgres/backup.sh` (uses `pg_dump` + `gzip`).
- Restore script: `infra/postgres/restore.sh <backup.sql.gz>`.
- Recommended RPO/RTO policy:
  - Continuous WAL archiving + encrypted daily `pg_dump` snapshots stored off-host in S3-compatible object storage.
  - Quarterly restore drill into staging to verify data integrity and certificate HMAC verification.

## 5. UAT vs Production Checklist
- Rotate all default seeded passwords immediately after initial setup (`SEED_DEFAULT_PASSWORD`).
- Enforce TLS termination (HTTPS/WSS) at ingress/reverse proxy.
- Enable MFA (`POST /api/v1/auth/mfa/setup` & `/enable`) for all `SUPER_ADMIN`, `LAB_OWNER`, `CEO_DIRECTOR`, `SENIOR_SCIENTIST`, and `FINANCE_OFFICER` accounts.
- Verify live `EMAIL_ENABLED=true` (Resend/SMTP) and SMS/WhatsApp provider credentials before go-live.
