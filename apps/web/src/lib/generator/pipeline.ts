import { DEFAULT_MATERIALS } from "../city-model/defaults";
import {
  CRSRef,
  CityEntity,
  CitySpecification,
  DataStatus,
  DigitalCityProject,
  EnvironmentPreset,
  FacadeStyle,
  GenerationJob,
  LandUse,
  Point2D,
  ProvenanceRecord,
  RealWorldSnapshot,
  RoofType,
} from "../city-model/types";
import { polygonAreaM2, validateCityEntities } from "../city-model/validator";
import { runFullSimulation } from "../simulation/engine";
import { createRng, pick, range } from "./rng";

const FLOOR_HEIGHT_M = 3.4;

function terrainHeightAt(
  x: number,
  z: number,
  width: number,
  depth: number,
  preset: EnvironmentPreset,
  hasRiver: boolean,
  hasCoastline: boolean,
  slopePct: number
): number {
  const nx = x / (width / 2); // -1 to 1
  const nz = z / (depth / 2); // -1 to 1
  let h = 0;

  if (preset === "mountainous") {
    h += Math.max(0, 1 - Math.abs(nx) * 0.5) * 14 * (slopePct / 4 + 0.5);
    h += Math.sin(nx * 2.1 + 0.4) * Math.cos(nz * 1.9) * 6.5;
    h += Math.max(0, nx * 8 + nz * 5);
  } else if (preset === "coastal" || hasCoastline) {
    h += (nx < -0.58 ? -2.4 : (nx + 0.58) * 5.2) + Math.sin(nz * 2.2) * 1.1;
  } else if (preset === "arid") {
    h += Math.sin(nx * 1.6) * 1.8 + Math.cos(nz * 1.4) * 1.4 + (nz + 1) * 1.2;
  } else if (preset === "tropical") {
    h += Math.sin(nx * 2.4) * 1.6 + Math.cos(nz * 2.1) * 1.5;
  } else {
    h += Math.sin(nx * 1.4) * 1.2 + Math.cos(nz * 1.6) * 0.9 + (slopePct / 100) * (z + depth / 2) * 0.25;
  }

  if (hasRiver && !hasCoastline) {
    const riverCenterZ = Math.sin(nx * 2.2) * depth * 0.08;
    const distRiver = Math.abs(z - riverCenterZ);
    if (distRiver < 34) {
      h -= (1 - distRiver / 34) * 2.8;
    }
  }

  return Number(Math.max(-2.6, h).toFixed(2));
}

function makeRect(cx: number, cz: number, w: number, d: number): Point2D[] {
  const hw = w / 2;
  const hd = d / 2;
  return [
    [Number((cx - hw).toFixed(2)), Number((cz - hd).toFixed(2))],
    [Number((cx + hw).toFixed(2)), Number((cz - hd).toFixed(2))],
    [Number((cx + hw).toFixed(2)), Number((cz + hd).toFixed(2))],
    [Number((cx - hw).toFixed(2)), Number((cz + hd).toFixed(2))],
  ];
}

function buildFacadeColor(style: FacadeStyle, landUse: LandUse): string {
  const palette: Record<FacadeStyle, string[]> = {
    terracotta_brise_soleil: ["#c2775b", "#d4c3b0", "#a96046", "#ccb299"],
    modern_timber: ["#caa882", "#e2d8c8", "#b4916a", "#d6cbb8"],
    limestone_grid: ["#d6cfc2", "#c6c1b7", "#e0dbd2", "#b3b8bc"],
    glazed_louvre: ["#7aa2ba", "#9db4c4", "#5c7f99", "#c8d3dc"],
    concrete_civic: ["#9aa3ad", "#b4bbc2", "#7d8791", "#c5c8c4"],
  };
  if (landUse === "civic" || landUse === "institutional") return "#d8d4c8";
  if (landUse === "industrial") return "#7e8a96";
  const choices = palette[style];
  const idx =
    landUse === "commercial"
      ? 0
      : landUse === "mixed_use"
        ? 1
        : landUse === "residential"
          ? 2
          : 3;
  return choices[idx % choices.length];
}

function makeBaseEntity(
  partial: Pick<CityEntity, "id" | "name" | "type" | "parentId" | "status" | "creationMethod" | "crs" | "geometry" | "provenance" | "properties"> & {
    inputParameters?: Record<string, unknown>;
    generationVersion?: number;
  },
  now: string
): CityEntity {
  return {
    ...partial,
    inputParameters: partial.inputParameters ?? {},
    generationVersion: partial.generationVersion ?? 1,
    validationState: { status: "unvalidated", messages: [] },
    createdAt: now,
    updatedAt: now,
  };
}

export interface GenerateCityOptions {
  projectId?: string;
  spec: CitySpecification;
  realWorldSnapshot?: RealWorldSnapshot | null;
}

