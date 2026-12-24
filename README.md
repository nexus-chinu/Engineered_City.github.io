# ENGINEERED CITY

> An urban intelligence, procedural city design, and simulation platform.

ENGINEERED CITY builds a canonical, editable **Digital City Model (DCM)** balancing four pillars: **engineering feasibility**, **environmental sustainability**, **human-centred urban experience**, and **architectural quality** — while exposing assumptions, constraints, trade-offs, confidence, and data provenance.

---

## Live Status & Deployment

- **GitHub Repository:** `https://github.com/nexus-chinu/Engineered_City.github.io`
- **Vercel Production URL:** `https://engineered-city.vercel.app`
- **Deployment Project:** `engineered-city` (`team_h6NBVwlGexWx2jsGcoB0ZSfe` / `Nexus`)
- **Latest Verified Deployment:** `dpl_9MBLjrniEXau3fwbGViV45J5GJPE` (`READY`, Node `22.x`, root `apps/web`)
- **Current Runtime Mode:** **Local / Browser Persistence Mode** (Next.js frontend + stateless serverless API routes deployed to Vercel; optional FastAPI + PostGIS + Redis backend included in `services/api/` and `database/migrations/`).

> **Important License Note:** No `LICENSE` file has been added yet pending explicit owner selection.

---

## Feature Status Matrix

| Capability | Status | Details |
| --- | --- | --- |
| **Canonical Digital City Model (32 entities)** | Live | Mirrored across `schemas/city-model.schema.json`, TypeScript/Zod (`apps/web/src/lib/city-model/`), Python (`services/api/app/models/`), and PostGIS DDL (`database/migrations/0001_initial_city_model.sql`). |
| **Mode A — Real-World Redevelopment** | Live (Public APIs) | Queries Nominatim, Overpass (≤600 m), Open-Meteo Elevation DEM, Forecast Weather, and CAMS Air Quality via SSRF-safe `/api/geodata`. Missing records are reported explicitly as `MISSING` — never invented. |
| **Mode B — Fictional City Generation** | Live | Deterministic seeded 9-stage generator supporting coastal, riverine, mountainous, arid, tropical, and temperate environments. |
| **Natural-Language Brief → Spec** | Live (Rule-Based) | `/api/plan` parses vision briefs into Zod-validated specifications, detects conflicts, and proposes assumptions for approval. External LLM adapter ready via env vars. |
| **City Studio (Interactive 3D)** | Live | Three.js / React Three Fiber / Drei viewport with OrbitControls, camera presets, sun-angle slider, layer toggles, raycast selection, 2-point terrain measurement, object inspector, controlled edits, single-object regeneration, undo/redo, and immutable `CityVersion` snapshots. |
| **Simulation Lab (7 Domains)** | Live | Mobility, **strictly separated Waste flow & Capacity ≠ Throughput**, Water, Sewage & Drainage, Energy, Environment, and 15-Minute Human Accessibility — with explicit units, assumptions, confidence, and limitations. |
| **Scenario Lab** | Live | Create policy/infrastructure branches and compare trade-offs side by side. |
| **Design Precedent Library** | Live | 9 urban precedents (Barcelona, Singapore, Copenhagen, Chandigarh, Curitiba, Amsterdam, Tokyo, Seoul, Indore) with source URLs, license notes, and human-scale evaluation. |
| **GIS / 3D / CAD Exports** | Live | Downloadable **GeoJSON**, **glTF 2.0**, **AutoCAD ASCII DXF**, **CSV**, **Canonical JSON DCM** (plus import), and **Print-to-PDF** planning report. |
| **GeoPackage / GeoParquet / GeoTIFF / USD / FBX / IFC / STEP** | Planned | Requires containerized FastAPI backend with GDAL / IfcOpenShell / OpenCASCADE. |
| **Session Auth (`/api/auth/session`)** | Demo Cookie | HMAC-SHA256 signed HttpOnly session cookie protecting `/api/projects`. Multi-tenant OIDC/Clerk/Supabase Auth recommended before public team use. |
| **PostGIS Persistence (`services/api`)** | Schema + Docker Ready | Not yet hosted; owner to choose region/provider and supply `DATABASE_URL` / `SUPABASE_URL`. |
| **Tripo 3D / Meshy / CAD Cloud APIs** | Disabled | Tripo 3D account checked with `0` credits. See `docs/architecture/INTEGRATION_MATRIX.md`. |

---

## Repository Layout

```
.
├── apps/web/                     # Next.js 15.5.31 + React 19 + TypeScript + Tailwind + R3F
├── services/api/                 # FastAPI + Pydantic modular monolith backend + unit tests
├── database/migrations/          # PostgreSQL 16 + PostGIS 3.4 schema & RLS policies
├── schemas/                      # Canonical Draft 2020-12 JSON Schema
├── docs/architecture/            # Phase 0 Audit, Architecture, Plan, Integration Matrix
├── .github/workflows/ci.yml      # Node 22 (lint, typecheck, test, build) + Python 3.12 (pytest)
├── docker-compose.yml            # Local full-stack orchestration (PostGIS, Redis, API, Web)
└── .env.example                  # Safe placeholder environment variables
```

---

## Local Development

### Frontend (`apps/web`)
```bash
cd apps/web
npm install
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm test
npm run build
```

### Backend (`services/api`)
```bash
cd services/api
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8000
```

### Full Stack with PostGIS & Redis
```bash
cp .env.example .env
docker compose up --build
```

---

## Environment Variables

Copy `.env.example` to `.env.local` (frontend) or `.env` (backend). **Never put secrets in `NEXT_PUBLIC_*` variables or commit `.env*` files.**

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public | Deployed frontend origin |
| `NEXT_PUBLIC_BACKEND_API_URL` | Public | Optional external FastAPI base URL |
| `ENGINEERED_SESSION_SECRET` | Server only | 32+ byte secret for HMAC-SHA256 session cookies |
| `GEODATA_USER_AGENT` | Server only | Identifying `User-Agent` required by Nominatim/Overpass usage policies |
| `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL` | Server only | Optional external LLM adapter (defaults to deterministic parser) |
| `DATABASE_URL` / `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Server only | Optional PostgreSQL + PostGIS persistence |
| `REDIS_URL` / `S3_*` | Server only | Background job queue and asset storage for `services/api` |

---

## Vercel Deployment & Rollback

1. Vercel project links directly to `nexus-chinu/Engineered_City.github.io` with **Root Directory:** `apps/web`.
2. Next.js defaults (`next build`, `.next`) are used automatically.
3. Preview deployments trigger on pull requests / branches; Production deploys on pushes to `main`.
4. **Rollback:** Open Vercel Project → Deployments → select previous verified deployment → **Promote to Production**.

---

## Professional Limitations & Disclaimer

ENGINEERED CITY outputs (procedural massing, simulations, waste/water/energy balances, CAD/GIS/3D exports) are **conceptual urban planning and analysis aids only**. They are **not** construction-ready designs, structural-safety certifications, environmental impact assessments, or regulatory compliance determinations. Independent verification by licensed professionals and applicable authorities is required prior to real-world execution.
