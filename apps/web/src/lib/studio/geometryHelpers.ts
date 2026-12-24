import { CityEntity, Point2D, Point3D } from "../city-model/types";

export interface CityBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  center: [number, number, number];
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  radius: number;
}

/**
 * Removes NaN/Infinity points and consecutive duplicate vertices so Three.js
 * ExtrudeGeometry / ShapeGeometry never fails or generates NaN shadow bounds.
 */
export function sanitizePolygonCoords(coords: Point2D[]): Point2D[] {
  const clean: Point2D[] = [];
  for (const pt of coords) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const z = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(x - prev[0], z - prev[1]) > 0.05) {
      clean.push([x, z]);
    }
  }
  // Remove closing duplicate vertex if present
  if (clean.length >= 2) {
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.05) {
      clean.pop();
    }
  }
  return clean;
}

export function sanitizeLineCoords(coords: Point3D[]): Point3D[] {
  const clean: Point3D[] = [];
  for (const pt of coords) {
    if (!Array.isArray(pt) || pt.length < 3) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    const z = Number(pt[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(x - prev[0], y - prev[1], z - prev[2]) > 0.05) {
      clean.push([x, y, z]);
    }
  }
  return clean;
}

/**
 * Bilinearly samples the TerrainGrid elevation at any local (x, z) meter coordinate.
 * Guarantees buildings, parks, and roads ground reliably on sloped terrain.
 */
export function sampleTerrainElevation(
  terrain: CityEntity | undefined,
  x: number,
  z: number
): number {
  if (!terrain || terrain.geometry.kind !== "TerrainGrid") return 0;
  const { width, depth, cols, rows, elevations } = terrain.geometry;
  if (cols < 2 || rows < 2 || elevations.length < cols * rows || width <= 0 || depth <= 0) {
    return 0;
  }
  const u = Math.max(0, Math.min(1, (x + width / 2) / width));
  const v = Math.max(0, Math.min(1, (z + depth / 2) / depth));
  const fx = u * (cols - 1);
  const fz = v * (rows - 1);
  const c0 = Math.floor(fx);
  const r0 = Math.floor(fz);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);
  const tx = fx - c0;
  const tz = fz - r0;

  const h00 = Number.isFinite(elevations[r0 * cols + c0]) ? elevations[r0 * cols + c0] : 0;
  const h10 = Number.isFinite(elevations[r0 * cols + c1]) ? elevations[r0 * cols + c1] : 0;
  const h01 = Number.isFinite(elevations[r1 * cols + c0]) ? elevations[r1 * cols + c0] : 0;
  const h11 = Number.isFinite(elevations[r1 * cols + c1]) ? elevations[r1 * cols + c1] : 0;

  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * tz;
}

/**
 * Computes a finite, guaranteed non-zero world bounding box across all entities.
 * Used for dynamic Fit City camera framing, OrbitControls limits, and diagnostics.
 */
export function computeCityBounds(entities: CityEntity[]): CityBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const expand = (x: number, y: number, z: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  };

  for (const e of entities) {
    const g = e.geometry;
    if (g.kind === "TerrainGrid") {
      expand(-g.width / 2, 0, -g.depth / 2);
      expand(g.width / 2, 0, g.depth / 2);
      for (const el of g.elevations) {
        if (Number.isFinite(el)) expand(0, el, 0);
      }
    } else if (g.kind === "Polygon") {
      const yBase = Number.isFinite(g.elevation) ? (g.elevation ?? 0) : 0;
      const h = Number.isFinite(Number(e.properties.heightM ?? g.height ?? 0))
        ? Number(e.properties.heightM ?? g.height ?? 0)
        : 0;
      for (const [x, z] of g.coordinates) {
        expand(x, yBase, z);
        if (h > 0) expand(x, yBase + h, z);
      }
    } else if (g.kind === "LineString") {
      for (const [x, y, z] of g.coordinates) expand(x, y, z);
    } else if (g.kind === "Point") {
      expand(g.coordinates[0], g.coordinates[1], g.coordinates[2]);
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      minX: -200, maxX: 200, minY: 0, maxY: 40, minZ: -200, maxZ: 200,
      center: [0, 8, 0], sizeX: 400, sizeY: 40, sizeZ: 400, radius: 280,
    };
  }

  const sizeX = Math.max(40, maxX - minX);
  const sizeY = Math.max(12, maxY - minY);
  const sizeZ = Math.max(40, maxZ - minZ);
  const center: [number, number, number] = [
    (minX + maxX) / 2,
    (minY + maxY) / 2,
    (minZ + maxZ) / 2,
  ];
  const radius = Math.max(80, Math.hypot(sizeX, sizeZ) * 0.55);

  return { minX, maxX, minY, maxY, minZ, maxZ, center, sizeX, sizeY, sizeZ, radius };
}

export function getEntityCenter(entity: CityEntity): [number, number, number] | null {
  const g = entity.geometry;
  if (g.kind === "Point") {
    return [g.coordinates[0], g.coordinates[1], g.coordinates[2]];
  }
  if (g.kind === "Polygon") {
    const pts = sanitizePolygonCoords(g.coordinates);
    if (pts.length === 0) return null;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const yBase = Number.isFinite(g.elevation) ? (g.elevation ?? 0) : 0;
    const h = Number(entity.properties.heightM ?? g.height ?? 0);
    return [cx, yBase + (Number.isFinite(h) ? h * 0.4 : 0), cz];
  }
  if (g.kind === "LineString") {
    const pts = sanitizeLineCoords(g.coordinates);
    if (pts.length === 0) return null;
    const mid = pts[Math.floor(pts.length / 2)];
    return [mid[0], mid[1], mid[2]];
  }
  return [0, 0, 0];
}
