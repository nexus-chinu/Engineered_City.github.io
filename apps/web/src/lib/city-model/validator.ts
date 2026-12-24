import { CityEntity, Point2D } from "./types";

export interface ValidationIssue {
  entityId: string;
  entityName: string;
  level: "warning" | "error";
  code: string;
  message: string;
}

export interface ValidationReport {
  checkedAt: string;
  totalEntities: number;
  validCount: number;
  warningCount: number;
  errorCount: number;
  issues: ValidationIssue[];
}

function getBBox(coords: Point2D[]): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of coords) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

function boxesOverlap(
  a: { minX: number; maxX: number; minZ: number; maxZ: number },
  b: { minX: number; maxX: number; minZ: number; maxZ: number },
  tolerance = 0.25
): boolean {
  return (
    a.minX + tolerance < b.maxX &&
    a.maxX - tolerance > b.minX &&
    a.minZ + tolerance < b.maxZ &&
    a.maxZ - tolerance > b.minZ
  );
}

export function polygonAreaM2(coords: Point2D[]): number {
  if (coords.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < coords.length; i++) {
    const [x1, z1] = coords[i];
    const [x2, z2] = coords[(i + 1) % coords.length];
    sum += x1 * z2 - x2 * z1;
  }
  return Math.abs(sum) / 2;
}

function distToRoad(point: Point2D, roads: CityEntity[]): number {
  let best = Infinity;
  for (const r of roads) {
    if (r.geometry.kind !== "LineString") continue;
    const pts = r.geometry.coordinates;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, , az] = pts[i];
      const [bx, , bz] = pts[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((point[0] - ax) * dx + (point[1] - az) * dz) / lenSq));
      const px = ax + t * dx;
      const pz = az + t * dz;
      const d = Math.hypot(point[0] - px, point[1] - pz);
      if (d < best) best = d;
    }
  }
  return best;
}