export function generateDigitalCity(options: GenerateCityOptions): DigitalCityProject {
  const { spec, realWorldSnapshot } = options;
  const now = new Date().toISOString();
  const rng = createRng(spec.seed);
  const projectId = options.projectId ?? `prj-${spec.seed}-${Date.now().toString(36).slice(-4)}`;
  const scenarioId = `scn-base-${spec.seed}`;
  const isRealWorld = spec.mode === "real_world_redevelopment";

  const width = spec.geography.boundaryWidthM ?? 760;
  const depth = spec.geography.boundaryDepthM ?? 640;
  const halfW = width / 2;
  const halfD = depth / 2;
  const slopePct = spec.geography.slopePct ?? 2.0;
  const hasRiver = Boolean(spec.geography.hasRiver);
  const hasCoastline = Boolean(spec.geography.hasCoastline || spec.geography.terrainPreset === "coastal");
  const hasLake = Boolean(spec.geography.hasLake);

  const originLat = spec.geography.latitude ?? (isRealWorld ? 30.7333 : 21.5);
  const originLon = spec.geography.longitude ?? (isRealWorld ? 76.7794 : 78.2);
  const crs: CRSRef = {
    code: "EPSG:4326",
    originLat,
    originLon,
    unit: "meters",
  };

  const baseStatus: DataStatus = isRealWorld ? "Proposed" : "Synthetic";
  const synthProv: ProvenanceRecord = {
    sourceName: isRealWorld
      ? "ENGINEERED CITY Procedural Redevelopment Proposal"
      : "ENGINEERED CITY Procedural City Generator v1",
    organization: "Local Workspace Generator",
    collectedAt: now,
    coverage: `${width} m × ${depth} m (${((width * depth) / 10000).toFixed(1)} ha)`,
    license: "Project-generated",
    format: "DigitalCityModel/1.0",
    crs: `EPSG:4326 origin (${originLat.toFixed(4)}, ${originLon.toFixed(4)}) / local meters`,
    quality: isRealWorld ? "estimated" : "synthetic",
    confidence: isRealWorld ? 0.58 : 0.72,
    processingHistory: [
      `Seed=${spec.seed}`,
      `Mode=${spec.mode}`,
      `Preset=${spec.geography.terrainPreset}`,
    ],
  };

  const jobs: GenerationJob[] = [];
  const entities: CityEntity[] = [];

  const logStage = (stage: string, pct: number, messages: string[]) => {
    jobs.push({
      id: `job-${spec.seed}-${jobs.length + 1}`,
      stage,
      status: "succeeded",
      progressPct: pct,
      messages,
      startedAt: now,
      completedAt: now,
    });
  };

  // Sample helper using real elevation grid if available
  const sampleElevation = (x: number, z: number): number => {
    if (realWorldSnapshot?.elevationGrid && realWorldSnapshot.elevationGrid.values.length >= 4) {
      const { cols, rows, values } = realWorldSnapshot.elevationGrid;
      const u = Math.max(0, Math.min(1, (x + halfW) / width));
      const v = Math.max(0, Math.min(1, (z + halfD) / depth));
      const ci = Math.min(cols - 1, Math.round(u * (cols - 1)));
      const ri = Math.min(rows - 1, Math.round(v * (rows - 1)));
      const base = realWorldSnapshot.elevationM ?? values[0] ?? 0;
      return Number(((values[ri * cols + ci] ?? base) - base).toFixed(2));
    }
    return terrainHeightAt(x, z, width, depth, spec.geography.terrainPreset, hasRiver, hasCoastline, slopePct);
  };

  // ─────────────────────────────────────────────
  // STAGE 1: GEOGRAPHIC FOUNDATION
  // ─────────────────────────────────────────────
  const cityId = `city-${spec.seed}`;
  entities.push(
    makeBaseEntity(
      {
        id: cityId,
        name: spec.projectName,
        type: "City",
        parentId: null,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: { kind: "Polygon", coordinates: makeRect(0, 0, width, depth) },
        provenance: synthProv,
        properties: {
          areaHa: Number(((width * depth) / 10000).toFixed(2)),
          scale: spec.scale,
          mode: spec.mode,
          terrainPreset: spec.geography.terrainPreset,
          elevationBaseM: realWorldSnapshot?.elevationM ?? spec.geography.elevationBaseM ?? 18,
          locationLabel: spec.geography.locationLabel ?? "Unspecified",
        },
      },
      now
    )
  );

  const regionId = `reg-${spec.seed}`;
  entities.push(
    makeBaseEntity(
      {
        id: regionId,
        name: `${spec.geography.locationLabel ?? "Study Region"} Frame`,
        type: "Region",
        parentId: cityId,
        status: realWorldSnapshot ? "Imported" : "Synthetic",
        creationMethod: realWorldSnapshot ? "imported" : "procedural",
        crs,
        geometry: { kind: "Polygon", coordinates: makeRect(0, 0, width + 40, depth + 40) },
        provenance: synthProv,
        properties: { climateClass: spec.climate.koppenClass || spec.geography.terrainPreset },
      },
      now
    )
  );

  // Terrain grid (24x20 cells)
  const cols = 24;
  const rows = 20;
  const elevations: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -halfW + (c / (cols - 1)) * width;
      const z = -halfD + (r / (rows - 1)) * depth;
      elevations.push(sampleElevation(x, z));
    }
  }
  const hasRealDem = Boolean(realWorldSnapshot?.elevationGrid);
  entities.push(
    makeBaseEntity(
      {
        id: `geo-boundary-${spec.seed}`,
        name: "Site Geographic Boundary & Terrain",
        type: "GeographicBoundary",
        parentId: regionId,
        status: hasRealDem ? "Imported" : "Synthetic",
        creationMethod: hasRealDem ? "imported" : "procedural",
        crs,
        geometry: { kind: "TerrainGrid", width, depth, cols, rows, elevations },
        provenance: hasRealDem
          ? {
              sourceName: "Open-Meteo Elevation DEM (Copernicus/SRTM)",
              sourceUrl: "https://open-meteo.com/en/docs/elevation-api",
              organization: "Open-Meteo",
              collectedAt: realWorldSnapshot?.retrievedAt,
              coverage: `${width} m × ${depth} m (${cols}×${rows} resampled)`,
              license: "CC BY 4.0",
              format: "JSON DEM",
              crs: "EPSG:4326",
              quality: "verified",
              confidence: 0.86,
              processingHistory: ["Fetched remote elevation points", "Bilinear resampled to local metric grid"],
            }
          : synthProv,
        properties: {
          widthM: width,
          depthM: depth,
          minElevM: Math.min(...elevations),
          maxElevM: Math.max(...elevations),
          slopePct,
        },
      },
      now
    )
  );

  // Water bodies
  const waterZones: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  if (hasCoastline) {
    const coastX = -halfW * 0.62;
    const coords: Point2D[] = [
      [-halfW, -halfD],
      [coastX, -halfD],
      [coastX + 18, -halfD * 0.25],
      [coastX - 10, halfD * 0.3],
      [coastX + 12, halfD],
      [-halfW, halfD],
    ];
    waterZones.push({ minX: -halfW, maxX: coastX + 26, minZ: -halfD, maxZ: halfD });
    entities.push(
      makeBaseEntity(
        {
          id: `water-coast-${spec.seed}`,
          name: "Western Coastal Bay",
          type: "WaterBody",
          parentId: cityId,
          status: "Synthetic",
          creationMethod: "procedural",
          crs,
          geometry: { kind: "Polygon", coordinates: coords, elevation: -0.35, height: 0.4 },
          provenance: synthProv,
          properties: { bodyType: "coastline", waterLevelM: -0.35, floodBufferM: 25 },
        },
        now
      )
    );
  } else if (hasRiver) {
    const riverHalf = 22;
    const riverPoints: Point2D[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const x = -halfW + (i / steps) * width;
      const cz = Math.sin(((x / halfW) * 2.2)) * depth * 0.08;
      riverPoints.push([Number(x.toFixed(1)), Number((cz - riverHalf).toFixed(1))]);
    }
    for (let i = steps; i >= 0; i--) {
      const x = -halfW + (i / steps) * width;
      const cz = Math.sin(((x / halfW) * 2.2)) * depth * 0.08;
      riverPoints.push([Number(x.toFixed(1)), Number((cz + riverHalf).toFixed(1))]);
    }
    waterZones.push({ minX: -halfW, maxX: halfW, minZ: -depth * 0.08 - riverHalf - 10, maxZ: depth * 0.08 + riverHalf + 10 });
    entities.push(
      makeBaseEntity(
        {
          id: `water-river-${spec.seed}`,
          name: "Central Ecological River Corridor",
          type: "WaterBody",
          parentId: cityId,
          status: "Synthetic",
          creationMethod: "procedural",
          crs,
          geometry: { kind: "Polygon", coordinates: riverPoints, elevation: -0.5, height: 0.45 },
          provenance: synthProv,
          properties: { bodyType: "river", widthM: riverHalf * 2, riparianBufferM: 12 },
        },
        now
      )
    );
  } else if (hasLake) {
    const lx = halfW * 0.35;
    const lz = halfD * 0.32;
    waterZones.push({ minX: lx - 68, maxX: lx + 68, minZ: lz - 52, maxZ: lz + 52 });
    entities.push(
      makeBaseEntity(
        {
          id: `water-lake-${spec.seed}`,
          name: "Retention Lake Basin",
          type: "WaterBody",
          parentId: cityId,
          status: "Synthetic",
          creationMethod: "procedural",
          crs,
          geometry: { kind: "Polygon", coordinates: makeRect(lx, lz, 120, 88), elevation: -0.25, height: 0.35 },
          provenance: synthProv,
          properties: { bodyType: "lake", floodRetentionM3: 18000 },
        },
        now
      )
    );
  }

  logStage("1. Geographic Foundation", 12, [
    `Generated ${width}m × ${depth}m terrain grid (${cols}×${rows}).`,
    hasRealDem ? "Incorporated Open-Meteo DEM elevations." : "Synthesized procedural terrain relief.",
  ]);

  // ─────────────────────────────────────────────
  // STAGE 2: URBAN FRAMEWORK (Districts, Roads, Intersections, Footpaths, Bridges, Transit)
  // ─────────────────────────────────────────────
  const districts = [
    { id: `dist-north-${spec.seed}`, name: "North Civic & Transit District", landUse: "mixed_use" as LandUse, bounds: makeRect(0, -halfD * 0.5, width * 0.9, depth * 0.45) },
    { id: `dist-core-${spec.seed}`, name: "Central Commons District", landUse: "civic" as LandUse, bounds: makeRect(0, 0, width * 0.9, depth * 0.35) },
    { id: `dist-south-${spec.seed}`, name: "South Residential Neighbourhood", landUse: "residential" as LandUse, bounds: makeRect(0, halfD * 0.5, width * 0.9, depth * 0.45) },
  ];
  for (const d of districts) {
    entities.push(
      makeBaseEntity(
        {
          id: d.id,
          name: d.name,
          type: "District",
          parentId: cityId,
          status: baseStatus,
          creationMethod: "procedural",
          crs,
          geometry: { kind: "Polygon", coordinates: d.bounds },
          provenance: synthProv,
          properties: { primaryLandUse: d.landUse },
        },
        now
      )
    );
  }

  const neighbourhoodId = `nbhd-core-${spec.seed}`;
  entities.push(
    makeBaseEntity(
      {
        id: neighbourhoodId,
        name: "Core 15-Minute Neighbourhood",
        type: "Neighbourhood",
        parentId: districts[0].id,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: { kind: "Polygon", coordinates: makeRect(0, 0, width * 0.55, depth * 0.55) },
        provenance: synthProv,
        properties: { walkRadiusM: 400 },
      },
      now
    )
  );

  // Road grid positions
  const blockLen = spec.urbanForm.blockLengthM ?? 110;
  const blockDep = spec.urbanForm.blockDepthM ?? 90;
  const arterialW = spec.urbanForm.arterialWidthM ?? 22;
  const collectorW = spec.urbanForm.collectorWidthM ?? 14;
  const localW = spec.urbanForm.localStreetWidthM ?? 9;

  const usableMinX = hasCoastline ? -halfW * 0.44 : -halfW * 0.88;
  const usableMaxX = halfW * 0.88;
  const usableMinZ = -halfD * 0.86;
  const usableMaxZ = halfD * 0.86;

  const xLines: number[] = [];
  for (let x = usableMinX; x <= usableMaxX + 1; x += blockLen) {
    xLines.push(Number(Math.min(x, usableMaxX).toFixed(1)));
  }
  if (xLines.length < 3) xLines.push(0, usableMaxX);

  const zLines: number[] = [];
  for (let z = usableMinZ; z <= usableMaxZ + 1; z += blockDep) {
    zLines.push(Number(Math.min(z, usableMaxZ).toFixed(1)));
  }
  if (zLines.length < 3) zLines.push(0, usableMaxZ);

  const centerXIdx = Math.floor(xLines.length / 2);
  const centerZIdx = Math.floor(zLines.length / 2);

  // Horizontal roads (E-W)
  zLines.forEach((z, zi) => {
    const hierarchy = zi === centerZIdx ? "arterial" : zi % 2 === 0 ? "collector" : "local";
    const roadW = hierarchy === "arterial" ? arterialW : hierarchy === "collector" ? collectorW : localW;
    const pts: [number, number, number][] = xLines.map((x) => [x, sampleElevation(x, z) + 0.08, z]);
    entities.push(
      makeBaseEntity(
        {
          id: `road-ew-${zi}-${spec.seed}`,
          name: `${hierarchy.toUpperCase()} E-W Street ${zi + 1}`,
          type: "Road",
          parentId: cityId,
          status: baseStatus,
          creationMethod: "procedural",
          crs,
          geometry: { kind: "LineString", coordinates: pts },
          provenance: synthProv,
          properties: { hierarchy, widthM: roadW, lanes: hierarchy === "arterial" ? 4 : 2, cycleLane: hierarchy !== "local" },
        },
        now
      )
    );
    // Dedicated footpath alongside E-W road
    entities.push(
      makeBaseEntity(
        {
          id: `path-ew-${zi}-${spec.seed}`,
          name: `Footpath E-W ${zi + 1}`,
          type: "Footpath",
          parentId: cityId,
          status: baseStatus,
          creationMethod: "procedural",
          crs,
          geometry: {
            kind: "LineString",
            coordinates: xLines.map((x) => [x, sampleElevation(x, z + roadW * 0.65) + 0.12, z + roadW * 0.65]),
          },
          provenance: synthProv,
          properties: { widthM: 3.0, universalAccess: Boolean(spec.humanExperience.universalAccess), shaded: true },
        },
        now
      )
    );
  });

  // Vertical roads (N-S) + Bridges across river
  xLines.forEach((x, xi) => {
    const hierarchy = xi === centerXIdx ? "arterial" : xi % 2 === 0 ? "collector" : "local";
    const roadW = hierarchy === "arterial" ? arterialW : hierarchy === "collector" ? collectorW : localW;
    const pts: [number, number, number][] = zLines.map((z) => [
      x,
      Math.max(sampleElevation(x, z) + 0.08, hasRiver ? 1.8 : -10),
      z,
    ]);
    entities.push(
      makeBaseEntity(
        {
          id: `road-ns-${xi}-${spec.seed}`,
          name: `${hierarchy.toUpperCase()} N-S Avenue ${xi + 1}`,
          type: "Road",
          parentId: cityId,
          status: baseStatus,
          creationMethod: "procedural",
          crs,
          geometry: { kind: "LineString", coordinates: pts },
          provenance: synthProv,
          properties: { hierarchy, widthM: roadW, lanes: hierarchy === "arterial" ? 4 : 2, cycleLane: true },
        },
        now
      )
    );
    if (hasRiver && !hasCoastline) {
      const rz = Math.sin((x / halfW) * 2.2) * depth * 0.08;
      entities.push(
        makeBaseEntity(
          {
            id: `bridge-${xi}-${spec.seed}`,
            name: `River Crossing Bridge ${xi + 1}`,
            type: "Bridge",
            parentId: cityId,
            status: baseStatus,
            creationMethod: "procedural",
            crs,
            geometry: {
              kind: "LineString",
              coordinates: [
                [x, 2.2, rz - 30],
                [x, 2.8, rz],
                [x, 2.2, rz + 30],
              ],
            },
            provenance: synthProv,
            properties: { spanM: 60, widthM: roadW + 4, pedestrianDeck: true },
          },
          now
        )
      );
    }
  });

  // Intersections
  let interIdx = 0;
  for (let xi = 0; xi < xLines.length; xi++) {
    for (let zi = 0; zi < zLines.length; zi++) {
      const x = xLines[xi];
      const z = zLines[zi];
      if (hasRiver && Math.abs(z - Math.sin((x / halfW) * 2.2) * depth * 0.08) < 26) continue;
      interIdx += 1;
      entities.push(
        makeBaseEntity(
          {
            id: `int-${interIdx}-${spec.seed}`,
            name: `Junction ${interIdx}`,
            type: "Intersection",
            parentId: cityId,
            status: baseStatus,
            creationMethod: "procedural",
            crs,
            geometry: { kind: "Point", coordinates: [x, sampleElevation(x, z) + 0.14, z] },
            provenance: synthProv,
            properties: { signalized: xi === centerXIdx || zi === centerZIdx, raisedCrosswalk: true },
          },
          now
        )
      );
    }
  }

  // Transit Route & Stops along central arterial
  const transitMode = spec.mobility.transitMode ?? "brt";
  if (transitMode !== "none") {
    const tz = zLines[centerZIdx];
    entities.push(
      makeBaseEntity(
        {
          id: `transit-route-1-${spec.seed}`,
          name: `${transitMode.toUpperCase()} Spine Corridor`,
          type: "TransitRoute",
          parentId: cityId,
          status: baseStatus,
          creationMethod: "procedural",
          crs,
          geometry: {
            kind: "LineString",
            coordinates: xLines.map((x) => [x, Math.max(sampleElevation(x, tz), 0.3) + 0.35, tz]),
          },
          provenance: synthProv,
          properties: { mode: transitMode, headwayMin: 6, electrified: true },
        },
        now
      )
    );
    xLines.forEach((x, idx) => {
      if (idx % 2 === 0 || idx === centerXIdx) {
        entities.push(
          makeBaseEntity(
            {
              id: `transit-stop-${idx}-${spec.seed}`,
              name: `${transitMode.toUpperCase()} Station ${idx + 1}`,
              type: "TransitStop",
              parentId: `transit-route-1-${spec.seed}`,
              status: baseStatus,
              creationMethod: "procedural",
              crs,
              geometry: { kind: "Point", coordinates: [x, Math.max(sampleElevation(x, tz), 0.3) + 0.5, tz - 6] },
              provenance: synthProv,
              properties: { mode: transitMode, shelter: true, universalAccess: true },
            },
            now
          )
        );
      }
    });
  }

  logStage("2. Urban Framework", 28, [
    `Created 3 districts, ${xLines.length + zLines.length} roads, ${interIdx} intersections, and ${transitMode.toUpperCase()} transit spine.`,
  ]);

  // ─────────────────────────────────────────────
  // STAGE 3, 4, 5, 6: BLOCKS/PARCELS, MASSING, ARCHITECTURE, LANDSCAPE
  // ─────────────────────────────────────────────
  const maxHeight = spec.urbanForm.maxBuildingHeightM ?? 42;
  const frontSetback = spec.urbanForm.frontSetbackM ?? 4;
  const sideSetback = spec.urbanForm.sideSetbackM ?? 3;
  const facadeStyle: FacadeStyle = spec.aesthetics.facadePalette;
  const roofStrategy: RoofType = spec.aesthetics.roofStrategy;

  let parcelCount = 0;
  let buildingCount = 0;
  let parkCount = 0;
  let healthcarePlaced = false;
  let educationPlaced = false;
  let emergencyPlaced = false;

  for (let xi = 0; xi < xLines.length - 1; xi++) {
    for (let zi = 0; zi < zLines.length - 1; zi++) {
      const bx0 = xLines[xi];
      const bx1 = xLines[xi + 1];
      const bz0 = zLines[zi];
      const bz1 = zLines[zi + 1];
      const bcx = (bx0 + bx1) / 2;
      const bcz = (bz0 + bz1) / 2;
      const bw = bx1 - bx0 - arterialW * 0.72;
      const bd = bz1 - bz0 - collectorW * 0.85;
      if (bw < 28 || bd < 26) continue;

      // Skip water overlap
      const inWater = waterZones.some(
        (wz) =>
          bcx + bw * 0.45 > wz.minX &&
          bcx - bw * 0.45 < wz.maxX &&
          bcz + bd * 0.45 > wz.minZ &&
          bcz - bd * 0.45 < wz.maxZ
      );
      if (inWater) {
        // Turn river edge buffers into riparian green parks
        if (hasRiver && Math.abs(bcz) < 110) {
          parkCount += 1;
          const elev = Math.max(0.15, sampleElevation(bcx, bcz));
          entities.push(
            makeBaseEntity(
              {
                id: `park-rip-${parkCount}-${spec.seed}`,
                name: `Riparian Park ${parkCount}`,
                type: "GreenSpace",
                parentId: cityId,
                status: baseStatus,
                creationMethod: "procedural",
                crs,
                geometry: { kind: "Polygon", coordinates: makeRect(bcx, bcz, bw * 0.8, bd * 0.5), elevation: elev, height: 0.25 },
                provenance: synthProv,
                properties: { parkType: "riparian_bioswale", canopyPct: 55, treeCount: 18 },
              },
              now
            )
          );
        }
        continue;
      }

      const parentDistrict =
        bcz < -halfD * 0.22 ? districts[0].id : bcz > halfD * 0.22 ? districts[2].id : districts[1].id;

      // Reserve central & periodic blocks as GreenSpace / Public Plaza
      const isCentralPark = xi === Math.floor((xLines.length - 1) / 2) && zi === Math.floor((zLines.length - 1) / 2);
      const isPocketPark = !isCentralPark && (xi + zi * 2) % 5 === 2;
      if (isCentralPark || isPocketPark) {
        parkCount += 1;
        const elev = sampleElevation(bcx, bcz);
        const coords = makeRect(bcx, bcz, bw, bd);
        entities.push(
          makeBaseEntity(
            {
              id: `park-${parkCount}-${spec.seed}`,
              name: isCentralPark ? "Central Ecological Commons" : `Neighbourhood Pocket Park ${parkCount}`,
              type: "GreenSpace",
              parentId: parentDistrict,
              status: baseStatus,
              creationMethod: "procedural",
              crs,
              geometry: { kind: "Polygon", coordinates: coords, elevation: elev, height: 0.3 },
              provenance: synthProv,
              properties: {
                parkType: isCentralPark ? "central_park" : "pocket_plaza",
                areaM2: Number(polygonAreaM2(coords).toFixed(0)),
                canopyPct: isCentralPark ? 62 : 44,
                treeCount: isCentralPark ? 42 : 16,
                seatingAndLighting: true,
              },
            },
            now
          )
        );
        continue;
      }

      // Civic / healthcare / education / emergency anchor blocks
      if (!healthcarePlaced && xi === 0 && zi === 0) {
        healthcarePlaced = true;
        const elev = sampleElevation(bcx, bcz);
        entities.push(
          makeBaseEntity(
            {
              id: `health-1-${spec.seed}`,
              name: "District Primary Healthcare & Clinic",
              type: "HealthcareFacility",
              parentId: parentDistrict,
              status: baseStatus,
              creationMethod: "procedural",
              crs,
              geometry: { kind: "Polygon", coordinates: makeRect(bcx, bcz, bw * 0.68, bd * 0.64), elevation: elev, height: 15 },
              provenance: synthProv,
              properties: { landUse: "institutional", floors: 4, heightM: 15, beds: 80, colorHex: "#e6edf3", roofType: "flat_solar", shadingDevices: true },
            },
            now
          )
        );
        continue;
      }

      if (!educationPlaced && xi === xLines.length - 2 && zi === zLines.length - 2) {
        educationPlaced = true;
        const elev = sampleElevation(bcx, bcz);
        entities.push(
          makeBaseEntity(
            {
              id: `edu-1-${spec.seed}`,
              name: "Community School & Vocational Campus",
              type: "EducationFacility",
              parentId: parentDistrict,
              status: baseStatus,
              creationMethod: "procedural",
              crs,
              geometry: { kind: "Polygon", coordinates: makeRect(bcx, bcz, bw * 0.72, bd * 0.66), elevation: elev, height: 14 },
              provenance: synthProv,
              properties: { landUse: "institutional", floors: 4, heightM: 14, studentCapacity: 1200, colorHex: "#d9c9a8", roofType: "flat_green", shadingDevices: true },
            },
            now
          )
        );
        continue;
      }

      if (!emergencyPlaced && xi === 0 && zi === zLines.length - 2) {
        emergencyPlaced = true;
        const elev = sampleElevation(bcx, bcz);
        entities.push(
          makeBaseEntity(
            {
              id: `emrg-1-${spec.seed}`,
              name: "Fire & Emergency Response Hub",
              type: "EmergencyFacility",
              parentId: parentDistrict,
              status: baseStatus,
              creationMethod: "procedural",
              crs,
              geometry: { kind: "Polygon", coordinates: makeRect(bcx, bcz, bw * 0.56, bd * 0.56), elevation: elev, height: 11 },
              provenance: synthProv,
              properties: { landUse: "civic", floors: 3, heightM: 11, bayCount: 4, responseRadiusM: 1800, colorHex: "#d1625b", roofType: "flat_solar", shadingDevices: true },
            },
            now
          )
        );
        continue;
      }

      // Subdivide block into 2–4 parcels with buildings
      const subCols = bw > 66 ? 2 : 1;
      const subRows = bd > 50 ? 2 : 1;
      const pw = bw / subCols;
      const pd = bd / subRows;

      for (let sc = 0; sc < subCols; sc++) {
        for (let sr = 0; sr < subRows; sr++) {
          parcelCount += 1;
          const pcx = bcx - bw / 2 + pw * (sc + 0.5);
          const pcz = bcz - bd / 2 + pd * (sr + 0.5);
          const parcelCoords = makeRect(pcx, pcz, pw - 1.5, pd - 1.5);
          const elev = sampleElevation(pcx, pcz);

          const distFromCenter = Math.hypot(pcx / halfW, pcz / halfD);
          const landUse: LandUse =
            Math.abs(pcz - zLines[centerZIdx]) < blockDep * 0.85
              ? rng() < 0.45
                ? "commercial"
                : "mixed_use"
              : distFromCenter < 0.65
                ? rng() < ((spec.urbanForm.mixedUseSharePct ?? 35) / 100)
                  ? "mixed_use"
                  : "residential"
                : rng() < 0.1
                  ? "civic"
                  : "residential";

          const parcelId = `parcel-${parcelCount}-${spec.seed}`;
          entities.push(
            makeBaseEntity(
              {
                id: parcelId,
                name: `Parcel ${parcelCount}`,
                type: "Parcel",
                parentId: parentDistrict,
                status: baseStatus,
                creationMethod: "procedural",
                crs,
                geometry: { kind: "Polygon", coordinates: parcelCoords, elevation: elev },
                provenance: synthProv,
                properties: {
                  landUse,
                  areaM2: Number(polygonAreaM2(parcelCoords).toFixed(0)),
                  frontSetbackM: frontSetback,
                  sideSetbackM: sideSetback,
                },
              },
              now
            )
          );

          // Building footprint inside setbacks
          const bldW = Math.max(10, pw - sideSetback * 2 - range(rng, 2, 6));
          const bldD = Math.max(10, pd - frontSetback * 2 - range(rng, 2, 6));
          const skylineBoost =
            spec.urbanForm.skylineProfile === "corridor_high_rise"
              ? Math.max(0.5, 1.3 - Math.abs(pcz - zLines[centerZIdx]) / halfD)
              : spec.urbanForm.skylineProfile === "low_rise"
                ? 0.42
                : Math.max(0.45, 1.05 - distFromCenter * 0.45);

          const rawFloors = Math.round(
            Math.max(
              2,
              Math.min(
                Math.floor(maxHeight / FLOOR_HEIGHT_M),
                range(rng, 3, 9) * skylineBoost * ((spec.urbanForm.targetFAR ?? 2.4) / 2.2)
              )
            )
          );
          const heightM = Number((rawFloors * FLOOR_HEIGHT_M).toFixed(1));
          const bldCoords = makeRect(pcx, pcz, bldW, bldD);
          const fpArea = polygonAreaM2(bldCoords);

          buildingCount += 1;
          const bldRoof: RoofType =
            roofStrategy === "stepped" && rawFloors >= 6
              ? "stepped"
              : pick(rng, [roofStrategy, "flat_solar", "flat_green"] as const);

          entities.push(
            makeBaseEntity(
              {
                id: `bld-${buildingCount}-${spec.seed}`,
                name: `${landUse.replace("_", " ").replace(/\b\w/g, (m) => m.toUpperCase())} B${buildingCount}`,
                type: "Building",
                parentId: parcelId,
                status: baseStatus,
                creationMethod: "procedural",
                crs,
                geometry: { kind: "Polygon", coordinates: bldCoords, elevation: elev, height: heightM },
                provenance: synthProv,
                inputParameters: {
                  parcelWidthM: Number(pw.toFixed(1)),
                  parcelDepthM: Number(pd.toFixed(1)),
                  frontSetbackM: frontSetback,
                  sideSetbackM: sideSetback,
                  targetFAR: spec.urbanForm.targetFAR ?? 2.4,
                },
                properties: {
                  landUse,
                  floors: rawFloors,
                  heightM,
                  footprintAreaM2: Number(fpArea.toFixed(0)),
                  gfaM2: Number((fpArea * rawFloors).toFixed(0)),
                  facadeStyle,
                  roofType: bldRoof,
                  windowToWallRatio: landUse === "commercial" ? 0.48 : 0.32,
                  shadingDevices: spec.aesthetics.shadingDevices,
                  balconies: landUse === "residential" || landUse === "mixed_use",
                  activeFrontage: landUse === "mixed_use" || landUse === "commercial",
                  colorHex: buildFacadeColor(facadeStyle, landUse),
                },
              },
              now
            )
          );
        }
      }
    }
  }

  // Real-world imported OSM buildings/roads (clearly tagged Imported + Existing!)
  if (isRealWorld && realWorldSnapshot?.osmFeatures) {
    const osmProv: ProvenanceRecord = {
      sourceName: "OpenStreetMap Overpass API",
      sourceUrl: "https://overpass-api.de/api/interpreter",
      organization: "OpenStreetMap Contributors",
      collectedAt: realWorldSnapshot.retrievedAt,
      coverage: `${realWorldSnapshot.osmCounts?.buildings ?? 0} buildings, ${realWorldSnapshot.osmCounts?.roads ?? 0} roads fetched`,
      license: "ODbL 1.0",
      format: "Overpass JSON",
      crs: "EPSG:4326 → local tangent meters",
      quality: "verified",
      confidence: 0.9,
      processingHistory: ["Bounded Overpass query", "Projected to local metric frame around site origin"],
    };

    for (const ob of realWorldSnapshot.osmFeatures.buildings.slice(0, 60)) {
      if (ob.coords.length < 3) continue;
      const levels = ob.levels ?? 2;
      const elev = sampleElevation(ob.coords[0][0], ob.coords[0][1]);
      entities.push(
        makeBaseEntity(
          {
            id: `osm-bld-${ob.id}`,
            name: ob.name || `Existing OSM Building ${ob.id}`,
            type: "Building",
            parentId: cityId,
            status: "Existing",
            creationMethod: "imported",
            crs,
            geometry: { kind: "Polygon", coordinates: ob.coords, elevation: elev, height: levels * 3.2 },
            provenance: osmProv,
            properties: {
              landUse: "mixed_use",
              floors: levels,
              heightM: Number((levels * 3.2).toFixed(1)),
              footprintAreaM2: Number(polygonAreaM2(ob.coords).toFixed(0)),
              gfaM2: Number((polygonAreaM2(ob.coords) * levels).toFixed(0)),
              facadeStyle: "concrete_civic",
              roofType: "pitched",
              colorHex: "#6f7d8c",
              osmId: ob.id,
            },
          },
          now
        )
      );
      buildingCount += 1;
    }
  }

  logStage("3. Blocks & Parcels", 44, [`Subdivided ${parcelCount} buildable parcels with setbacks.`]);
  logStage("4. Building Massing", 58, [`Generated ${buildingCount} building volumes.`]);
  logStage("5. Architecture", 70, [`Applied ${facadeStyle} façade system, ${roofStrategy} roofs, and shading flag=${spec.aesthetics.shadingDevices}.`]);
  logStage("6. Landscape & Public Realm", 80, [`Allocated ${parkCount} parks/plazas and riparian buffers.`]);

  // ─────────────────────────────────────────────
  // STAGE 7: INFRASTRUCTURE (Waste, Water, Sewer, Drainage, Energy, Public Facility)
  // ─────────────────────────────────────────────
  const infraX = halfW * 0.78;
  const infraZ = -halfD * 0.72;
  entities.push(
    makeBaseEntity(
      {
        id: `waste-mrf-${spec.seed}`,
        name: "Material Recovery & Composting Hub",
        type: "WasteFacility",
        parentId: cityId,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: { kind: "Polygon", coordinates: makeRect(infraX, infraZ, 44, 34), elevation: sampleElevation(infraX, infraZ), height: 9 },
        provenance: synthProv,
        properties: {
          facilityType: "mrf_compost_biomethanation",
          mrfDesignCapacityTpd: spec.infrastructure.mrfCapacityTpd ?? 8,
          compostDesignCapacityTpd: spec.infrastructure.compostCapacityTpd ?? 5,
          biomethanationDesignCapacityTpd: spec.infrastructure.biomethanationCapacityTpd ?? 4,
          colorHex: "#d97706",
        },
      },
      now
    )
  );

  entities.push(
    makeBaseEntity(
      {
        id: `waste-route-${spec.seed}`,
        name: "Primary Waste Collection Loop",
        type: "WasteCollectionRoute",
        parentId: `waste-mrf-${spec.seed}`,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: {
          kind: "LineString",
          coordinates: [
            [infraX, 0.5, infraZ],
            [xLines[0], 0.5, zLines[0]],
            [xLines[0], 0.5, zLines[zLines.length - 1]],
            [xLines[xLines.length - 1], 0.5, zLines[zLines.length - 1]],
            [infraX, 0.5, infraZ],
          ],
        },
        provenance: synthProv,
        properties: { segregatedStreams: ["wet_organic", "dry_recyclable", "inert_residual"], frequencyPerWeek: 7 },
      },
      now
    )
  );

  entities.push(
    makeBaseEntity(
      {
        id: `energy-hub-${spec.seed}`,
        name: "Solar Microgrid & Battery Substation",
        type: "EnergyFacility",
        parentId: cityId,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: { kind: "Polygon", coordinates: makeRect(infraX - 60, infraZ, 34, 28), elevation: sampleElevation(infraX - 60, infraZ), height: 6 },
        provenance: synthProv,
        properties: { storageMwh: 18, peakSolarMw: 4.2, evFastChargers: 16, colorHex: "#0284c7" },
      },
      now
    )
  );

  entities.push(
    makeBaseEntity(
      {
        id: `water-net-${spec.seed}`,
        name: "Potable Water Distribution Trunk",
        type: "WaterNetwork",
        parentId: cityId,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: {
          kind: "LineString",
          coordinates: xLines.map((x) => [x, -1.2, zLines[centerZIdx]]),
        },
        provenance: synthProv,
        properties: { pipeDiameterMm: 450, pressureBar: 3.5, assumedLossPct: 12 },
      },
      now
    )
  );

  entities.push(
    makeBaseEntity(
      {
        id: `sewer-net-${spec.seed}`,
        name: "Sanitary Sewer Collector & STP Link",
        type: "SewerNetwork",
        parentId: cityId,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: {
          kind: "LineString",
          coordinates: zLines.map((z) => [xLines[centerXIdx], -2.0, z]),
        },
        provenance: synthProv,
        properties: { stpCapacityMLD: spec.infrastructure.stpCapacityMLD ?? 2.4, coverageTargetPct: spec.infrastructure.sewerCoverageTargetPct ?? 96 },
      },
      now
    )
  );

  entities.push(
    makeBaseEntity(
      {
        id: `drain-net-${spec.seed}`,
        name: "Stormwater Bioswale Drainage Spine",
        type: "DrainageNetwork",
        parentId: cityId,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: {
          kind: "LineString",
          coordinates: xLines.map((x) => [x, -0.6, zLines[0] + 4]),
        },
        provenance: synthProv,
        properties: { designReturnPeriodYears: 25, natureBasedBioswales: true },
      },
      now
    )
  );

  entities.push(
    makeBaseEntity(
      {
        id: `pub-civic-${spec.seed}`,
        name: "Civic Library & Town Hall Plaza",
        type: "PublicFacility",
        parentId: districts[1].id,
        status: baseStatus,
        creationMethod: "procedural",
        crs,
        geometry: { kind: "Polygon", coordinates: makeRect(0, -halfD * 0.28, 36, 26), elevation: sampleElevation(0, -halfD * 0.28), height: 12 },
        provenance: synthProv,
        properties: { landUse: "civic", floors: 3, heightM: 12, universalAccess: true, colorHex: "#e5dec9" },
      },
      now
    )
  );

  logStage("7. Infrastructure Networks", 88, [
    "Placed Waste MRF/Compost hub, Waste Collection Loop, Solar Substation, Water/Sewer/Drainage trunks, and Civic Hall.",
  ]);

  // ─────────────────────────────────────────────
  // STAGE 8: QUALITY CHECKS
  // ─────────────────────────────────────────────
  const { report: valReport, updatedEntities } = validateCityEntities(entities);
  logStage("8. Quality Checks", 95, [
    `Validated ${valReport.totalEntities} entities: ${valReport.validCount} valid, ${valReport.warningCount} warnings, ${valReport.errorCount} errors.`,
  ]);

  // ─────────────────────────────────────────────
  // STAGE 9: PERSISTENCE & INITIAL SIMULATION
  // ─────────────────────────────────────────────
  const simulation = runFullSimulation({
    projectId,
    scenarioId,
    cityVersion: 1,
    spec,
    entities: updatedEntities,
    realWorldSnapshot,
  });

  const buildingsOnly = updatedEntities.filter((e) => e.type === "Building");
  const totalGfaM2 = buildingsOnly.reduce((sum, b) => sum + Number(b.properties.gfaM2 ?? 0), 0);
  const parkAreaM2 = updatedEntities
    .filter((e) => e.type === "GreenSpace")
    .reduce((sum, p) => sum + Number(p.properties.areaM2 ?? 0), 0);

  logStage("9. Persist Canonical Model", 100, [
    `Committed CityVersion v1 with ${updatedEntities.length} canonical entities and transparent simulation snapshot.`,
  ]);

  return {
    schemaVersion: "1.0.0",
    id: projectId,
    name: spec.projectName,
    description: spec.description,
    mode: spec.mode,
    scale: spec.scale,
    ownerId: "local-workspace-user",
    persistenceMode: "local_browser",
    activeScenarioId: scenarioId,
    createdAt: now,
    updatedAt: now,
    spec,
    realWorldSnapshot: realWorldSnapshot ?? null,
    assumptions: [],
    entities: updatedEntities,
    materials: DEFAULT_MATERIALS,
    scenarios: [
      {
        id: scenarioId,
        name: "Baseline Scenario",
        description: "Initial generated city state from reviewed specification.",
        createdAt: now,
        spec,
        simulation,
      },
    ],
    simulation,
    jobs,
    versions: [
      {
        id: `ver-${spec.seed}-1`,
        versionNumber: 1,
        label: "v1 — Initial Generation",
        summary: `${buildingsOnly.length} buildings, ${parkCount} parks, ${valReport.warningCount} warnings`,
        createdAt: now,
        entityCount: updatedEntities.length,
        buildingCount: buildingsOnly.length,
        parkAreaM2,
        totalGfaM2,
        scenarioId,
        entitiesSnapshot: updatedEntities,
      },
    ],
    auditLog: [
      {
        id: `aud-${Date.now()}`,
        timestamp: now,
        actor: "local-workspace-user",
        action: "city.generated",
        detail: `Generated ${spec.mode} project "${spec.projectName}" (${updatedEntities.length} entities, seed ${spec.seed}).`,
      },
    ],
  };
}

