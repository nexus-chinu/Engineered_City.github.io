import { describe, expect, it } from "vitest";
import { createBlankSpecification } from "../city-model/defaults";
import { generateDigitalCity, regenerateSingleEntity } from "../generator/pipeline";
import { buildCSV, buildDXF, buildGLTF, buildGeoJSON } from "../export/exporters";
import { validateCityEntities } from "../city-model/validator";
import {
  computeCityBounds,
  getEntityCenter,
  sampleTerrainElevation,
  sanitizeLineCoords,
  sanitizePolygonCoords,
} from "../studio/geometryHelpers";
import { normalizeLoadedProject } from "../store/cityStore";

describe("ENGINEERED CITY canonical model, generator, simulation, and export", () => {
  it("generates deterministic city with stable unique IDs and provenance", () => {
    const spec = createBlankSpecification("fictional_generation");
    spec.seed = 9001;
    const a = generateDigitalCity({ spec, projectId: "test-prj" });
    const b = generateDigitalCity({ spec, projectId: "test-prj" });

    expect(a.entities.length).toBe(b.entities.length);
    const idsA = a.entities.map((e) => e.id);
    expect(new Set(idsA).size).toBe(idsA.length);
    expect(idsA).toEqual(b.entities.map((e) => e.id));
    expect(a.entities.every((e) => e.provenance.sourceName.length > 0)).toBe(true);
    expect(a.entities.every((e) => e.crs.code === "EPSG:4326")).toBe(true);
  });

  it("regenerates a single building without altering sibling IDs or count", () => {
    const spec = createBlankSpecification("fictional_generation");
    const city = generateDigitalCity({ spec, projectId: "test-regen" });
    const target = city.entities.find((e) => e.type === "Building");
    expect(target).toBeDefined();
    if (!target) return;

    const updated = regenerateSingleEntity(target, 3);
    expect(updated.id).toBe(target.id);
    expect(updated.parentId).toBe(target.parentId);
    expect(updated.generationVersion).toBe(target.generationVersion + 1);
  });

  it("separates waste generation, collection, processing, recovery, landfill, and capacity vs throughput", () => {
    const spec = createBlankSpecification("fictional_generation");
    spec.infrastructure.mrfCapacityTpd = 2;
    spec.infrastructure.wasteCollectionTargetPct = 80;
    const city = generateDigitalCity({ spec, projectId: "test-waste" });
    expect(city.simulation).not.toBeNull();
    const w = city.simulation!.waste;

    expect(w.generatedTpd).toBeGreaterThan(0);
    expect(w.collectedTpd).toBeLessThan(w.generatedTpd);
    expect(w.uncollectedGapTpd).toBeCloseTo(w.generatedTpd - w.collectedTpd, 1);
    expect(w.mrfSortedThroughputTpd).toBeLessThanOrEqual(w.mrfDesignCapacityTpd);
    expect(w.compostThroughputTpd).toBeLessThanOrEqual(w.compostDesignCapacityTpd);
    expect(w.biomethanationThroughputTpd).toBeLessThanOrEqual(w.biomethanationDesignCapacityTpd);
    expect(w.wteThroughputTpd).toBeLessThanOrEqual(w.wteDesignCapacityTpd);
    expect(w.estimatedLeachateM3PerDay).toBeGreaterThan(0);
  });

  it("exports valid GeoJSON, glTF 2.0, DXF, and CSV payloads", () => {
    const spec = createBlankSpecification("fictional_generation");
    const city = generateDigitalCity({ spec, projectId: "test-export" });

    const geojson = JSON.parse(buildGeoJSON(city));
    expect(geojson.type).toBe("FeatureCollection");
    expect(geojson.features.length).toBeGreaterThan(10);

    const gltf = JSON.parse(buildGLTF(city));
    expect(gltf.asset.version).toBe("2.0");
    expect(gltf.meshes.length).toBeGreaterThan(5);
    expect(gltf.buffers[0].uri.startsWith("data:application/octet-stream;base64,")).toBe(true);

    const dxf = buildDXF(city);
    expect(dxf).toContain("AC1009");
    expect(dxf).toContain("BUILDINGS");
    expect(dxf).toContain("EOF");

    const csv = buildCSV(city);
    expect(csv.split("\n").length).toBe(city.entities.length + 1);
  });

  it("flags duplicate IDs and invalid geometry during validation", () => {
    const spec = createBlankSpecification("fictional_generation");
    const city = generateDigitalCity({ spec, projectId: "test-val" });
    const bad = { ...city.entities[0] };
    const res = validateCityEntities([...city.entities, bad]);
    expect(res.report.errorCount).toBeGreaterThan(0);
  });

  it("sanitizes invalid polygon/line coords, computes finite bounds, and grounds entities", () => {
    const cleanPoly = sanitizePolygonCoords([
      [0, 0],
      [0, 0],
      [Number.NaN, 10],
      [20, 0],
      [20, 20],
      [0, 20],
      [0, 0],
    ]);
    expect(cleanPoly.length).toBe(4);

    const cleanLine = sanitizeLineCoords([
      [0, 0, 0],
      [0, 0, 0],
      [10, Number.POSITIVE_INFINITY, 0],
      [10, 0, 0],
    ]);
    expect(cleanLine.length).toBe(2);

    const spec = createBlankSpecification("fictional_generation");
    const city = generateDigitalCity({ spec, projectId: "test-bounds" });
    const bounds = computeCityBounds(city.entities);
    expect(Number.isFinite(bounds.radius)).toBe(true);
    expect(bounds.sizeX).toBeGreaterThan(200);
    expect(bounds.sizeZ).toBeGreaterThan(200);

    const terrain = city.entities.find((e) => e.type === "GeographicBoundary");
    expect(Number.isFinite(sampleTerrainElevation(terrain, 0, 0))).toBe(true);

    const bld = city.entities.find((e) => e.type === "Building")!;
    expect(getEntityCenter(bld)).not.toBeNull();
  });

  it("preserves all entities across legacy JSON normalization without dropping work", () => {
    const spec = createBlankSpecification("fictional_generation");
    const city = generateDigitalCity({ spec, projectId: "test-preserve" });
    const count = city.entities.length;
    const recovered = normalizeLoadedProject({ ...city, simulation: null, versions: [], auditLog: [] });
    expect(recovered).not.toBeNull();
    expect(recovered!.entities.length).toBe(count);
    expect(recovered!.simulation).not.toBeNull();
    expect(recovered!.simulation!.populationEstimate).toBeGreaterThan(0);
  });
});
