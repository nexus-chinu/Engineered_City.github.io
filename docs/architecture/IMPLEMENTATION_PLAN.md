# Implementation Plan (Phases 0–8)

## Status Summary

- **Phase 0 — Repository Audit:** Complete (`docs/architecture/INITIAL_AUDIT.md`).
- **First Vertical Slice (Phases 1 + 2 core):** Implemented in this delivery cycle:
  - Both modes (Mode A Real-World Redevelopment, Mode B Fictional City Generation)
  - 10-group optional City Specification with assumption review
  - Canonical Digital City Model (32 entity types, stable IDs, CRS, provenance, versioning)
  - Deterministic 9-stage procedural generator + single-object regeneration
  - Interactive 3D City Studio (React Three Fiber / Three.js) with camera presets, sun-angle lighting, layer toggles, raycast object selection, distance measurement tool, hierarchy tree, inspector editing, undo/redo, version snapshots
  - Local persistence (IndexedDB / localStorage) surviving full page reloads
  - Downloadable GeoJSON, glTF 2.0, AutoCAD DXF, CSV, Canonical JSON DCM, and printable PDF report
- **Phase 3 — Real-World Intelligence:** Live server-side proxy (`/api/geodata`) to Nominatim, Overpass API, Open-Meteo Elevation, Weather, and Air Quality APIs with provenance records, missing-data flags, and rate limiting.
- **Phase 4 — AI Planning:** Natural-language brief → structured planning spec (`/api/plan`) with assumption approval gate, conflict checks, and controlled single-object AI edits. Uses a provider-independent adapter with deterministic fallback when `AI_API_KEY` is not set.
- **Phase 5 — Design Intelligence:** Curated reference library of 9 real urban precedents (Singapore, Copenhagen, Barcelona, Chandigarh, Curitiba, Amsterdam, Tokyo, Seoul, Ahmedabad) with URLs, licenses, principles, materials, and human-scale evaluation rubric.
- **Phase 6 — Simulation Lab & Scenario Lab:** 7-domain transparent simulation engine (mobility, strictly separated waste stages, water, sewage/drainage, energy, environment, human accessibility) + side-by-side scenario comparison & trade-off matrix.
- **Phase 7 — Integrations:** Verified public APIs active; commercial/desktop CAD & 3D integrations documented honestly in `INTEGRATION_MATRIX.md` with no unverified stubs.
- **Phase 8 — Production Readiness (Next Owner Decisions):**
  1. Choose repository `LICENSE`.
  2. Provision managed PostGIS (e.g., Supabase region/plan) and set `DATABASE_URL` / `SUPABASE_URL`.
  3. Host `services/api` FastAPI + Redis + Celery worker for large-scale GDAL/GeoParquet/GeoTIFF/IFC jobs.
  4. Configure an `AI_API_KEY` & spending cap if external LLM brief interpretation is desired.
  5. Configure external auth provider (OIDC / Clerk / Supabase Auth) for multi-tenant team collaboration and RBAC.
  6. Add Sentry/OpenTelemetry error monitoring and automated DB backups.