/**
 * Single-object regeneration: updates ONLY the targeted entity's architectural/massing
 * properties while preserving its stable ID, parent relationship, and surrounding neighbourhood.
 */
export function regenerateSingleEntity(entity: CityEntity, seedOffset = 1): CityEntity {
  const rng = createRng(
    entity.generationVersion * 1009 + seedOffset * 73 + entity.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0)
  );
  const now = new Date().toISOString();

  if (entity.type === "Building" && entity.geometry.kind === "Polygon") {
    const oldFloors = Number(entity.properties.floors ?? 4);
    const deltaFloors = pick(rng, [-2, -1, 1, 2, 3] as const);
    const newFloors = Math.max(2, Math.min(20, oldFloors + deltaFloors));
    const newHeight = Number((newFloors * FLOOR_HEIGHT_M).toFixed(1));
    const fpArea = polygonAreaM2(entity.geometry.coordinates);
    const newFacade = pick(rng, [
      "modern_timber",
      "terracotta_brise_soleil",
      "limestone_grid",
      "glazed_louvre",
      "concrete_civic",
    ] as const);
    const newRoof = pick(rng, ["flat_solar", "flat_green", "stepped", "courtyard"] as const);
    const landUse = (entity.properties.landUse as LandUse) || "mixed_use";

    return {
      ...entity,
      status: "Proposed",
      creationMethod: "procedural",
      generationVersion: entity.generationVersion + 1,
      geometry: { ...entity.geometry, height: newHeight },
      properties: {
        ...entity.properties,
        floors: newFloors,
        heightM: newHeight,
        gfaM2: Number((fpArea * newFloors).toFixed(0)),
        facadeStyle: newFacade,
        roofType: newRoof,
        colorHex: buildFacadeColor(newFacade, landUse),
        shadingDevices: rng() > 0.2,
      },
      provenance: {
        ...entity.provenance,
        processingHistory: [
          ...entity.provenance.processingHistory,
          `Single-object regeneration v${entity.generationVersion + 1} (${newFloors} floors, ${newFacade})`,
        ],
      },
      updatedAt: now,
    };
  }

  return {
    ...entity,
    status: "Proposed",
    generationVersion: entity.generationVersion + 1,
    properties: {
      ...entity.properties,
      canopyPct: entity.type === "GreenSpace" ? Math.round(range(rng, 45, 78)) : entity.properties.canopyPct,
      treeCount: entity.type === "GreenSpace" ? Math.round(range(rng, 18, 52)) : entity.properties.treeCount,
    },
    updatedAt: now,
  };
}
