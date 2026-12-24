-- ENGINEERED CITY — Initial PostgreSQL + PostGIS Schema
-- Migration: 0001_initial_city_model.sql
-- Run against PostgreSQL 16+ with PostGIS 3.4+ enabled.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'city_mode') THEN
    CREATE TYPE city_mode AS ENUM ('real_world_redevelopment', 'fictional_generation');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'data_status') THEN
    CREATE TYPE data_status AS ENUM ('Existing', 'Proposed', 'Synthetic', 'Derived', 'Imported');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'creation_method') THEN
    CREATE TYPE creation_method AS ENUM ('procedural', 'manual', 'imported', 'ai_assisted', 'simulated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'validation_status') THEN
    CREATE TYPE validation_status AS ENUM ('valid', 'warning', 'error', 'unvalidated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'job_status') THEN
    CREATE TYPE job_status AS ENUM ('queued', 'running', 'succeeded', 'failed', 'cancelled');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS projects (
  id                TEXT PRIMARY KEY,
  owner_id          TEXT NOT NULL,
  name              TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  mode              city_mode NOT NULL,
  scale             TEXT NOT NULL CHECK (scale IN ('neighbourhood', 'district', 'city', 'metropolitan')),
  origin_lat        DOUBLE PRECISION,
  origin_lon        DOUBLE PRECISION,
  crs_code          TEXT NOT NULL DEFAULT 'EPSG:4326',
  active_scenario_id TEXT,
  specification     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id);

CREATE TABLE IF NOT EXISTS dataset_sources (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  organization      TEXT NOT NULL,
  source_url        TEXT,
  collected_at      TIMESTAMPTZ,
  coverage          TEXT,
  license           TEXT NOT NULL,
  format            TEXT,
  crs_code          TEXT NOT NULL DEFAULT 'EPSG:4326',
  quality           TEXT NOT NULL CHECK (quality IN ('verified', 'estimated', 'incomplete', 'synthetic', 'simulated')),
  confidence        DOUBLE PRECISION CHECK (confidence >= 0 AND confidence <= 1),
  processing_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scenarios (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  baseline_version_id TEXT,
  specification_override JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scenarios_project ON scenarios(project_id);

CREATE TABLE IF NOT EXISTS city_entities (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scenario_id       TEXT REFERENCES scenarios(id) ON DELETE SET NULL,
  parent_id         TEXT REFERENCES city_entities(id) ON DELETE SET NULL,
  entity_type       TEXT NOT NULL,
  name              TEXT NOT NULL,
  status            data_status NOT NULL,
  creation_method   creation_method NOT NULL,
  crs_code          TEXT NOT NULL DEFAULT 'EPSG:4326',
  geom              geometry(GeometryZ, 4326),
  local_geom        JSONB NOT NULL,
  source_id         TEXT REFERENCES dataset_sources(id) ON DELETE SET NULL,
  provenance        JSONB NOT NULL DEFAULT '{}'::jsonb,
  input_parameters  JSONB NOT NULL DEFAULT '{}'::jsonb,
  generation_version INTEGER NOT NULL DEFAULT 1 CHECK (generation_version >= 1),
  properties        JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_state  validation_status NOT NULL DEFAULT 'unvalidated',
  validation_messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_city_entities_project ON city_entities(project_id);
CREATE INDEX IF NOT EXISTS idx_city_entities_type ON city_entities(project_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_city_entities_parent ON city_entities(parent_id);
CREATE INDEX IF NOT EXISTS idx_city_entities_geom ON city_entities USING GIST (geom);

CREATE TABLE IF NOT EXISTS city_versions (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scenario_id       TEXT REFERENCES scenarios(id) ON DELETE SET NULL,
  version_number    INTEGER NOT NULL,
  label             TEXT NOT NULL,
  summary           TEXT NOT NULL DEFAULT '',
  entity_count      INTEGER NOT NULL DEFAULT 0,
  snapshot          JSONB NOT NULL,
  created_by        TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, version_number)
);

CREATE TABLE IF NOT EXISTS simulations (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scenario_id       TEXT REFERENCES scenarios(id) ON DELETE SET NULL,
  version_id        TEXT REFERENCES city_versions(id) ON DELETE SET NULL,
  domain            TEXT NOT NULL,
  status            job_status NOT NULL DEFAULT 'succeeded',
  assumptions       JSONB NOT NULL DEFAULT '[]'::jsonb,
  inputs            JSONB NOT NULL DEFAULT '{}'::jsonb,
  results           JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence        DOUBLE PRECISION CHECK (confidence >= 0 AND confidence <= 1),
  limitations       JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS generation_jobs (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage             TEXT NOT NULL,
  status            job_status NOT NULL DEFAULT 'queued',
  progress_pct      SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
  log               JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message     TEXT,
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        TEXT REFERENCES projects(id) ON DELETE SET NULL,
  actor_id          TEXT NOT NULL,
  action            TEXT NOT NULL,
  entity_id         TEXT,
  details           JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_project ON audit_logs(project_id, created_at DESC);

-- Enable Row Level Security for multi-tenant Supabase / Postgres deployments
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE city_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE city_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Owner-only policies (binds to auth.uid() when deployed on Supabase)
CREATE POLICY projects_owner_all ON projects
  FOR ALL USING (owner_id = COALESCE(current_setting('request.jwt.claim.sub', true), owner_id));

CREATE POLICY entities_project_owner_all ON city_entities
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = city_entities.project_id
        AND p.owner_id = COALESCE(current_setting('request.jwt.claim.sub', true), p.owner_id)
    )
  );
