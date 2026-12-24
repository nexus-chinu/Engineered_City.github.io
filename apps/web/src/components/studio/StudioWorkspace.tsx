"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Database,
  Eye,
  EyeOff,
  History,
  Layers,
  Plus,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { LayerVisibility, useCityStore } from "@/lib/store/cityStore";
import { CityEntity, Point3D } from "@/lib/city-model/types";
import { ProvenanceBadge } from "@/components/ui/Badge";
import { CityViewportErrorBoundary } from "./CityViewportErrorBoundary";
import type { CameraPreset } from "./CityViewport3D";

const CityViewport3D = dynamic(
  () => import("./CityViewport3D").then((m) => m.CityViewport3D),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[420px] flex items-center justify-center bg-surface-inset text-xs font-mono text-ink-muted">
        Initializing 3D Digital City Viewport...
      </div>
    ),
  }
);

const LAYER_LABELS: Array<{ key: keyof LayerVisibility; label: string }> = [
  { key: "terrain", label: "Terrain DEM" },
  { key: "water", label: "Water Bodies" },
  { key: "roads", label: "Road Network" },
  { key: "footpaths", label: "Footpaths" },
  { key: "bridges", label: "Bridges" },
  { key: "transit", label: "Transit Spine & Stops" },
  { key: "parcels", label: "Subdivision Parcels" },
  { key: "buildings", label: "Buildings & Civic" },
  { key: "parks", label: "Parks & Canopy" },
  { key: "infrastructure", label: "Waste / Water / Energy" },
  { key: "grid", label: "Metric Drafting Grid" },
];

type TreeCategory = "all" | "buildings" | "roads" | "parks" | "infra" | "warnings";

