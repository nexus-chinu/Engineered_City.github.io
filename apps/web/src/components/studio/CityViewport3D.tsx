"use client";

import React, { ComponentRef, useEffect, useMemo, useRef } from "react";
import { Canvas, ThreeEvent, useThree } from "@react-three/fiber";
import { Grid, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { CityEntity, Point3D } from "@/lib/city-model/types";
import { LayerVisibility } from "@/lib/store/cityStore";

export type CameraPreset = "overview" | "isometric" | "street" | "top";

const PRESET_VIEWS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [420, 290, 440], target: [0, 8, 0] },
  isometric: { pos: [340, 340, 340], target: [0, 0, 0] },
  street: { pos: [-110, 14, 105], target: [40, 16, -20] },
  top: { pos: [0, 680, 1], target: [0, 0, 0] },
};

function CameraController({ preset }: { preset: { name: CameraPreset; seq: number } }) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  useEffect(() => {
    const view = PRESET_VIEWS[preset.name];
    camera.position.set(...view.pos);
    if (controlsRef.current) {
      controlsRef.current.target.set(...view.target);
      controlsRef.current.update();
    } else {
      camera.lookAt(...view.target);
    }
  }, [camera, preset]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI / 2.04}
      minDistance={18}
      maxDistance={1400}
    />
  );
}

function TerrainMesh({
  entity,
  onGroundClick,
}: {
  entity: CityEntity;
  onGroundClick?: (pt: Point3D) => void;
}) {
  const geom = useMemo(() => {
    if (entity.geometry.kind !== "TerrainGrid") return null;
    const { width, depth, cols, rows, elevations } = entity.geometry;
    const g = new THREE.PlaneGeometry(width, depth, cols - 1, rows - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, elevations[i] ?? 0);
    }
    g.computeVertexNormals();
    return g;
  }, [entity]);

  useEffect(() => {
    return () => {
      geom?.dispose();
    };
  }, [geom]);

  if (!geom) return null;

  return (
    <mesh
      geometry={geom}
      receiveShadow
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        if (onGroundClick) {
          ev.stopPropagation();
          onGroundClick([ev.point.x, ev.point.y, ev.point.z]);
        }
      }}
    >
      <meshStandardMaterial color="#3c4741" roughness={0.95} metalness={0.02} />
    </mesh>
  );
}

