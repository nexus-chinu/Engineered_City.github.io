# ENGINEERED CITY — System Architecture

## 1. Architectural Pattern: Modular Monolith

ENGINEERED CITY deliberately avoids premature microservices. The platform is organized as a cleanly bounded modular monolith with shared canonical contracts:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       apps/web (Vercel / Next.js)                       │
│  Project Observatory │ Create City │ City Studio (R3F 3D) │ Intel Lab  │
│  Design Library      │ Sim Lab     │ Scenario Lab         │ Exports    │
│                                                                         │
│  Client Persistence (IndexedDB / localStorage + Undo/Redo + Versions)   │
│  Stateless API Routes: /api/health, /api/auth/session, /api/geodata,   │
│                        /api/plan, /api/projects                         │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ REST/JSON (when BACKEND_API_URL is set)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  services/api (FastAPI + Pydantic v2)                   │
│  Generator Service (9 stages) │ Simulation Engine (7 domains)           │
│  Validation Service           │ Planning Brief Adapter (LLM-agnostic)   │
│  Export Service (GeoJSON/DXF/glTF) │ Auth & Audit Middleware            │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
             ┌──────────────────┼──────────────────┐
             ▼                  ▼                  ▼
    PostgreSQL + PostGIS      Redis Queue    S3 Object Storage
   (database/migrations/)    (Async Jobs)   (GLB/GeoTIFF/PDF)
```

## 2. Canonical Digital City Model (DCM)

Both **Mode A (Real-World Redevelopment)** and **Mode B (Fictional City Generation)** write to the exact same canonical Digital City Model, mirrored across three artifacts:
- JSON Schema (Draft 2020-12): `schemas/city-model.schema.json`
- TypeScript types + Zod schemas: `apps/web/src/lib/city-model/types.ts` & `schema.ts`
- Python Pydantic models: `services/api/app/models/city_model.py`
- PostGIS DDL: `database/migrations/0001_initial_city_model.sql`

### 31 Core Entities
`Project`, `City`, `GeographicBoundary`, `Region`, `District`, `Neighbourhood`, `Parcel`, `Building`, `Road`, `Intersection`, `Footpath`, `Bridge`, `TransitRoute`, `TransitStop`, `WaterBody`, `WaterNetwork`, `SewerNetwork`, `DrainageNetwork`, `WasteFacility`, `WasteCollectionRoute`, `EnergyFacility`, `GreenSpace`, `PublicFacility`, `HealthcareFacility`, `EducationFacility`, `EmergencyFacility`, `DesignReference`, `Material`, `Simulation`, `Scenario`, `GenerationJob`, `CityVersion` (32 total types).

### Universal Object Contract
Every spatial and logical entity carries:
- `id` — stable unique identifier (never positional array index)
- `geometry` — GeoJSON-compatible coordinate geometry (in local metric CRS aligned to WGS84 origin)
- `crs` — explicit coordinate reference system descriptor (`EPSG:4326` origin + local planar tangent frame in meters)
- `type` — entity discriminator
- `parentId` — parent hierarchy pointer (enables scoped regeneration without rebuilding sibling districts)
- `status` — `Existing` | `Proposed` | `Synthetic` | `Derived` | `Imported`
- `creationMethod` — `procedural` | `manual` | `imported` | `ai_assisted` | `simulated`
- `provenance` — dataset source name, URL, organization, date, license, coverage, quality score, CRS, and processing notes
- `inputParameters` — parameters that produced the object
- `generationVersion` — integer revision incremented on targeted regeneration
- `properties` — typed editable domain attributes
- `validationState` — `valid` | `warning` | `error` | `unvalidated` + messages
- `createdAt`, `updatedAt` — ISO-8601 UTC timestamps

## 3. Data Separation & Epistemic Hygiene

| Tier | Badge | Meaning |
| --- | --- | --- |
| Verified Existing | `Existing` / `Imported` | Retrieved from authoritative public sources (e.g., OpenStreetMap ODbL, Open-Meteo CC BY 4.0) with URL and timestamp |
| Estimated / Derived | `Derived` | Computed from assumptions, elevation sampling, or formulas |
| Proposed | `Proposed` | User-edited or generator-proposed transformation |
| Synthetic | `Synthetic` | Procedurally generated fictional geography, buildings, or networks |
| Simulated | `Simulated` | Future/scenario projection outputs with explicit confidence bands and assumptions |

Missing real-world data is ALWAYS surfaced as missing/incomplete — never silently replaced with invented geometry or measurements.

## 4. Nine-Stage Staged Generation Pipeline

1. **Geographic foundation:** boundary, terrain grid, elevation, slope, water body (coastal/riverine/lake), protected zone.
2. **Urban framework:** districts, neighbourhoods, land-use zoning, road hierarchy (arterial/collector/local), intersections, footpaths, bridges, transit route & stops, green corridor network.
3. **Blocks & parcels:** parcel subdivision with setbacks, frontage access, and public-space allocation.
4. **Building massing:** residential, commercial, mixed-use, civic, industrial, institutional footprints respecting FAR, ground coverage, and height limits.
5. **Architecture:** façade typology, window-to-wall ratio, balconies, roof forms, solar shading devices, material assignment, and street entrance orientation.
6. **Landscape & public realm:** parks, plazas, street tree canopies, cycle lanes, street furniture, and pedestrian lighting nodes.
7. **Infrastructure:** waste facilities & collection routes, water supply/storage/distribution, sewer & STP, stormwater drainage, energy substations/solar/storage/EV, plus healthcare, education, and emergency facilities.
8. **Quality checks:** geometry closure, building overlap check, road access check, terrain grounding, CRS consistency, and 15-minute service coverage audit.
9. **Persistence:** commit immutable `CityVersion` snapshot with stable IDs, diff summary, and audit log entry.

Single-object regeneration (`regenerateObject`) re-evaluates only the target entity's geometry/properties/architecture while preserving its `id` and leaving the surrounding neighbourhood intact.

## 5. Simulation Separation & Transparency

Every simulation module records `inputs`, `assumptions[]`, `confidence`, `limitations[]`, and explicit SI/planning units:
- **Mobility** (connectivity, walk/bike/transit coverage, est. travel times, emergency response radius)
- **Waste** (strictly separated: **generated**, **collected**, **MRF sorted**, **composted/biomethanated**, **recycled**, **waste-to-energy**, **landfill/residual**, **uncollected gap**, **leachate m³/day**, plus **capacity vs. actual throughput** per facility)
- **Water** (demand, supply, storage, treatment, distribution loss %, groundwater, reuse, rainwater harvesting)
- **Sewage & Drainage** (generation, sewer coverage, STP capacity vs. load, runoff coefficient, flood exposure)
- **Energy** (demand, distribution, solar/wind renewables, storage, EV demand, efficiency savings)
- **Environment** (AQI scenario delta, urban heat island index, green canopy coverage, surface temp delta, noise, solar access)
- **Human Accessibility** (healthcare, education, transit, parks, daily services within 400m/800m/1200m)

## 6. Deployment Split

- **Frontend & Edge/Stateless API (`apps/web`):** Deployed to Vercel with GitHub integration (`nexus-chinu/Engineered-City`, root directory `apps/web`).
- **Heavy Compute / Spatial DB (`services/api` + PostGIS + Redis):** Containerized via `services/api/Dockerfile` and `docker-compose.yml`, intended for a dedicated managed container host + managed PostGIS (e.g., Supabase PostGIS after owner selects region/tier). Not forced onto Vercel serverless functions.
