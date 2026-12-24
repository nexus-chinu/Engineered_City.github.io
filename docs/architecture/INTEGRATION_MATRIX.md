# External Integration & Format Verification Matrix

Policy: Never claim API access, credentials, licensing, or export fidelity that has not been verified.

## 1. External Data & AI Providers

| Provider | Status | Verification Notes | Fallback |
| --- | --- | --- | --- |
| **OpenStreetMap Nominatim** | Live (Public, Keyless) | 1 req/sec cap, requires identifying `User-Agent`, forbids bulk/autocomplete spam. Attribution: © OpenStreetMap contributors (ODbL). | Manual lat/lon entry |
| **OpenStreetMap Overpass API** | Live (Public, Keyless, Best-Effort) | Small bounded queries (`≤ 600 m` radius) respecting fair-use limits. Public instances experience intermittent outages. Attribution: © OpenStreetMap contributors (ODbL). | Honest `MISSING` flag — never invents buildings/roads |
| **Open-Meteo Forecast & Elevation** | Live (Public, Non-Commercial Keyless) | Free non-commercial tier (10k req/day). Commercial use requires paid plan. Attribution: Open-Meteo (CC BY 4.0). | Manual climate/elevation inputs |
| **Open-Meteo Air Quality** | Live (Public, Non-Commercial Keyless) | Hourly PM2.5, PM10, European/US AQI. Attribution: Open-Meteo / CAMS. | Manual AQI inputs |
| **LLM Planning Adapter** | Interface Ready (Disabled by default) | Requires owner-configured `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, and `AI_MONTHLY_BUDGET_USD`. | Deterministic rule-based structured brief parser |
| **Tripo 3D AI** | Disabled (0 credits) | Connected account checked: balance `0`, frozen `0`. Requires credits & API plan (`developers.tripo3d.ai`). | Procedural architectural massing + glTF 2.0 export |
| **Meshy AI** | Not Configured | Requires commercial API key, pricing check, and asset license review. | Procedural glTF 2.0 export |
| **Blender / Unreal Engine** | Export Path Ready | No cloud API assumed. Export **glTF 2.0** (`.gltf`) and open directly in Blender or Unreal Engine. | Direct file import |
| **AutoCAD / Fusion 360 / LibreCAD** | Export Path Ready | Export **AutoCAD ASCII DXF** (`.dxf`) with semantic CAD layers. No cloud API required. | Direct file import |
| **SolidWorks / CATIA / Solid Edge / Siemens NX / PTC Creo** | Planned (Requires STEP/IFC Service) | Requires backend CAD kernel (OpenCASCADE / FreeCAD / IfcOpenShell) inside `services/api`. Not run in browser serverless runtime. | DXF + glTF + GeoJSON |
| **Notion** | Not Configured | Requires OAuth integration and workspace permission grant. | Printable PDF / JSON export |

## 2. Exchange Format Matrix

| Format | Status in Current Release | Notes |
| --- | --- | --- |
| **GeoJSON** (`.geojson`) | Live (Client Download) | RFC 7946 FeatureCollection with provenance properties & CRS note |
| **glTF 2.0** (`.gltf`) | Live (Client Download) | Valid embedded-buffer 3D mesh export with materials (Blender / Three.js / Unreal compatible) |
| **DXF** (`.dxf`) | Live (Client Download) | Valid ASCII DXF with semantic layers (`WATER`, `ROADS`, `FOOTPATHS`, `BUILDINGS`, `PARKS`, `INFRASTRUCTURE`) |
| **CSV** (`.csv`) | Live (Client Download) | Flat entity ledger with IDs, coordinates, areas, heights, statuses, provenance |
| **JSON DCM** (`.json`) | Live (Client Download + Import) | Full canonical lossless Digital City Model with version history |
| **PDF Report** | Live (Print-to-PDF) | Architectural planning report view with 4-pillar summary, assumptions, waste separation ledger & disclaimers |
| **GeoPackage / GeoParquet / GeoTIFF** | Planned (Backend GDAL) | Requires `services/api` container with GDAL/Rasterio/Pyogrio/DuckDB Spatial |
| **GLB (Binary) / USD / FBX / IFC / STEP** | Planned (Backend Pipeline) | Requires backend asset conversion pipeline (`blender`, `IfcOpenShell`, `OpenCASCADE`) |