export function StudioWorkspace() {
  const hydrate = useCityStore((s) => s.hydrate);
  const hydrated = useCityStore((s) => s.hydrated);
  const storageBackend = useCityStore((s) => s.storageBackend);
  const storageError = useCityStore((s) => s.storageError);
  const saveStatus = useCityStore((s) => s.saveStatus);
  const lastSavedAt = useCityStore((s) => s.lastSavedAt);
  const project = useCityStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0] ?? null
  );
  const selectedEntityId = useCityStore((s) => s.selectedEntityId);
  const selectEntity = useCityStore((s) => s.selectEntity);
  const layers = useCityStore((s) => s.layers);
  const toggleLayer = useCityStore((s) => s.toggleLayer);
  const updateEntityProperties = useCityStore((s) => s.updateEntityProperties);
  const regenerateObject = useCityStore((s) => s.regenerateObject);
  const addNewBlockEntity = useCityStore((s) => s.addNewBlockEntity);
  const deleteSelectedEntity = useCityStore((s) => s.deleteSelectedEntity);
  const applyControlledAiEdit = useCityStore((s) => s.applyControlledAiEdit);
  const runValidation = useCityStore((s) => s.runValidation);
  const runSimulationNow = useCityStore((s) => s.runSimulationNow);
  const saveVersionSnapshot = useCityStore((s) => s.saveVersionSnapshot);
  const restoreVersion = useCityStore((s) => s.restoreVersion);
  const persistNow = useCityStore((s) => s.persistNow);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const [leftTab, setLeftTab] = useState<"tree" | "layers">("tree");
  const [treeCategory, setTreeCategory] = useState<TreeCategory>("all");
  const [bottomTab, setBottomTab] = useState<"history" | "warnings" | "simulation" | "jobs">("simulation");
  const [treeFilter, setTreeFilter] = useState("");
  const [preset, setPreset] = useState<{ name: CameraPreset; seq: number }>({ name: "overview", seq: 0 });
  const [sunAngle, setSunAngle] = useState(52);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Point3D[]>([]);
  const [aiCommand, setAiCommand] = useState("");
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState("");

  const selectedEntity: CityEntity | null = useMemo(
    () => project?.entities.find((e) => e.id === selectedEntityId) ?? null,
    [project, selectedEntityId]
  );

  const warnings = useMemo(
    () =>
      project?.entities.filter(
        (e) => e.validationState.status === "warning" || e.validationState.status === "error"
      ) ?? [],
    [project]
  );

  // NO 140-item truncation — displays ALL 245+ entities cleanly with category chips
  const filteredTree = useMemo(() => {
    if (!project) return [];
    const q = treeFilter.trim().toLowerCase();
    return project.entities.filter((e) => {
      if (treeCategory === "buildings") {
        if (!["Building", "HealthcareFacility", "EducationFacility", "EmergencyFacility", "PublicFacility"].includes(e.type)) {
          return false;
        }
      } else if (treeCategory === "roads") {
        if (!["Road", "Footpath", "Bridge", "Intersection", "TransitRoute", "TransitStop"].includes(e.type)) {
          return false;
        }
      } else if (treeCategory === "parks") {
        if (!["GreenSpace", "WaterBody"].includes(e.type)) return false;
      } else if (treeCategory === "infra") {
        if (!["WasteFacility", "WasteCollectionRoute", "EnergyFacility", "WaterNetwork", "SewerNetwork", "DrainageNetwork"].includes(e.type)) {
          return false;
        }
      } else if (treeCategory === "warnings") {
        if (e.validationState.status !== "warning" && e.validationState.status !== "error") return false;
      }

      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.type.toLowerCase().includes(q) || e.id.toLowerCase().includes(q);
    });
  }, [project, treeFilter, treeCategory]);

  const measureResult = useMemo(() => {
    if (measurePoints.length !== 2) return null;
    const [a, b] = measurePoints;
    const horiz = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const dz = b[1] - a[1];
    const slope = horiz > 0.1 ? (Math.abs(dz) / horiz) * 100 : 0;
    return { horiz, dz, slope };
  }, [measurePoints]);

  const triggerRerunSimulation = () => {
    const res = runSimulationNow();
    setBottomTab("simulation");
    if (res) {
      setStatusNotice(
        `Simulation re-run @ ${new Date(res.ranAt).toLocaleTimeString()} · Est. pop. ${res.populationEstimate.toLocaleString()}`
      );
    }
  };

  if (!hydrated) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs font-mono text-ink-muted">
        Loading Digital City Model from browser storage...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center">
        <div className="panel-card p-6 max-w-md space-y-2">
          <h2 className="text-sm font-semibold">No active city project</h2>
          <p className="text-xs text-ink-secondary">
            Create a fictional or real-world redevelopment project to launch City Studio.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col h-[calc(100vh-3rem)] overflow-hidden">
      {storageError && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-3 py-1.5 text-[11px] font-mono text-amber-200 flex items-center justify-between gap-2">
          <span>⚠ Storage notice: {storageError}</span>
          <button type="button" onClick={persistNow} className="underline">Retry Save</button>
        </div>
      )}

      {/* Main 3-column Studio Row */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANEL: Hierarchy & Layers */}
        <aside className="w-64 shrink-0 border-r border-border-subtle bg-surface-panel flex flex-col overflow-hidden">
          <div className="flex border-b border-border-subtle text-xs">
            <button
              type="button"
              onClick={() => setLeftTab("tree")}
              className={`flex-1 py-2 font-medium flex items-center justify-center gap-1.5 ${
                leftTab === "tree" ? "text-accent-sky border-b-2 border-accent-sky" : "text-ink-muted"
              }`}
            >
              Entities ({project.entities.length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("layers")}
              className={`flex-1 py-2 font-medium flex items-center justify-center gap-1.5 ${
                leftTab === "layers" ? "text-accent-sky border-b-2 border-accent-sky" : "text-ink-muted"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Layers
            </button>
          </div>

          {leftTab === "tree" ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-2 border-b border-border-subtle space-y-1.5">
                <input
                  value={treeFilter}
                  onChange={(e) => setTreeFilter(e.target.value)}
                  placeholder="Filter name, type, ID..."
                  className="input-field text-xs !py-1"
                />
                <div className="flex flex-wrap gap-1">
                  {(["all", "buildings", "roads", "parks", "infra", "warnings"] as TreeCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTreeCategory(cat)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono capitalize border ${
                        treeCategory === cat
                          ? "bg-accent-sky/20 border-accent-sky/50 text-accent-sky"
                          : "bg-surface-inset border-border-subtle text-ink-muted hover:text-ink-secondary"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => addNewBlockEntity("Building")}
                    className="btn-secondary flex-1 justify-center !py-1 text-[11px]"
                  >
                    <Plus className="w-3 h-3" /> Building
                  </button>
                  <button
                    type="button"
                    onClick={() => addNewBlockEntity("GreenSpace")}
                    className="btn-secondary flex-1 justify-center !py-1 text-[11px]"
                  >
                    <Plus className="w-3 h-3" /> Park
                  </button>
                </div>
                <div className="text-[10px] font-mono text-ink-muted">
                  Showing {filteredTree.length} of {project.entities.length} entities
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {filteredTree.map((e) => {
                  const isSel = e.id === selectedEntityId;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => selectEntity(e.id)}
                      className={`w-full text-left px-2 py-1.5 rounded text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSel
                          ? "bg-accent-sky/15 text-accent-sky border border-accent-sky/30"
                          : "hover:bg-surface-elevated text-ink-secondary border border-transparent"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[11.5px]">{e.name}</div>
                        <div className="text-[10px] font-mono text-ink-muted">
                          {e.type} · v{e.generationVersion}
                        </div>
                      </div>
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          e.validationState.status === "error"
                            ? "bg-accent-rose"
                            : e.validationState.status === "warning"
                              ? "bg-accent-amber"
                              : "bg-accent-emerald"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {LAYER_LABELS.map((item) => {
                const on = layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleLayer(item.key)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded text-xs border transition-colors ${
                      on
                        ? "bg-surface-elevated text-ink-primary border-border-strong"
                        : "bg-surface-inset text-ink-muted border-border-subtle"
                    }`}
                  >
                    <span>{item.label}</span>
                    {on ? (
                      <Eye className="w-3.5 h-3.5 text-accent-sky" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-ink-muted" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* CENTER: Interactive 3D Viewport */}
        <section className="flex-1 min-w-0 h-full min-h-[420px] relative bg-[#162230]">
          <CityViewportErrorBoundary>
            <CityViewport3D
              entities={project.entities}
              layers={layers}
              selectedEntityId={selectedEntityId}
              onSelectEntity={selectEntity}
              preset={preset}
              sunAngleDeg={sunAngle}
              measureMode={measureMode}
              measurePoints={measurePoints}
              onMeasurePoint={(pt) => {
                setMeasurePoints((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]));
              }}
            />
          </CityViewportErrorBoundary>

          {/* Viewport Floating Controls (Top-Left) */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 bg-surface-panel/90 border border-border-subtle rounded px-2 py-1.5">
            {(["overview", "isometric", "street", "top"] as CameraPreset[]).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setPreset((prev) => ({ name, seq: prev.seq + 1 }))}
                className={`px-2 py-0.5 rounded text-[11px] font-mono uppercase transition-colors ${
                  preset.name === name
                    ? "bg-accent-sky text-[#07121b] font-semibold"
                    : "text-ink-secondary hover:bg-surface-elevated"
                }`}
              >
                {name === "overview" ? "Fit City" : name}
              </button>
            ))}
            <button
              type="button"
              disabled={!selectedEntity}
              onClick={() => setPreset((prev) => ({ name: "focus", seq: prev.seq + 1 }))}
              className="px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1 font-mono text-ink-secondary hover:bg-surface-elevated disabled:opacity-40"
              title="Focus camera on selected object"
            >
              <Crosshair className="w-3 h-3" /> Focus
            </button>
            <span className="h-4 w-px bg-border-subtle mx-0.5" />
            <button
              type="button"
              onClick={() => {
                setMeasureMode((v) => !v);
                setMeasurePoints([]);
              }}
              className={`px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1 font-mono ${
                measureMode ? "bg-accent-amber text-[#171204] font-semibold" : "text-ink-secondary hover:bg-surface-elevated"
              }`}
            >
              <Ruler className="w-3 h-3" /> Measure
            </button>
            <button
              type="button"
              onClick={triggerRerunSimulation}
              className="px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1 font-mono bg-accent-sky/15 text-accent-sky border border-accent-sky/35 hover:bg-accent-sky/25"
            >
              <Activity className="w-3 h-3" /> Re-Run Sim
            </button>
          </div>

          {/* Sun Angle (Top-Right) */}
          <div className="absolute top-3 right-3 bg-surface-panel/90 border border-border-subtle rounded px-2.5 py-1.5 flex items-center gap-2 text-[11px]">
            <Sun className="w-3.5 h-3.5 text-accent-amber" />
            <input
              aria-label="Sun elevation angle"
              type="range"
              min={12}
              max={82}
              value={sunAngle}
              onChange={(e) => setSunAngle(Number(e.target.value))}
              className="w-20 accent-amber-400"
            />
            <span className="font-mono text-ink-secondary w-7">{sunAngle}°</span>
          </div>

          {/* Bottom-Left Status & Measure Overlay */}
          <div className="absolute bottom-3 left-3 flex flex-col gap-1.5 pointer-events-none">
            {measureMode && (
              <div className="bg-surface-panel/95 border border-accent-amber/50 rounded px-2.5 py-1.5 text-[11px] font-mono text-accent-amber">
                {measureResult
                  ? `Distance: ${measureResult.horiz.toFixed(1)} m · ΔElev: ${measureResult.dz.toFixed(1)} m · Slope: ${measureResult.slope.toFixed(1)}%`
                  : `Click ${2 - measurePoints.length} point(s) on terrain to measure`}
              </div>
            )}
            <div className="bg-surface-panel/85 border border-border-subtle rounded px-2.5 py-1 text-[10px] font-mono text-ink-muted flex items-center gap-2">
              <Database className="w-3 h-3 text-accent-emerald" />
              <span>
                {storageBackend.toUpperCase()} ({saveStatus}) · EPSG:4326 ({project.spec.geography.latitude?.toFixed(4) ?? "0.0000"},{" "}
                {project.spec.geography.longitude?.toFixed(4) ?? "0.0000"}) · Drag=Orbit · Right-drag=Pan · Scroll=Zoom
              </span>
            </div>
          </div>

          {statusNotice && (
            <div className="absolute bottom-3 right-3 bg-surface-panel/95 border border-accent-sky/40 rounded px-3 py-1.5 text-xs text-ink-primary flex items-center gap-2">
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="text-ink-muted hover:text-ink-primary text-[10px] font-mono"
              >
                ✕
              </button>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Inspector, AI Edit & Provenance */}
        <aside className="w-72 shrink-0 border-l border-border-subtle bg-surface-panel flex flex-col overflow-y-auto">
          <div className="px-3 py-2.5 border-b border-border-subtle flex items-center justify-between">
            <span className="label-caps">Object Inspector</span>
            <button
              type="button"
              onClick={() => {
                const res = runValidation();
                setStatusNotice(`Validation complete: ${res.warningCount} warning(s), ${res.errorCount} error(s).`);
              }}
              className="btn-secondary !py-1 !px-2 text-[11px]"
            >
              <ShieldCheck className="w-3 h-3 text-accent-emerald" /> Check
            </button>
          </div>

          {!selectedEntity ? (
            <div className="p-4 space-y-3 text-xs text-ink-secondary">
              <p>Select any building, park, road, transit stop, or infrastructure object in the 3D viewport or Entities tree.</p>
              <div className="panel-card p-3 space-y-2">
                <div className="label-caps">Active City Metrics</div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div>
                    <div className="text-ink-muted">Entities</div>
                    <div className="text-ink-primary font-semibold">{project.entities.length}</div>
                  </div>
                  <div>
                    <div className="text-ink-muted">Buildings</div>
                    <div className="text-ink-primary font-semibold">
                      {project.entities.filter((e) => e.type === "Building").length}
                    </div>
                  </div>
                  <div>
                    <div className="text-ink-muted">Est. Pop.</div>
                    <div className="text-ink-primary font-semibold">
                      {project.simulation?.populationEstimate.toLocaleString() ?? "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-ink-muted">Versions</div>
                    <div className="text-ink-primary font-semibold">{project.versions.length}</div>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={triggerRerunSimulation}
                className="btn-primary w-full justify-center"
              >
                <Activity className="w-3.5 h-3.5" /> Re-Run Simulation
              </button>
            </div>
          ) : (
            <div className="p-3 space-y-3.5 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <ProvenanceBadge tone={selectedEntity.status} />
                  <span className="font-mono text-[10px] text-ink-muted">
                    v{selectedEntity.generationVersion} · {selectedEntity.type}
                  </span>
                </div>
                <input
                  value={selectedEntity.name}
                  onChange={(e) => updateEntityProperties(selectedEntity.id, { name: e.target.value }, "Renamed object")}
                  className="input-field font-medium"
                />
                <div className="font-mono text-[10px] text-ink-muted break-all">
                  ID: {selectedEntity.id}
                </div>
              </div>

              {(selectedEntity.type === "Building" ||
                selectedEntity.type === "HealthcareFacility" ||
                selectedEntity.type === "EducationFacility" ||
                selectedEntity.type === "EmergencyFacility" ||
                selectedEntity.type === "PublicFacility") && (
                <div className="space-y-2 border-t border-border-subtle pt-3">
                  <div className="label-caps">Editable Massing & Façade</div>
                  <label className="block space-y-1">
                    <span className="text-ink-muted text-[11px]">
                      Height (m) — {Number(selectedEntity.properties.floors ?? 0)} floors
                    </span>
                    <input
                      type="number"
                      min={3.4}
                      max={180}
                      step={3.4}
                      value={Number(selectedEntity.properties.heightM ?? 10)}
                      onChange={(e) =>
                        updateEntityProperties(
                          selectedEntity.id,
                          { heightM: Math.max(3.4, Number(e.target.value) || 3.4) },
                          `Adjusted height of ${selectedEntity.name}`
                        )
                      }
                      className="input-field font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-ink-muted text-[11px]">Land Use</span>
                    <select
                      value={String(selectedEntity.properties.landUse ?? "mixed_use")}
                      onChange={(e) => updateEntityProperties(selectedEntity.id, { landUse: e.target.value })}
                      className="input-field"
                    >
                      <option value="residential">Residential</option>
                      <option value="mixed_use">Mixed-Use</option>
                      <option value="commercial">Commercial</option>
                      <option value="civic">Civic</option>
                      <option value="institutional">Institutional</option>
                      <option value="industrial">Industrial</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-ink-muted text-[11px]">Roof Strategy</span>
                    <select
                      value={String(selectedEntity.properties.roofType ?? "flat_solar")}
                      onChange={(e) => updateEntityProperties(selectedEntity.id, { roofType: e.target.value })}
                      className="input-field"
                    >
                      <option value="flat_solar">Solar PV Array</option>
                      <option value="flat_green">Sedum Green Roof</option>
                      <option value="stepped">Stepped Terrace</option>
                      <option value="courtyard">Courtyard</option>
                      <option value="pitched">Pitched</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-ink-muted text-[11px]">Façade Color</span>
                    <input
                      type="color"
                      value={String(selectedEntity.properties.colorHex ?? "#c9b8a3")}
                      onChange={(e) => updateEntityProperties(selectedEntity.id, { colorHex: e.target.value })}
                      className="w-full h-7 bg-surface-inset border border-border-subtle rounded cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[11px] text-ink-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedEntity.properties.shadingDevices)}
                      onChange={(e) => updateEntityProperties(selectedEntity.id, { shadingDevices: e.target.checked })}
                    />
                    Horizontal brise-soleil shading
                  </label>
                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[10px]">
                    <div className="bg-surface-inset p-1.5 rounded border border-border-subtle">
                      <div className="text-ink-muted">Footprint</div>
                      <div>{Number(selectedEntity.properties.footprintAreaM2 ?? 0).toLocaleString()} m²</div>
                    </div>
                    <div className="bg-surface-inset p-1.5 rounded border border-border-subtle">
                      <div className="text-ink-muted">Est. GFA</div>
                      <div>{Number(selectedEntity.properties.gfaM2 ?? 0).toLocaleString()} m²</div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 border-t border-border-subtle pt-3">
                <div className="label-caps flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-accent-sky" /> Controlled Edit Command
                </div>
                <textarea
                  rows={2}
                  value={aiCommand}
                  onChange={(e) => setAiCommand(e.target.value)}
                  placeholder='e.g. "6 floors terracotta mixed-use with solar roof and shading"'
                  className="input-field text-[11px]"
                />
                <button
                  type="button"
                  disabled={!aiCommand.trim()}
                  onClick={() => {
                    const msg = applyControlledAiEdit(selectedEntity.id, aiCommand);
                    setAiFeedback(msg);
                    setAiCommand("");
                  }}
                  className="btn-primary w-full justify-center !py-1.5 text-[11px]"
                >
                  Apply to Selected Only
                </button>
                {aiFeedback && <p className="text-[10px] text-accent-sky leading-snug">{aiFeedback}</p>}
              </div>

              <div className="flex gap-1.5 border-t border-border-subtle pt-3">
                <button
                  type="button"
                  onClick={() => {
                    regenerateObject(selectedEntity.id);
                    setStatusNotice(`Regenerated ${selectedEntity.name} only (siblings preserved).`);
                  }}
                  className="btn-secondary flex-1 justify-center !py-1 text-[11px]"
                >
                  <RefreshCw className="w-3 h-3" /> Regen Obj
                </button>
                <button
                  type="button"
                  disabled={selectedEntity.type === "City" || selectedEntity.type === "GeographicBoundary"}
                  onClick={deleteSelectedEntity}
                  className="btn-secondary !px-2 !py-1 text-accent-rose hover:border-accent-rose/50"
                  title="Delete selected object"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="border-t border-border-subtle pt-3 space-y-1 text-[11px]">
                <div className="label-caps">Provenance & Validation</div>
                <div className="bg-surface-inset border border-border-subtle rounded p-2 space-y-1 font-mono text-[10px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Source</span>
                    <span className="text-right truncate">{selectedEntity.provenance.sourceName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">License</span>
                    <span>{selectedEntity.provenance.license}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Quality</span>
                    <ProvenanceBadge
                      tone={
                        selectedEntity.provenance.quality === "verified"
                          ? "verified"
                          : selectedEntity.provenance.quality === "incomplete"
                            ? "incomplete"
                            : "estimated"
                      }
                      label={selectedEntity.provenance.quality}
                    />
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Confidence</span>
                    <span>{Math.round(selectedEntity.provenance.confidence * 100)}%</span>
                  </div>
                </div>
                {selectedEntity.validationState.messages.length > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded p-2 space-y-0.5 text-[10px] text-amber-200">
                    {selectedEntity.validationState.messages.map((m, i) => (
                      <div key={i}>• {m}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* BOTTOM PANEL: Warnings, Versions, Simulation Summary, Jobs */}
      <div className="h-44 shrink-0 border-t border-border-subtle bg-surface-panel flex flex-col overflow-hidden">
        <div className="h-9 px-3 border-b border-border-subtle flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => setBottomTab("simulation")}
              className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                bottomTab === "simulation" ? "bg-surface-elevated text-ink-primary" : "text-ink-muted hover:text-ink-secondary"
              }`}
            >
              <Activity className="w-3 h-3 text-accent-sky" />
              4-Pillar Snapshot
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("warnings")}
              className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                bottomTab === "warnings" ? "bg-surface-elevated text-ink-primary" : "text-ink-muted hover:text-ink-secondary"
              }`}
            >
              <AlertTriangle className="w-3 h-3 text-accent-amber" />
              Warnings ({warnings.length})
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("history")}
              className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                bottomTab === "history" ? "bg-surface-elevated text-ink-primary" : "text-ink-muted hover:text-ink-secondary"
              }`}
            >
              <History className="w-3 h-3" />
              Versions ({project.versions.length})
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("jobs")}
              className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                bottomTab === "jobs" ? "bg-surface-elevated text-ink-primary" : "text-ink-muted hover:text-ink-secondary"
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-accent-emerald" />
              Pipeline Jobs ({project.jobs.length})
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {lastSavedAt && (
              <span className="hidden lg:inline font-mono text-[10px] text-ink-muted mr-1">
                Saved {new Date(lastSavedAt).toLocaleTimeString()}
              </span>
            )}
            <input
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="Snapshot label..."
              className="input-field !py-0.5 !text-[11px] w-36"
            />
            <button
              type="button"
              onClick={() => {
                saveVersionSnapshot(snapshotLabel || `Snapshot v${project.versions.length + 1}`);
                setSnapshotLabel("");
                setStatusNotice("Committed immutable CityVersion snapshot to IndexedDB.");
              }}
              className="btn-secondary !py-0.5 !px-2 text-[11px]"
            >
              Save Version
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2 text-xs">
          {bottomTab === "warnings" &&
            (warnings.length === 0 ? (
              <div className="text-accent-emerald font-mono text-[11px]">
                All {project.entities.length} canonical entities passed current quality checks.
              </div>
            ) : (
              <div className="space-y-1">
                {warnings.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => selectEntity(w.id)}
                    className="w-full text-left flex items-center justify-between px-2 py-1 rounded hover:bg-surface-elevated text-[11px]"
                  >
                    <span className="font-medium text-ink-primary">
                      {w.name}:{" "}
                      <span className="text-ink-secondary font-normal">
                        {w.validationState.messages.join(" · ")}
                      </span>
                    </span>
                    <ProvenanceBadge
                      tone={w.validationState.status === "error" ? "critical" : "caution"}
                      label={w.validationState.status}
                    />
                  </button>
                ))}
              </div>
            ))}

          {bottomTab === "history" && (
            <div className="space-y-1">
              {[...project.versions].reverse().map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between px-2 py-1 rounded bg-surface-inset border border-border-subtle text-[11px]"
                >
                  <div>
                    <span className="font-mono text-accent-sky mr-2">v{v.versionNumber}</span>
                    <span className="font-medium">{v.label}</span>
                    <span className="text-ink-muted ml-2">({v.summary})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      restoreVersion(v.id);
                      setStatusNotice(`Restored version v${v.versionNumber}.`);
                    }}
                    className="btn-secondary !py-0.5 !px-2 text-[10px]"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}

          {bottomTab === "simulation" && project.simulation && (
            <div className="space-y-2 pt-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-ink-muted">
                <span>
                  Last run: {new Date(project.simulation.ranAt).toLocaleString()} · Pop est.{" "}
                  {project.simulation.populationEstimate.toLocaleString()} · Waste{" "}
                  {project.simulation.waste.generatedTpd} t/d (coll {project.simulation.waste.collectedTpd} / gap{" "}
                  {project.simulation.waste.uncollectedGapTpd} / leachate{" "}
                  {project.simulation.waste.estimatedLeachateM3PerDay} m³/d)
                </span>
                <button
                  type="button"
                  onClick={triggerRerunSimulation}
                  className="text-accent-sky hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Re-Run Now
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  ["Engineering Feasibility", project.simulation.pillars.engineeringFeasibility],
                  ["Environmental Sustainability", project.simulation.pillars.environmentalSustainability],
                  ["Human-Centred Experience", project.simulation.pillars.humanCentredExperience],
                  ["Architectural Quality", project.simulation.pillars.architecturalQuality],
                ].map(([label, val]) => (
                  <div key={String(label)} className="bg-surface-inset border border-border-subtle rounded p-2">
                    <div className="text-[10px] text-ink-muted uppercase tracking-wider">{label}</div>
                    <div className="font-mono text-base font-semibold text-ink-primary mt-0.5">
                      {val}
                      <span className="text-xs text-ink-muted">/100</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {bottomTab === "jobs" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-1.5">
              {project.jobs.map((j) => (
                <div key={j.id} className="bg-surface-inset border border-border-subtle rounded px-2 py-1 text-[10px]">
                  <div className="font-mono text-accent-emerald">
                    {j.stage} · {j.progressPct}%
                  </div>
                  <div className="text-ink-secondary truncate">{j.messages[0]}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
