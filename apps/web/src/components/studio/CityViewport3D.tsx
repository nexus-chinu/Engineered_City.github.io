"use client";

import React, { ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, ThreeEvent, useThree } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { CityEntity, Point3D } from "@/lib/city-model/types";
import { LayerVisibility } from "@/lib/store/cityStore";
import {
  CityBounds,
  computeCityBounds,
  getEntityCenter,
  sampleTerrainElevation,
  sanitizeLineCoords,
  sanitizePolygonCoords,
} from "@/lib/studio/geometryHelpers";

export type CameraPreset = "overview" | "isometric" | "street" | "top" | "focus";

function CameraController({
  preset,
  bounds,
  focusTarget,
}: {
  preset: { name: CameraPreset; seq: number };
  bounds: CityBounds;
  focusTarget: [number, number, number] | null;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  useEffect(() => {
    const [cx, cy, cz] = bounds.center;
    const r = Math.max(120, bounds.radius);
    let pos: [number, number, number] = [cx + r * 0.92, cy + r * 0.68, cz + r * 0.96];
    let target: [number, number, number] = [cx, Math.max(4, cy * 0.5), cz];

    if (preset.name === "isometric") {
      pos = [cx + r * 0.85, cy + r * 0.85, cz + r * 0.85];
    } else if (preset.name === "street") {
      pos = [cx - r * 0.28, Math.max(12, bounds.minY + 18), cz + r * 0.28];
      target = [cx + r * 0.14, Math.max(10, bounds.minY + 14), cz - r * 0.08];
    } else if (preset.name === "top") {
      pos = [cx, cy + r * 1.95, cz + 2];
    } else if (preset.name === "focus" && focusTarget) {
      const [tx, ty, tz] = focusTarget;
      pos = [tx + 85, ty + 62, tz + 88];
      target = [tx, ty, tz];
    }

    camera.position.set(...pos);
    camera.near = Math.max(0.5, r * 0.002);
    camera.far = Math.max(4000, r * 12);
    camera.updateProjectionMatrix();

    if (controlsRef.current) {
      controlsRef.current.target.set(...target);
      controlsRef.current.update();
    } else {
      camera.lookAt(...target);
    }
  }, [camera, preset, bounds, focusTarget]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan
      enableZoom
      enableRotate
      screenSpacePanning
      maxPolarAngle={Math.PI / 2.02}
      minDistance={12}
      maxDistance={Math.max(1800, bounds.radius * 5)}
    />
  );
}

function TerrainMesh({
  entity,
  bounds,
  onGroundClick,
}: {
  entity: CityEntity | undefined;
  bounds: CityBounds;
  onGroundClick?: (pt: Point3D) => void;
}) {
  const geom = useMemo(() => {
    if (entity && entity.geometry.kind === "TerrainGrid") {
      const { width, depth, cols, rows, elevations } = entity.geometry;
      if (cols >= 2 && rows >= 2 && elevations.length >= cols * rows) {
        const g = new THREE.PlaneGeometry(width, depth, cols - 1, rows - 1);
        g.rotateX(-Math.PI / 2);
        const pos = g.attributes.position as THREE.BufferAttribute;
        const colors = new Float32Array(pos.count * 3);
        let minH = Infinity;
        let maxH = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          const h = Number.isFinite(elevations[i]) ? elevations[i] : 0;
          pos.setY(i, h);
          if (h < minH) minH = h;
          if (h > maxH) maxH = h;
        }
        const span = Math.max(0.1, maxH - minH);
        const lowCol = new THREE.Color("#2b424d");
        const midCol = new THREE.Color("#495f4e");
        const highCol = new THREE.Color("#736b58");
        const tmp = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
          const t = (pos.getY(i) - minH) / span;
          if (t < 0.45) tmp.lerpColors(lowCol, midCol, t / 0.45);
          else tmp.lerpColors(midCol, highCol, (t - 0.45) / 0.55);
          colors[i * 3] = tmp.r;
          colors[i * 3 + 1] = tmp.g;
          colors[i * 3 + 2] = tmp.b;
        }
        g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        g.computeVertexNormals();
        return { geometry: g, vertexColors: true };
      }
    }
    // Fallback solid terrain pad covering project bounds
    const padW = Math.max(500, bounds.sizeX * 1.15);
    const padD = Math.max(500, bounds.sizeZ * 1.15);
    const g = new THREE.PlaneGeometry(padW, padD, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(bounds.center[0], bounds.minY - 0.25, bounds.center[2]);
    return { geometry: g, vertexColors: false };
  }, [entity, bounds]);

  useEffect(() => {
    return () => {
      geom.geometry.dispose();
    };
  }, [geom]);

  return (
    <mesh
      geometry={geom.geometry}
      receiveShadow
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        if (onGroundClick) {
          ev.stopPropagation();
          onGroundClick([ev.point.x, ev.point.y, ev.point.z]);
        }
      }}
    >
      <meshStandardMaterial
        color={geom.vertexColors ? "#ffffff" : "#435349"}
        vertexColors={geom.vertexColors}
        roughness={0.93}
        metalness={0.02}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/**
 * Reliable 3D ribbon mesh for roads, footpaths, bridges, transit routes, and utility trunks.
 * Avoids WebGL 1px line width limitations across Windows ANGLE/Direct3D GPUs.
 */
