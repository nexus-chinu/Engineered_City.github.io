import { CityEntity, DigitalCityProject, Point2D } from "../city-model/types";

function localMetersToLonLat(x: number, z: number, originLat: number, originLon: number): [number, number] {
  const lat = originLat - z / 111320;
  const lon = originLon + x / (111320 * Math.max(0.1, Math.cos((originLat * Math.PI) / 180)));
  return [Number(lon.toFixed(7)), Number(lat.toFixed(7))];
}

function triggerDownload(content: string | Blob, filename: string, mime: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 1. RFC 7946 GeoJSON FeatureCollection with provenance properties.
 */
export function buildGeoJSON(project: DigitalCityProject): string {
  const city = project.entities.find((e) => e.type === "City");
  const originLat = city?.crs.originLat ?? project.spec.geography.latitude ?? 0;
  const originLon = city?.crs.originLon ?? project.spec.geography.longitude ?? 0;

  const features = project.entities
    .filter((e) => e.geometry.kind !== "TerrainGrid")
    .map((e) => {
      let geometry: Record<string, unknown> | null = null;
      if (e.geometry.kind === "Point") {
        const [x, , z] = e.geometry.coordinates;
        geometry = { type: "Point", coordinates: localMetersToLonLat(x, z, originLat, originLon) };
      } else if (e.geometry.kind === "LineString") {
        geometry = {
          type: "LineString",
          coordinates: e.geometry.coordinates.map(([x, , z]) => localMetersToLonLat(x, z, originLat, originLon)),
        };
      } else if (e.geometry.kind === "Polygon") {
        const ring = e.geometry.coordinates.map(([x, z]) => localMetersToLonLat(x, z, originLat, originLon));
        if (ring.length > 0) ring.push(ring[0]);
        geometry = { type: "Polygon", coordinates: [ring] };
      }
      if (!geometry) return null;
      return {
        type: "Feature",
        id: e.id,
        geometry,
        properties: {
          id: e.id,
          name: e.name,
          entityType: e.type,
          parentId: e.parentId,
          status: e.status,
          creationMethod: e.creationMethod,
          generationVersion: e.generationVersion,
          validationStatus: e.validationState.status,
          sourceName: e.provenance.sourceName,
          license: e.provenance.license,
          quality: e.provenance.quality,
          ...e.properties,
        },
      };
    })
    .filter(Boolean);

  return JSON.stringify(
    {
      type: "FeatureCollection",
      name: project.name,
      metadata: {
        schemaVersion: project.schemaVersion,
        mode: project.mode,
        crsNote: "WGS84 EPSG:4326 projected from local planar tangent frame centered at origin.",
        originLat,
        originLon,
        disclaimer: "Conceptual planning export — verify independently before regulatory or engineering use.",
      },
      features,
    },
    null,
    2
  );
}

/**
 * 2. Valid ASCII AutoCAD DXF (AC1009 / R12 compatible) with semantic urban layers.
 */
export function buildDXF(project: DigitalCityProject): string {
  const lines: string[] = [
    "0", "SECTION",
    "2", "HEADER",
    "9", "$ACADVER",
    "1", "AC1009",
    "0", "ENDSEC",
    "0", "SECTION",
    "2", "ENTITIES",
  ];

  const layerFor = (e: CityEntity): string => {
    if (e.type === "WaterBody") return "WATER";
    if (e.type === "Road" || e.type === "Bridge") return "ROADS";
    if (e.type === "Footpath") return "FOOTPATHS";
    if (e.type === "GreenSpace") return "PARKS";
    if (e.type === "Building" || e.type === "HealthcareFacility" || e.type === "EducationFacility" || e.type === "EmergencyFacility" || e.type === "PublicFacility") return "BUILDINGS";
    return "INFRASTRUCTURE";
  };

  for (const e of project.entities) {
    const layer = layerFor(e);
    if (e.geometry.kind === "Polygon" && e.geometry.coordinates.length >= 3) {
      const pts: Point2D[] = e.geometry.coordinates;
      const zElev = e.geometry.elevation ?? 0;
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        lines.push(
          "0", "LINE",
          "8", layer,
          "10", x1.toFixed(3),
          "20", (-y1).toFixed(3),
          "30", zElev.toFixed(3),
          "11", x2.toFixed(3),
          "21", (-y2).toFixed(3),
          "31", zElev.toFixed(3)
        );
      }
    } else if (e.geometry.kind === "LineString" && e.geometry.coordinates.length >= 2) {
      const pts = e.geometry.coordinates;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1, y1] = pts[i];
        const [x2, z2, y2] = pts[i + 1];
        lines.push(
          "0", "LINE",
          "8", layer,
          "10", x1.toFixed(3),
          "20", (-y1).toFixed(3),
          "30", z1.toFixed(3),
          "11", x2.toFixed(3),
          "21", (-y2).toFixed(3),
          "31", z2.toFixed(3)
        );
      }
    }
  }

  lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n");
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0.75, 0.75, 0.75];
  return [
    Number((parseInt(clean.slice(0, 2), 16) / 255).toFixed(3)),
    Number((parseInt(clean.slice(2, 4), 16) / 255).toFixed(3)),
    Number((parseInt(clean.slice(4, 6), 16) / 255).toFixed(3)),
  ];
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * 3. Valid glTF 2.0 embedded-buffer export (.gltf) of extruded buildings & parks.
 * Directly importable in Blender, Three.js, Godot, and Unreal Engine.
 */