function PolygonBuilding({
  entity,
  selected,
  onSelect,
}: {
  entity: CityEntity;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const geomData = useMemo(() => {
    if (entity.geometry.kind !== "Polygon" || entity.geometry.coordinates.length < 3) return null;
    const pts = entity.geometry.coordinates;
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], -pts[i][1]);
    }
    shape.closePath();

    const height = Math.max(1.5, Number(entity.properties.heightM ?? entity.geometry.height ?? 10));
    const extruded = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    extruded.rotateX(-Math.PI / 2);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return {
      extruded,
      height,
      cx: (minX + maxX) / 2,
      cz: (minZ + maxZ) / 2,
      bw: Math.max(4, maxX - minX),
      bd: Math.max(4, maxZ - minZ),
    };
  }, [entity]);

  useEffect(() => {
    return () => {
      geomData?.extruded.dispose();
    };
  }, [geomData]);

  if (!geomData) return null;

  const yBase = entity.geometry.kind === "Polygon" ? (entity.geometry.elevation ?? 0) : 0;
  const color = selected
    ? "#38bdf8"
    : typeof entity.properties.colorHex === "string"
      ? entity.properties.colorHex
      : entity.status === "Existing"
        ? "#6f7d8c"
        : "#c9b8a3";
  const roofType = entity.properties.roofType as string | undefined;
  const shading = Boolean(entity.properties.shadingDevices);

  return (
    <group
      position={[0, yBase, 0]}
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        ev.stopPropagation();
        onSelect(entity.id);
      }}
    >
      <mesh geometry={geomData.extruded} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          roughness={0.76}
          metalness={entity.properties.facadeStyle === "glazed_louvre" ? 0.3 : 0.06}
          emissive={selected ? "#0ea5e9" : "#000000"}
          emissiveIntensity={selected ? 0.28 : 0}
        />
      </mesh>

      {/* Roof detailing: Solar PV array / Green Roof / Stepped Crown */}
      {roofType === "flat_solar" && (
        <mesh position={[geomData.cx, geomData.height + 0.35, geomData.cz]} castShadow>
          <boxGeometry args={[geomData.bw * 0.72, 0.35, geomData.bd * 0.72]} />
          <meshStandardMaterial color="#1d3b5c" roughness={0.28} metalness={0.55} />
        </mesh>
      )}
      {roofType === "flat_green" && (
        <mesh position={[geomData.cx, geomData.height + 0.28, geomData.cz]} receiveShadow>
          <boxGeometry args={[geomData.bw * 0.84, 0.32, geomData.bd * 0.84]} />
          <meshStandardMaterial color="#4e7f5a" roughness={0.94} metalness={0.0} />
        </mesh>
      )}
      {roofType === "stepped" && (
        <mesh position={[geomData.cx, geomData.height + 2.4, geomData.cz]} castShadow receiveShadow>
          <boxGeometry args={[geomData.bw * 0.62, 4.8, geomData.bd * 0.62]} />
          <meshStandardMaterial color={selected ? "#38bdf8" : color} roughness={0.75} />
        </mesh>
      )}

      {/* Horizontal solar brise-soleil shading band */}
      {shading && geomData.height > 7 && (
        <mesh position={[geomData.cx, geomData.height * 0.55, geomData.cz]}>
          <boxGeometry args={[geomData.bw + 0.55, 0.38, geomData.bd + 0.55]} />
          <meshStandardMaterial color="#333f4f" roughness={0.7} />
        </mesh>
      )}
    </group>
  );
}