function RoadRibbon({
  entity,
  widthM,
  yLift,
  color,
  selected,
  onSelect,
  terrain,
  thickness = 0.28,
}: {
  entity: CityEntity;
  widthM: number;
  yLift: number;
  color: string;
  selected: boolean;
  onSelect: (id: string) => void;
  terrain: CityEntity | undefined;
  thickness?: number;
}) {
  const segments = useMemo(() => {
    if (entity.geometry.kind !== "LineString") return [];
    const pts = sanitizeLineCoords(entity.geometry.coordinates);
    const out: Array<{
      pos: [number, number, number];
      rotY: number;
      len: number;
    }> = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[2] + b[2]) / 2;
      const groundA = sampleTerrainElevation(terrain, a[0], a[2]);
      const groundB = sampleTerrainElevation(terrain, b[0], b[2]);
      const baseY = Math.max((a[1] + b[1]) / 2, (groundA + groundB) / 2);
      const rotY = -Math.atan2(dz, dx);
      out.push({ pos: [mx, baseY + yLift, mz], rotY, len });
    }
    return out;
  }, [entity, terrain, yLift]);

  if (segments.length === 0) return null;
  const matColor = selected ? "#38bdf8" : color;

  return (
    <group
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        ev.stopPropagation();
        onSelect(entity.id);
      }}
    >
      {segments.map((s, idx) => (
        <mesh key={idx} position={s.pos} rotation={[0, s.rotY, 0]} receiveShadow>
          <boxGeometry args={[s.len + widthM * 0.15, thickness, widthM]} />
          <meshStandardMaterial
            color={matColor}
            roughness={0.85}
            metalness={0.05}
            emissive={selected ? "#0ea5e9" : "#000000"}
            emissiveIntensity={selected ? 0.3 : 0}
          />
        </mesh>
      ))}
    </group>
  );
}