export function buildGLTF(project: DigitalCityProject): string {
  const meshes: Array<Record<string, unknown>> = [];
  const nodes: Array<Record<string, unknown>> = [];
  const materials: Array<Record<string, unknown>> = [];
  const accessors: Array<Record<string, unknown>> = [];
  const bufferViews: Array<Record<string, unknown>> = [];
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const appendBytes = (arr: Float32Array | Uint16Array, target: number): number => {
    const viewBytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    // Align to 4-byte boundary
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad > 0) {
      chunks.push(new Uint8Array(pad));
      byteOffset += pad;
    }
    const bvIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: viewBytes.byteLength,
      target,
    });
    chunks.push(new Uint8Array(viewBytes));
    byteOffset += viewBytes.byteLength;
    return bvIndex;
  };

  const solidTypes = new Set([
    "Building",
    "GreenSpace",
    "HealthcareFacility",
    "EducationFacility",
    "EmergencyFacility",
    "PublicFacility",
    "WasteFacility",
    "EnergyFacility",
  ]);

  for (const e of project.entities) {
    if (!solidTypes.has(e.type) || e.geometry.kind !== "Polygon") continue;
    const pts = e.geometry.coordinates;
    if (pts.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const y0 = e.geometry.elevation ?? 0;
    const h = e.type === "GreenSpace" ? 0.35 : Number(e.properties.heightM ?? e.geometry.height ?? 10);
    const y1 = y0 + h;

    // 8 vertices of bounding box prism
    const positions = new Float32Array([
      minX, y0, minZ, maxX, y0, minZ, maxX, y0, maxZ, minX, y0, maxZ,
      minX, y1, minZ, maxX, y1, minZ, maxX, y1, maxZ, minX, y1, maxZ,
    ]);
    const indices = new Uint16Array([
      // top
      4, 6, 5, 4, 7, 6,
      // sides
      0, 1, 5, 0, 5, 4,
      1, 2, 6, 1, 6, 5,
      2, 3, 7, 2, 7, 6,
      3, 0, 4, 3, 4, 7,
    ]);

    const posBv = appendBytes(positions, 34962);
    const idxBv = appendBytes(indices, 34963);

    const posAcc = accessors.length;
    accessors.push({
      bufferView: posBv,
      componentType: 5126, // FLOAT
      count: 8,
      type: "VEC3",
      min: [minX, y0, minZ],
      max: [maxX, y1, maxZ],
    });
    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxBv,
      componentType: 5123, // UNSIGNED_SHORT
      count: indices.length,
      type: "SCALAR",
    });

    const color =
      e.type === "GreenSpace"
        ? "#4d7c59"
        : typeof e.properties.colorHex === "string"
          ? e.properties.colorHex
          : "#c8c2b8";
    const [r, g, b] = hexToRgbNorm(color);
    const matIdx = materials.length;
    materials.push({
      name: `mat-${e.id}`,
      pbrMetallicRoughness: {
        baseColorFactor: [r, g, b, 1],
        metallicFactor: 0.05,
        roughnessFactor: 0.78,
      },
    });

    const meshIdx = meshes.length;
    meshes.push({
      name: e.name,
      primitives: [{ attributes: { POSITION: posAcc }, indices: idxAcc, material: matIdx }],
    });
    nodes.push({
      name: e.name,
      mesh: meshIdx,
      extras: { entityId: e.id, entityType: e.type, status: e.status, source: e.provenance.sourceName },
    });
  }

  const combined = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const c of chunks) {
    combined.set(c, cursor);
    cursor += c.byteLength;
  }

  const gltf = {
    asset: {
      version: "2.0",
      generator: "ENGINEERED CITY glTF 2.0 Exporter",
      copyright: "Conceptual planning model — verify independently before engineering use.",
    },
    scene: 0,
    scenes: [{ name: project.name, nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: combined.byteLength, uri: `data:application/octet-stream;base64,${uint8ToBase64(combined)}` }],
  };

  return JSON.stringify(gltf);
}

/**
 * 4. Flat CSV inventory of all city entities.
 */
export function buildCSV(project: DigitalCityProject): string {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    "id",
    "name",
    "type",
    "parentId",
    "status",
    "creationMethod",
    "version",
    "validation",
    "landUse",
    "floors",
    "heightM",
    "footprintAreaM2",
    "gfaM2",
    "sourceName",
    "license",
    "quality",
  ].join(",");

  const rows = project.entities.map((e) =>
    [
      e.id,
      e.name,
      e.type,
      e.parentId ?? "",
      e.status,
      e.creationMethod,
      e.generationVersion,
      e.validationState.status,
      e.properties.landUse ?? "",
      e.properties.floors ?? "",
      e.properties.heightM ?? "",
      e.properties.footprintAreaM2 ?? "",
      e.properties.gfaM2 ?? "",
      e.provenance.sourceName,
      e.provenance.license,
      e.provenance.quality,
    ]
      .map(esc)
      .join(",")
  );
  return [header, ...rows].join("\n");
}

export function downloadProjectExport(project: DigitalCityProject, format: "geojson" | "dxf" | "gltf" | "csv" | "json"): void {
  const safeSlug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "engineered-city";
  if (format === "geojson") triggerDownload(buildGeoJSON(project), `${safeSlug}.geojson`, "application/geo+json");
  if (format === "dxf") triggerDownload(buildDXF(project), `${safeSlug}.dxf`, "application/dxf");
  if (format === "gltf") triggerDownload(buildGLTF(project), `${safeSlug}.gltf`, "model/gltf+json");
  if (format === "csv") triggerDownload(buildCSV(project), `${safeSlug}-inventory.csv`, "text/csv;charset=utf-8");
  if (format === "json") triggerDownload(JSON.stringify(project, null, 2), `${safeSlug}-dcm.json`, "application/json");
}
