CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS scientific_embeddings (
  id UUID PRIMARY KEY,
  tenant_id TEXT,
  doc_code TEXT NOT NULL,
  doc_version TEXT NOT NULL,
  discipline TEXT NOT NULL,
  embedding vector(1024),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scientific_embeddings_tenant
  ON scientific_embeddings (tenant_id, discipline);