function PolygonBuilding({
  entity,
  terrain,
  selected,
  onSelect,
}: {
  entity: CityEntity;
  terrain: CityEntity | undefined;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const geomData = useMemo(() => {
    if (entity.geometry.kind !== "Polygon") return null;
    const pts = sanitizePolygonCoords(entity.geometry.coordinates);
    if (pts.length < 3) return null;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const bw = Math.max(4, maxX - minX);
    const bd = Math.max(4, maxZ - minZ);
    const height = Math.max(2.0, Number(entity.properties.heightM ?? entity.geometry.height ?? 10));
    const skirt = 2.6; // Extends into sloped terrain so buildings never float
    const totalH = height + skirt;

    let bodyGeom: THREE.BufferGeometry;
    try {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], -pts[i][1]);
      }
      shape.closePath();
      const extruded = new THREE.ExtrudeGeometry(shape, { depth: totalH, bevelEnabled: false });
      extruded.rotateX(-Math.PI / 2);
      extruded.computeVertexNormals();
      bodyGeom = extruded;
    } catch {
      const box = new THREE.BoxGeometry(bw, totalH, bd);
      box.translate(cx, totalH / 2, cz);
      bodyGeom = box;
    }

    const edges = new THREE.EdgesGeometry(bodyGeom, 28);
    const sampledGround = sampleTerrainElevation(terrain, cx, cz);
    const rawElev = Number.isFinite(entity.geometry.elevation) ? (entity.geometry.elevation ?? sampledGround) : sampledGround;
    const yBase = Math.max(rawElev, sampledGround);

    return { bodyGeom, edges, height, skirt, yBase, cx, cz, bw, bd };
  }, [entity, terrain]);

  useEffect(() => {
    return () => {
      geomData?.bodyGeom.dispose();
      geomData?.edges.dispose();
    };
  }, [geomData]);

  if (!geomData) return null;

  const color = selected
    ? "#38bdf8"
    : typeof entity.properties.colorHex === "string"
      ? entity.properties.colorHex
      : entity.status === "Existing"
        ? "#7b8a9b"
        : "#d0bfa9";
  const roofType = entity.properties.roofType as string | undefined;
  const shading = Boolean(entity.properties.shadingDevices);

  return (
    <group
      position={[0, geomData.yBase - geomData.skirt, 0]}
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        ev.stopPropagation();
        onSelect(entity.id);
      }}
    >
      <mesh geometry={geomData.bodyGeom} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          roughness={0.72}
          metalness={entity.properties.facadeStyle === "glazed_louvre" ? 0.28 : 0.06}
          emissive={selected ? "#0ea5e9" : "#000000"}
          emissiveIntensity={selected ? 0.32 : 0}
          side={THREE.DoubleSide}
        />
      </mesh>

      <lineSegments geometry={geomData.edges}>
        <lineBasicMaterial color={selected ? "#e0f2fe" : "#243040"} transparent opacity={selected ? 0.95 : 0.48} />
      </lineSegments>

      {/* Roof detailing */}
      {roofType === "flat_solar" && (
        <mesh position={[geomData.cx, geomData.skirt + geomData.height + 0.35, geomData.cz]} castShadow>
          <boxGeometry args={[geomData.bw * 0.72, 0.38, geomData.bd * 0.72]} />
          <meshStandardMaterial color="#1d446e" roughness={0.28} metalness={0.55} />
        </mesh>
      )}
      {roofType === "flat_green" && (
        <mesh position={[geomData.cx, geomData.skirt + geomData.height + 0.3, geomData.cz]} receiveShadow>
          <boxGeometry args={[geomData.bw * 0.84, 0.35, geomData.bd * 0.84]} />
          <meshStandardMaterial color="#528a5f" roughness={0.92} metalness={0.0} />
        </mesh>
      )}
      {roofType === "stepped" && (
        <mesh position={[geomData.cx, geomData.skirt + geomData.height + 2.4, geomData.cz]} castShadow receiveShadow>
          <boxGeometry args={[geomData.bw * 0.62, 4.8, geomData.bd * 0.62]} />
          <meshStandardMaterial color={selected ? "#38bdf8" : color} roughness={0.72} />
        </mesh>
      )}

      {shading && geomData.height > 7 && (
        <mesh position={[geomData.cx, geomData.skirt + geomData.height * 0.56, geomData.cz]}>
          <boxGeometry args={[geomData.bw + 0.65, 0.42, geomData.bd + 0.65]} />
          <meshStandardMaterial color="#2f3b4a" roughness={0.68} />
        </mesh>
      )}
    </group>
  );
}