export function validateCityEntities(entities: CityEntity[]): {
  report: ValidationReport;
  updatedEntities: CityEntity[];
} {
  const issues: ValidationIssue[] = [];
  const entityIssues = new Map<string, { status: "valid" | "warning" | "error"; messages: string[] }>();

  for (const e of entities) {
    entityIssues.set(e.id, { status: "valid", messages: [] });
  }

  const pushIssue = (entity: CityEntity, level: "warning" | "error", code: string, message: string) => {
    issues.push({ entityId: entity.id, entityName: entity.name, level, code, message });
    const entry = entityIssues.get(entity.id);
    if (!entry) return;
    entry.messages.push(`[${code}] ${message}`);
    if (level === "error" || entry.status === "valid") {
      entry.status = level;
    }
  };

  const cityEntity = entities.find((e) => e.type === "City");
  const baseCrsCode = cityEntity?.crs.code ?? entities[0]?.crs.code;

  const buildings = entities.filter((e) => e.type === "Building");
  const roads = entities.filter((e) => e.type === "Road");
  const waterBodies = entities.filter((e) => e.type === "WaterBody");
  const healthcare = entities.filter((e) => e.type === "HealthcareFacility");
  const education = entities.filter((e) => e.type === "EducationFacility");
  const emergency = entities.filter((e) => e.type === "EmergencyFacility");
  const parks = entities.filter((e) => e.type === "GreenSpace");

  const buildingBoxes = buildings.map((b) => ({
    entity: b,
    bbox: b.geometry.kind === "Polygon" ? getBBox(b.geometry.coordinates) : null,
  }));

  const waterBoxes = waterBodies.map((w) => ({
    entity: w,
    bbox: w.geometry.kind === "Polygon" ? getBBox(w.geometry.coordinates) : null,
  }));

  // 1. CRS, geometry validity, ID uniqueness
  const seenIds = new Set<string>();
  for (const e of entities) {
    if (seenIds.has(e.id)) {
      pushIssue(e, "error", "DUPLICATE_ID", `Duplicate entity ID detected: ${e.id}`);
    }
    seenIds.add(e.id);

    if (baseCrsCode && e.crs.code !== baseCrsCode) {
      pushIssue(e, "error", "CRS_MISMATCH", `CRS ${e.crs.code} differs from city baseline ${baseCrsCode}`);
    }

    if (e.geometry.kind === "Polygon" && e.geometry.coordinates.length < 3) {
      pushIssue(e, "error", "GEOM_INVALID", "Polygon requires at least 3 vertices.");
    }
    if (e.geometry.kind === "LineString" && e.geometry.coordinates.length < 2) {
      pushIssue(e, "error", "GEOM_INVALID", "LineString requires at least 2 vertices.");
    }
    if (e.type === "Building" && e.geometry.kind === "Polygon") {
      const area = polygonAreaM2(e.geometry.coordinates);
      if (area < 16) {
        pushIssue(e, "warning", "SMALL_FOOTPRINT", `Footprint area (${area.toFixed(1)} m²) is below typical urban minimum.`);
      }
      const height = Number(e.properties.heightM ?? e.geometry.height ?? 0);
      if (height <= 0) {
        pushIssue(e, "error", "INVALID_HEIGHT", "Building height must be greater than 0 m.");
      }
      const elev = e.geometry.elevation;
      if (typeof elev === "number" && Number.isNaN(elev)) {
        pushIssue(e, "error", "TERRAIN_NAN", "Terrain elevation placement is NaN.");
      }
    }
  }

  // 2. Overlap checks between buildings (bounded O(n^2) — fast for <= 600 buildings)
  for (let i = 0; i < buildingBoxes.length; i++) {
    const a = buildingBoxes[i];
    if (!a.bbox) continue;
    for (let j = i + 1; j < buildingBoxes.length; j++) {
      const b = buildingBoxes[j];
      if (!b.bbox) continue;
      if (boxesOverlap(a.bbox, b.bbox, 0.5)) {
        pushIssue(a.entity, "warning", "BUILDING_OVERLAP", `Footprint overlaps with ${b.entity.name}.`);
      }
    }
    for (const w of waterBoxes) {
      if (w.bbox && boxesOverlap(a.bbox, w.bbox, 1.0)) {
        pushIssue(a.entity, "warning", "WATER_ENCROACHMENT", `Footprint encroaches on ${w.entity.name}.`);
      }
    }
    if (roads.length > 0 && a.entity.geometry.kind === "Polygon") {
      const center: Point2D = [
        (a.bbox.minX + a.bbox.maxX) / 2,
        (a.bbox.minZ + a.bbox.maxZ) / 2,
      ];
      const d = distToRoad(center, roads);
      if (d > 85) {
        pushIssue(a.entity, "warning", "ROAD_ACCESS", `Building is ${d.toFixed(0)} m from nearest road centerline.`);
      }
    }
  }

  // 3. Service coverage warnings on City entity
  if (cityEntity) {
    if (healthcare.length === 0) {
      pushIssue(cityEntity, "warning", "COVERAGE_HEALTH", "No HealthcareFacility present inside boundary.");
    }
    if (education.length === 0) {
      pushIssue(cityEntity, "warning", "COVERAGE_EDU", "No EducationFacility present inside boundary.");
    }
    if (emergency.length === 0) {
      pushIssue(cityEntity, "warning", "COVERAGE_EMERGENCY", "No EmergencyFacility present inside boundary.");
    }
    if (parks.length === 0) {
      pushIssue(cityEntity, "warning", "COVERAGE_GREEN", "No GreenSpace present inside boundary.");
    }
  }

  const updatedEntities = entities.map((e) => {
    const res = entityIssues.get(e.id) ?? { status: "valid" as const, messages: [] };
    return {
      ...e,
      validationState: {
        status: res.status,
        messages: res.messages,
      },
    };
  });

  const errorCount = updatedEntities.filter((e) => e.validationState.status === "error").length;
  const warningCount = updatedEntities.filter((e) => e.validationState.status === "warning").length;

  return {
    report: {
      checkedAt: new Date().toISOString(),
      totalEntities: entities.length,
      validCount: entities.length - errorCount - warningCount,
      warningCount,
      errorCount,
      issues,
    },
    updatedEntities,
  };
}