function FlatPolygon({
  entity,
  color,
  yOffset = 0.06,
  opacity = 1,
  selected,
  onSelect,
  showTrees = false,
}: {
  entity: CityEntity;
  color: string;
  yOffset?: number;
  opacity?: number;
  selected: boolean;
  onSelect: (id: string) => void;
  showTrees?: boolean;
}) {
  const geomInfo = useMemo(() => {
    if (entity.geometry.kind !== "Polygon" || entity.geometry.coordinates.length < 3) return null;
    const pts = entity.geometry.coordinates;
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const trees: Array<[number, number]> = [];
    if (showTrees) {
      const cols = Math.max(2, Math.min(4, Math.floor((maxX - minX) / 20)));
      const rows = Math.max(2, Math.min(3, Math.floor((maxZ - minZ) / 22)));
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          trees.push([
            minX + ((c + 0.5) / cols) * (maxX - minX),
            minZ + ((r + 0.5) / rows) * (maxZ - minZ),
          ]);
        }
      }
    }
    return { g, trees };
  }, [entity, showTrees]);

  useEffect(() => {
    return () => {
      geomInfo?.g.dispose();
    };
  }, [geomInfo]);

  if (!geomInfo) return null;
  const baseElev = entity.geometry.kind === "Polygon" ? (entity.geometry.elevation ?? 0) : 0;

  return (
    <group
      onClick={(ev: ThreeEvent<MouseEvent>) => {
        ev.stopPropagation();
        onSelect(entity.id);
      }}
    >
      <mesh geometry={geomInfo.g} position={[0, baseElev + yOffset, 0]} receiveShadow>
        <meshStandardMaterial
          color={selected ? "#38bdf8" : color}
          roughness={opacity < 1 ? 0.16 : 0.9}
          metalness={opacity < 1 ? 0.25 : 0.02}
          transparent={opacity < 1}
          opacity={opacity}
        />
      </mesh>
      {showTrees &&
        geomInfo.trees.map(([tx, tz], idx) => (
          <group key={idx} position={[tx, baseElev + yOffset, tz]}>
            <mesh position={[0, 2.2, 0]} castShadow>
              <cylinderGeometry args={[0.38, 0.55, 4.4, 6]} />
              <meshStandardMaterial color="#5e4632" roughness={0.95} />
            </mesh>
            <mesh position={[0, 5.8, 0]} castShadow>
              <dodecahedronGeometry args={[3.2 + (idx % 2) * 0.9, 0]} />
              <meshStandardMaterial color={idx % 2 === 0 ? "#3f6f4c" : "#4f8459"} roughness={0.88} />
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
  const rad = (sunAngleDeg * Math.PI) / 180;
  const sunX = Math.cos(rad) * 320;
  const sunY = Math.max(60, Math.sin(rad) * 380);
  const sunZ = 180;

  const terrain = entities.find((e) => e.type === "GeographicBoundary");
  const waterBodies = entities.filter((e) => e.type === "WaterBody");
  const roads = entities.filter((e) => e.type === "Road");
  const footpaths = entities.filter((e) => e.type === "Footpath");
  const bridges = entities.filter((e) => e.type === "Bridge");
  const transitRoutes = entities.filter((e) => e.type === "TransitRoute");
  const transitStops = entities.filter((e) => e.type === "TransitStop");
  const parcels = entities.filter((e) => e.type === "Parcel");
  const parks = entities.filter((e) => e.type === "GreenSpace");
  const buildings = entities.filter(
    (e) =>
      e.type === "Building" ||
      e.type === "HealthcareFacility" ||
      e.type === "EducationFacility" ||
      e.type === "EmergencyFacility" ||
      e.type === "PublicFacility" ||
      e.type === "WasteFacility" ||
      e.type === "EnergyFacility"
  );
  const infraLines = entities.filter(
    (e) =>
      e.type === "WasteCollectionRoute" ||
      e.type === "WaterNetwork" ||
      e.type === "SewerNetwork" ||
      e.type === "DrainageNetwork"
  );

  return (
    <Canvas
      shadows
      camera={{ position: [420, 290, 440], fov: 42, near: 1, far: 3000 }}
      onPointerMissed={() => {
        if (!measureMode) onSelectEntity(null);
      }}
      className="w-full h-full bg-[#0c131c]"
    >
      <color attach="background" args={[sunAngleDeg < 22 ? "#111827" : "#15202e"]} />
      <fog attach="fog" args={[sunAngleDeg < 22 ? "#111827" : "#15202e", 650, 1550]} />

      <hemisphereLight args={["#cfe5ff", "#2a332d", sunAngleDeg < 20 ? 0.55 : 0.9]} />
      <directionalLight
        position={[sunX, sunY, sunZ]}
        intensity={sunAngleDeg < 20 ? 1.15 : 2.1}
        color={sunAngleDeg < 28 ? "#ffd29d" : "#fff5e6"}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-450}
        shadow-camera-right={450}
        shadow-camera-top={450}
        shadow-camera-bottom={-450}
      />

      <CameraController preset={preset} />

      {layers.grid && (
        <Grid
          args={[1200, 1200]}
          position={[0, -2.7, 0]}
          cellSize={20}
          sectionSize={100}
          cellColor="#243040"
          sectionColor="#334861"
          fadeDistance={1100}
        />
      )}

      {layers.terrain && terrain && (
        <TerrainMesh
          entity={terrain}
          onGroundClick={measureMode ? onMeasurePoint : undefined}
        />
      )}

      {layers.water &&
        waterBodies.map((w) => (
          <FlatPolygon
            key={w.id}
            entity={w}
            color="#266487"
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
            color="#2f3b4a"
            yOffset={0.14}
            opacity={0.55}
            selected={selectedEntityId === p.id}
            onSelect={(id) => onSelectEntity(id)}
          />
        ))}

      {layers.parks &&
        parks.map((p) => (
          <FlatPolygon
            key={p.id}
            entity={p}
            color="#3e6b48"
            yOffset={0.32}
            selected={selectedEntityId === p.id}
            onSelect={(id) => onSelectEntity(id)}
            showTrees
          />
        ))}

      {layers.roads &&
        roads.map((r) =>
          r.geometry.kind === "LineString" ? (
            <Line
              key={r.id}
              points={r.geometry.coordinates.map(([x, y, z]) => [x, y + 0.35, z])}
              color={selectedEntityId === r.id ? "#38bdf8" : r.properties.hierarchy === "arterial" ? "#64748b" : "#424f5e"}
              lineWidth={r.properties.hierarchy === "arterial" ? 4.5 : r.properties.hierarchy === "collector" ? 2.8 : 1.7}
              onClick={(ev) => {
                ev.stopPropagation();
                onSelectEntity(r.id);
              }}
            />
          ) : null
        )}

      {layers.footpaths &&
        footpaths.map((fp) =>
          fp.geometry.kind === "LineString" ? (
            <Line
              key={fp.id}
              points={fp.geometry.coordinates.map(([x, y, z]) => [x, y + 0.42, z])}
              color="#9ca3af"
              lineWidth={1.1}
              dashed
              dashSize={3}
              gapSize={2}
            />
          ) : null
        )}

      {layers.bridges &&
        bridges.map((br) =>
          br.geometry.kind === "LineString" ? (
            <Line
              key={br.id}
              points={br.geometry.coordinates.map(([x, y, z]) => [x, y + 0.5, z])}
              color={selectedEntityId === br.id ? "#38bdf8" : "#cbd5e1"}
              lineWidth={5}
            />
          ) : null
        )}

      {layers.transit && (
        <>
          {transitRoutes.map((tr) =>
            tr.geometry.kind === "LineString" ? (
              <Line
                key={tr.id}
                points={tr.geometry.coordinates.map(([x, y, z]) => [x, y + 0.65, z])}
                color="#38bdf8"
                lineWidth={3.2}
              />
            ) : null
          )}
          {transitStops.map((ts) =>
            ts.geometry.kind === "Point" ? (
              <mesh
                key={ts.id}
                position={[ts.geometry.coordinates[0], ts.geometry.coordinates[1] + 2.5, ts.geometry.coordinates[2]]}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectEntity(ts.id);
                }}
              >
                <cylinderGeometry args={[2.2, 2.2, 5, 12]} />
                <meshStandardMaterial color={selectedEntityId === ts.id ? "#ffffff" : "#38bdf8"} emissive="#0284c7" emissiveIntensity={0.35} />
              </mesh>
            ) : null
          )}
        </>
      )}

      {layers.infrastructure &&
        infraLines.map((inf) =>
          inf.geometry.kind === "LineString" ? (
            <Line
              key={inf.id}
              points={inf.geometry.coordinates.map(([x, y, z]) => [x, Math.max(1.2, y + 1.8), z])}
              color={
                inf.type === "WasteCollectionRoute"
                  ? "#f59e0b"
                  : inf.type === "WaterNetwork"
                    ? "#06b6d4"
                    : inf.type === "SewerNetwork"
                      ? "#a855f7"
                      : "#10b981"
              }
              lineWidth={2}
              dashed
              dashSize={6}
              gapSize={4}
            />
          ) : null
        )}

      {layers.buildings &&
        buildings.map((b) => {
          const isInfra = b.type === "WasteFacility" || b.type === "EnergyFacility";
          if (isInfra && !layers.infrastructure) return null;
          return (
            <PolygonBuilding
              key={b.id}
              entity={b}
              selected={selectedEntityId === b.id}
              onSelect={(id) => (measureMode ? undefined : onSelectEntity(id))}
            />
          );
        })}

      {/* Measurement tool markers & line */}
      {measurePoints.map((pt, idx) => (
        <mesh key={idx} position={[pt[0], pt[1] + 1.8, pt[2]]}>
          <sphereGeometry args={[2.2, 12, 12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.6} />
        </mesh>
      ))}
      {measurePoints.length === 2 && (
        <Line
          points={measurePoints.map(([x, y, z]) => [x, y + 2, z])}
          color="#f59e0b"
          lineWidth={3}
        />
      )}
    </Canvas>
  );
}