function FlatPolygon({
  entity,
  terrain,
  color,
  yOffset = 0.25,
  opacity = 1,
  selected,
  onSelect,
  showTrees = false,
}: {
  entity: CityEntity;
  terrain: CityEntity | undefined;
  color: string;
  yOffset?: number;
  opacity?: number;
  selected: boolean;
  onSelect: (id: string) => void;
  showTrees?: boolean;
}) {
  const geomInfo = useMemo(() => {
    if (entity.geometry.kind !== "Polygon") return null;
    const pts = sanitizePolygonCoords(entity.geometry.coordinates);
    if (pts.length < 3) return null;

    let g: THREE.BufferGeometry;
    try {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
      shape.closePath();
      g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
    } catch {
      return null;
    }

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const sampledGround = sampleTerrainElevation(terrain, cx, cz);
    const baseElev = Number.isFinite(entity.geometry.elevation)
      ? entity.type === "WaterBody"
        ? (entity.geometry.elevation ?? -0.25)
        : Math.max(entity.geometry.elevation ?? sampledGround, sampledGround)
      : sampledGround;

    const trees: Array<[number, number, number]> = [];
    if (showTrees) {
      const cols = Math.max(2, Math.min(4, Math.floor((maxX - minX) / 22)));
      const rows = Math.max(2, Math.min(3, Math.floor((maxZ - minZ) / 24)));
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const tx = minX + ((c + 0.5) / cols) * (maxX - minX);
          const tz = minZ + ((r + 0.5) / rows) * (maxZ - minZ);
          trees.push([tx, sampleTerrainElevation(terrain, tx, tz), tz]);
        }
      }
    }
    return { g, trees, baseElev };
  }, [entity, terrain, showTrees]);

  useEffect(() => {
    return () => {
      geomInfo?.g.dispose();
    };
  }, [geomInfo]);

  if (!geomInfo) return null;

  return (
    <group
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        ev.stopPropagation();
        onSelect(entity.id);
      }}
    >
      <mesh geometry={geomInfo.g} position={[0, geomInfo.baseElev + yOffset, 0]} receiveShadow>
        <meshStandardMaterial
          color={selected ? "#38bdf8" : color}
          roughness={opacity < 1 ? 0.16 : 0.88}
          metalness={opacity < 1 ? 0.2 : 0.02}
          transparent={opacity < 1}
          opacity={opacity}
          side={THREE.DoubleSide}
        />
      </mesh>
      {showTrees &&
        geomInfo.trees.map(([tx, ty, tz], idx) => (
          <group key={idx} position={[tx, Math.max(ty, geomInfo.baseElev) + yOffset, tz]}>
            <mesh position={[0, 2.2, 0]} castShadow>
              <cylinderGeometry args={[0.42, 0.58, 4.4, 6]} />
              <meshStandardMaterial color="#6a4e36" roughness={0.95} />
            </mesh>
            <mesh position={[0, 5.9, 0]} castShadow>
              <dodecahedronGeometry args={[3.3 + (idx % 2) * 0.9, 0]} />
              <meshStandardMaterial color={idx % 2 === 0 ? "#467d54" : "#569463"} roughness={0.86} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

export function CityViewport3D({
  entities,
  layers,
  selectedEntityId,
  onSelectEntity,
  preset,
  sunAngleDeg,
  measureMode,
  measurePoints,
  onMeasurePoint,
}: {
  entities: CityEntity[];
  layers: LayerVisibility;
  selectedEntityId: string | null;
  onSelectEntity: (id: string | null) => void;
  preset: { name: CameraPreset; seq: number };
  sunAngleDeg: number;
  measureMode: boolean;
  measurePoints: Point3D[];
  onMeasurePoint: (pt: Point3D) => void;
}) {
  const [contextLost, setContextLost] = useState(false);
  const [webglReady, setWebglReady] = useState(false);

  const bounds = useMemo(() => computeCityBounds(entities), [entities]);
  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );
  const focusTarget = useMemo(
    () => (selectedEntity ? getEntityCenter(selectedEntity) : null),
    [selectedEntity]
  );

  const rad = (sunAngleDeg * Math.PI) / 180;
  const sunX = bounds.center[0] + Math.cos(rad) * bounds.radius * 1.1;
  const sunY = Math.max(90, Math.sin(rad) * bounds.radius * 1.3);
  const sunZ = bounds.center[2] + bounds.radius * 0.65;

  const terrain = useMemo(() => entities.find((e) => e.type === "GeographicBoundary"), [entities]);
  const waterBodies = useMemo(() => entities.filter((e) => e.type === "WaterBody"), [entities]);
  const roads = useMemo(() => entities.filter((e) => e.type === "Road"), [entities]);
  const footpaths = useMemo(() => entities.filter((e) => e.type === "Footpath"), [entities]);
  const bridges = useMemo(() => entities.filter((e) => e.type === "Bridge"), [entities]);
  const transitRoutes = useMemo(() => entities.filter((e) => e.type === "TransitRoute"), [entities]);
  const transitStops = useMemo(() => entities.filter((e) => e.type === "TransitStop"), [entities]);
  const parcels = useMemo(() => entities.filter((e) => e.type === "Parcel"), [entities]);
  const parks = useMemo(() => entities.filter((e) => e.type === "GreenSpace"), [entities]);
  const buildings = useMemo(
    () =>
      entities.filter(
        (e) =>
          e.type === "Building" ||
          e.type === "HealthcareFacility" ||
          e.type === "EducationFacility" ||
          e.type === "EmergencyFacility" ||
          e.type === "PublicFacility" ||
          e.type === "WasteFacility" ||
          e.type === "EnergyFacility"
      ),
    [entities]
  );
  const infraLines = useMemo(
    () =>
      entities.filter(
        (e) =>
          e.type === "WasteCollectionRoute" ||
          e.type === "WaterNetwork" ||
          e.type === "SewerNetwork" ||
          e.type === "DrainageNetwork"
      ),
    [entities]
  );

  if (contextLost) {
    return (
      <div className="w-full h-full min-h-[420px] flex items-center justify-center bg-surface-inset p-6">
        <div className="panel-card p-5 max-w-md text-center space-y-2">
          <h3 className="text-sm font-semibold text-ink-primary">WebGL Context Lost</h3>
          <p className="text-xs text-ink-secondary">
            Your GPU driver paused the 3D context. Your city ({entities.length} entities) is safely preserved in browser storage.
          </p>
          <button type="button" onClick={() => setContextLost(false)} className="btn-primary mt-2">
            Restore 3D Viewport
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[420px] bg-[#162230]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{
          position: [
            bounds.center[0] + bounds.radius * 0.92,
            bounds.center[1] + bounds.radius * 0.68,
            bounds.center[2] + bounds.radius * 0.96,
          ],
          fov: 44,
          near: 0.5,
          far: Math.max(4000, bounds.radius * 12),
        }}
        gl={{ antialias: true, powerPreference: "default", preserveDrawingBuffer: true }}
        style={{ width: "100%", height: "100%", display: "block" }}
        onCreated={({ gl }) => {
          setWebglReady(true);
          const canvas = gl.domElement;
          canvas.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener("webglcontextrestored", () => {
            setContextLost(false);
          });
        }}
        onPointerMissed={() => {
          if (!measureMode) onSelectEntity(null);
        }}
      >
        <color attach="background" args={[sunAngleDeg < 22 ? "#111a26" : "#1c2a3a"]} />
        <fog
          attach="fog"
          args={[sunAngleDeg < 22 ? "#111a26" : "#1c2a3a", bounds.radius * 2.1, bounds.radius * 5.2]}
        />

        {/* 3-Point Architectural Lighting Rig */}
        <hemisphereLight args={["#dbeafe", "#2f3d36", sunAngleDeg < 20 ? 0.72 : 1.05]} />
        <directionalLight
          position={[sunX, sunY, sunZ]}
          intensity={sunAngleDeg < 20 ? 1.25 : 2.15}
          color={sunAngleDeg < 28 ? "#ffd7a6" : "#fff7ed"}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-bounds.radius * 1.1}
          shadow-camera-right={bounds.radius * 1.1}
          shadow-camera-top={bounds.radius * 1.1}
          shadow-camera-bottom={-bounds.radius * 1.1}
        />
        <directionalLight
          position={[bounds.center[0] - bounds.radius, bounds.radius * 0.6, bounds.center[2] - bounds.radius]}
          intensity={0.55}
          color="#93c5fd"
        />

        <CameraController preset={preset} bounds={bounds} focusTarget={focusTarget} />

        {layers.grid && (
          <Grid
            args={[Math.max(1200, bounds.radius * 3.5), Math.max(1200, bounds.radius * 3.5)]}
            position={[bounds.center[0], bounds.minY - 0.5, bounds.center[2]]}
            cellSize={20}
            sectionSize={100}
            cellColor="#2a3a4d"
            sectionColor="#3f5875"
            fadeDistance={Math.max(1200, bounds.radius * 3.2)}
          />
        )}

        {layers.terrain && (
          <TerrainMesh
            entity={terrain}
            bounds={bounds}
            onGroundClick={measureMode ? onMeasurePoint : undefined}
          />
        )}

        {layers.water &&
          waterBodies.map((w) => (
            <FlatPolygon
              key={w.id}
              entity={w}
              terrain={terrain}
              color="#2876a1"
              yOffset={0.18}
              opacity={0.86}
              selected={selectedEntityId === w.id}
              onSelect={(id) => (measureMode ? undefined : onSelectEntity(id))}
            />
          ))}

        {layers.parcels &&
          parcels.map((p) => (
            <FlatPolygon
              key={p.id}
              entity={p}
              terrain={terrain}
              color="#3b4959"
              yOffset={0.12}
              opacity={0.48}
              selected={selectedEntityId === p.id}
              onSelect={(id) => onSelectEntity(id)}
            />
          ))}

        {layers.parks &&
          parks.map((p) => (
            <FlatPolygon
              key={p.id}
              entity={p}
              terrain={terrain}
              color="#437850"
              yOffset={0.28}
              selected={selectedEntityId === p.id}
              onSelect={(id) => onSelectEntity(id)}
              showTrees
            />
          ))}

        {layers.roads &&
          roads.map((r) => (
            <RoadRibbon
              key={r.id}
              entity={r}
              terrain={terrain}
              widthM={Math.max(5, Number(r.properties.widthM ?? (r.properties.hierarchy === "arterial" ? 18 : 10)))}
              yLift={0.18}
              color={r.properties.hierarchy === "arterial" ? "#5a6675" : "#444f5c"}
              selected={selectedEntityId === r.id}
              onSelect={(id) => onSelectEntity(id)}
            />
          ))}

        {layers.footpaths &&
          footpaths.map((fp) => (
            <RoadRibbon
              key={fp.id}
              entity={fp}
              terrain={terrain}
              widthM={2.8}
              yLift={0.22}
              thickness={0.18}
              color="#9ba6b2"
              selected={selectedEntityId === fp.id}
              onSelect={(id) => onSelectEntity(id)}
            />
          ))}

        {layers.bridges &&
          bridges.map((br) => (
            <RoadRibbon
              key={br.id}
              entity={br}
              terrain={terrain}
              widthM={Math.max(12, Number(br.properties.widthM ?? 18))}
              yLift={0.8}
              thickness={1.1}
              color="#cbd5e1"
              selected={selectedEntityId === br.id}
              onSelect={(id) => onSelectEntity(id)}
            />
          ))}

        {layers.transit && (
          <>
            {transitRoutes.map((tr) => (
              <RoadRibbon
                key={tr.id}
                entity={tr}
                terrain={terrain}
                widthM={4.2}
                yLift={0.42}
                thickness={0.26}
                color="#38bdf8"
                selected={selectedEntityId === tr.id}
                onSelect={(id) => onSelectEntity(id)}
              />
            ))}
            {transitStops.map((ts) =>
              ts.geometry.kind === "Point" ? (
                <mesh
                  key={ts.id}
                  position={[
                    ts.geometry.coordinates[0],
                    Math.max(ts.geometry.coordinates[1], sampleTerrainElevation(terrain, ts.geometry.coordinates[0], ts.geometry.coordinates[2])) + 3.0,
                    ts.geometry.coordinates[2],
                  ]}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelectEntity(ts.id);
                  }}
                >
                  <cylinderGeometry args={[2.6, 2.6, 6, 12]} />
                  <meshStandardMaterial
                    color={selectedEntityId === ts.id ? "#ffffff" : "#38bdf8"}
                    emissive="#0284c7"
                    emissiveIntensity={0.45}
                  />
                </mesh>
              ) : null
            )}
          </>
        )}

        {layers.infrastructure &&
          infraLines.map((inf) => (
            <RoadRibbon
              key={inf.id}
              entity={inf}
              terrain={terrain}
              widthM={2.2}
              yLift={0.55}
              thickness={0.22}
              color={
                inf.type === "WasteCollectionRoute"
                  ? "#f59e0b"
                  : inf.type === "WaterNetwork"
                    ? "#06b6d4"
                    : inf.type === "SewerNetwork"
                      ? "#a855f7"
                      : "#10b981"
              }
              selected={selectedEntityId === inf.id}
              onSelect={(id) => onSelectEntity(id)}
            />
          ))}

        {layers.buildings &&
          buildings.map((b) => {
            const isInfra = b.type === "WasteFacility" || b.type === "EnergyFacility";
            if (isInfra && !layers.infrastructure) return null;
            return (
              <PolygonBuilding
                key={b.id}
                entity={b}
                terrain={terrain}
                selected={selectedEntityId === b.id}
                onSelect={(id) => (measureMode ? undefined : onSelectEntity(id))}
              />
            );
          })}

        {measurePoints.map((pt, idx) => (
          <mesh key={idx} position={[pt[0], pt[1] + 2.2, pt[2]]}>
            <sphereGeometry args={[2.6, 12, 12]} />
            <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.65} />
          </mesh>
        ))}
        {measurePoints.length === 2 && (
          <mesh
            position={[
              (measurePoints[0][0] + measurePoints[1][0]) / 2,
              (measurePoints[0][1] + measurePoints[1][1]) / 2 + 2.2,
              (measurePoints[0][2] + measurePoints[1][2]) / 2,
            ]}
            rotation={[
              0,
              -Math.atan2(
                measurePoints[1][2] - measurePoints[0][2],
                measurePoints[1][0] - measurePoints[0][0]
              ),
              0,
            ]}
          >
            <boxGeometry
              args={[
                Math.max(
                  0.5,
                  Math.hypot(
                    measurePoints[1][0] - measurePoints[0][0],
                    measurePoints[1][2] - measurePoints[0][2]
                  )
                ),
                0.8,
                0.8,
              ]}
            />
            <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.5} />
          </mesh>
        )}
      </Canvas>

      {/* Live WebGL & Geometry Diagnostics Badge */}
      <div className="pointer-events-none absolute top-14 right-3 bg-surface-panel/85 border border-border-subtle rounded px-2 py-1 text-[10px] font-mono text-ink-secondary space-y-0.5 text-right">
        <div className={webglReady ? "text-accent-emerald" : "text-accent-amber"}>
          ● {webglReady ? "WebGL Active" : "Starting WebGL..."}
        </div>
        <div>
          {buildings.length} bldgs · {roads.length} roads · {parks.length} parks
        </div>
        <div>
          Elev {bounds.minY.toFixed(1)}–{bounds.maxY.toFixed(1)} m
        </div>
      </div>
    </div>
  );
}
