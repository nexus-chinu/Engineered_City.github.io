"use client";

import { create } from "zustand";
import { createBlankSpecification } from "../city-model/defaults";
import {
  CityEntity,
  CitySpecification,
  CityVersion,
  DigitalCityProject,
  Point2D,
  RealWorldSnapshot,
  Scenario,
} from "../city-model/types";
import { polygonAreaM2, validateCityEntities } from "../city-model/validator";
import { generateDigitalCity, regenerateSingleEntity } from "../generator/pipeline";
import { runFullSimulation } from "../simulation/engine";

const STORAGE_KEY = "engineered_city_workspace_v1";

export interface LayerVisibility {
  terrain: boolean;
  water: boolean;
  roads: boolean;
  footpaths: boolean;
  bridges: boolean;
  transit: boolean;
  parcels: boolean;
  buildings: boolean;
  parks: boolean;
  infrastructure: boolean;
  grid: boolean;
}

export const DEFAULT_LAYERS: LayerVisibility = {
  terrain: true,
  water: true,
  roads: true,
  footpaths: true,
  bridges: true,
  transit: true,
  parcels: false,
  buildings: true,
  parks: true,
  infrastructure: true,
  grid: true,
};

interface HistoryEntry {
  entities: CityEntity[];
  label: string;
}

interface CityWorkspaceState {
  hydrated: boolean;
  projects: DigitalCityProject[];
  activeProjectId: string | null;
  selectedEntityId: string | null;
  layers: LayerVisibility;
  past: HistoryEntry[];
  future: HistoryEntry[];
  lastSavedAt: string | null;
  saveStatus: "saved" | "saving" | "unsaved" | "error";

  hydrate: () => void;
  getActiveProject: () => DigitalCityProject | null;
  setActiveProject: (projectId: string) => void;
  createProject: (spec: CitySpecification, realWorldSnapshot?: RealWorldSnapshot | null) => DigitalCityProject;
  deleteProject: (projectId: string) => void;
  importProjectJson: (raw: string) => { ok: boolean; error?: string };

  selectEntity: (id: string | null) => void;
  toggleLayer: (layer: keyof LayerVisibility) => void;

  updateEntityProperties: (entityId: string, patch: Record<string, unknown>, label?: string) => void;
  regenerateObject: (entityId: string) => void;
  addNewBlockEntity: (kind: "Building" | "GreenSpace") => void;
  deleteSelectedEntity: () => void;
  applyControlledAiEdit: (entityId: string, instruction: string) => string;

  undo: () => void;
  redo: () => void;

  runValidation: () => { warningCount: number; errorCount: number };
  runSimulationNow: () => void;
  saveVersionSnapshot: (label: string, summary?: string) => void;
  restoreVersion: (versionId: string) => void;

  createScenarioBranch: (name: string, description: string, specPatch: Partial<CitySpecification>) => void;
  switchScenario: (scenarioId: string) => void;
  persistNow: () => void;
}

function safeSave(projects: DigitalCityProject[], activeProjectId: string | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    const payload = JSON.stringify({ projects, activeProjectId, savedAt: new Date().toISOString() });
    window.localStorage.setItem(STORAGE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

function makeSeedProjects(): DigitalCityProject[] {
  const fictionalSpec = createBlankSpecification("fictional_generation");
  const fictional = generateDigitalCity({ projectId: "prj-solstice-demo", spec: fictionalSpec });

  const realSpec = createBlankSpecification("real_world_redevelopment");
  realSpec.seed = 3073;
  realSpec.geography.hasRiver = false;
  realSpec.geography.terrainPreset = "temperate";
  realSpec.aesthetics.facadePalette = "concrete_civic";
  realSpec.aesthetics.roofStrategy = "flat_green";
  const realWorld = generateDigitalCity({ projectId: "prj-chandigarh-demo", spec: realSpec });

  return [fictional, realWorld];
}

function pushAudit(project: DigitalCityProject, action: string, detail: string, entityId?: string): DigitalCityProject {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    auditLog: [
      {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actor: project.ownerId,
        action,
        entityId,
        detail,
      },
      ...project.auditLog.slice(0, 120),
    ],
  };
}

export const useCityStore = create<CityWorkspaceState>((set, get) => ({
  hydrated: false,
  projects: [],
  activeProjectId: null,
  selectedEntityId: null,
  layers: DEFAULT_LAYERS,
  past: [],
  future: [],
  lastSavedAt: null,
  saveStatus: "saved",

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          projects?: DigitalCityProject[];
          activeProjectId?: string | null;
          savedAt?: string;
        };
        if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
          set({
            hydrated: true,
            projects: parsed.projects,
            activeProjectId: parsed.activeProjectId ?? parsed.projects[0].id,
            lastSavedAt: parsed.savedAt ?? null,
            saveStatus: "saved",
          });
          return;
        }
      }
    } catch {
      // Corrupt local storage falls back cleanly to starter template
    }
    const starters = makeSeedProjects();
    safeSave(starters, starters[0].id);
    set({
      hydrated: true,
      projects: starters,
      activeProjectId: starters[0].id,
      lastSavedAt: new Date().toISOString(),
      saveStatus: "saved",
    });
  },

  getActiveProject: () => {
    const { projects, activeProjectId } = get();
    return projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;
  },

  setActiveProject: (projectId) => {
    set((state) => {
      safeSave(state.projects, projectId);
      return { activeProjectId: projectId, selectedEntityId: null, past: [], future: [] };
    });
  },

  createProject: (spec, realWorldSnapshot = null) => {
    const created = generateDigitalCity({ spec, realWorldSnapshot });
    set((state) => {
      const projects = [created, ...state.projects];
      const ok = safeSave(projects, created.id);
      return {
        projects,
        activeProjectId: created.id,
        selectedEntityId: null,
        past: [],
        future: [],
        lastSavedAt: new Date().toISOString(),
        saveStatus: ok ? "saved" : "error",
      };
    });
    return created;
  },

  deleteProject: (projectId) => {
    set((state) => {
      const projects = state.projects.filter((p) => p.id !== projectId);
      const nextId = state.activeProjectId === projectId ? (projects[0]?.id ?? null) : state.activeProjectId;
      safeSave(projects, nextId);
      return { projects, activeProjectId: nextId, selectedEntityId: null, past: [], future: [] };
    });
  },

  importProjectJson: (raw) => {
    try {
      const parsed = JSON.parse(raw) as DigitalCityProject;
      if (!parsed.id || !parsed.name || !Array.isArray(parsed.entities) || !parsed.spec) {
        return { ok: false, error: "Invalid Digital City Model JSON structure." };
      }
      const imported: DigitalCityProject = {
        ...parsed,
        id: `imp-${Date.now().toString(36)}`,
        name: `${parsed.name} (Imported)`,
        updatedAt: new Date().toISOString(),
      };
      set((state) => {
        const projects = [imported, ...state.projects];
        safeSave(projects, imported.id);
        return { projects, activeProjectId: imported.id, selectedEntityId: null, past: [], future: [] };
      });
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not parse JSON file." };
    }
  },

  selectEntity: (id) => set({ selectedEntityId: id }),

  toggleLayer: (layer) => set((state) => ({ layers: { ...state.layers, [layer]: !state.layers[layer] } })),

  updateEntityProperties: (entityId, patch, label = "Edited entity properties") => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const now = new Date().toISOString();
      const updatedEntities = current.entities.map((e) => {
        if (e.id !== entityId) return e;
        const nextProps = { ...e.properties, ...patch };
        let nextGeom = e.geometry;
        if (e.geometry.kind === "Polygon" && typeof patch.heightM === "number") {
          nextGeom = { ...e.geometry, height: patch.heightM };
          const area = polygonAreaM2(e.geometry.coordinates);
          const floors = Math.max(1, Math.round(patch.heightM / 3.4));
          nextProps.floors = floors;
          nextProps.footprintAreaM2 = Number(area.toFixed(0));
          nextProps.gfaM2 = Number((area * floors).toFixed(0));
        }
        return {
          ...e,
          status: (typeof patch.status === "string" ? patch.status : "Proposed") as CityEntity["status"],
          name: typeof patch.name === "string" ? patch.name : e.name,
          generationVersion: e.generationVersion + 1,
          geometry: nextGeom,
          properties: nextProps,
          updatedAt: now,
        };
      });
      const updatedProject = pushAudit(
        { ...current, entities: updatedEntities },
        "entity.updated",
        label,
        entityId
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      const ok = safeSave(projects, current.id);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label }],
        future: [],
        lastSavedAt: now,
        saveStatus: ok ? "saved" : "error",
      };
    });
  },

  regenerateObject: (entityId) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const updatedEntities = current.entities.map((e) =>
        e.id === entityId ? regenerateSingleEntity(e, state.past.length + 1) : e
      );
      const updatedProject = pushAudit(
        { ...current, entities: updatedEntities },
        "entity.regenerated",
        `Regenerated object ${entityId} without rebuilding neighbourhood.`,
        entityId
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      const ok = safeSave(projects, current.id);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Regen ${entityId}` }],
        future: [],
        lastSavedAt: new Date().toISOString(),
        saveStatus: ok ? "saved" : "error",
      };
    });
  },

  addNewBlockEntity: (kind) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const city = current.entities.find((e) => e.type === "City");
      const now = new Date().toISOString();
      const idx = current.entities.filter((e) => e.type === kind).length + 1;
      const id = `${kind === "Building" ? "bld-man" : "park-man"}-${idx}-${Date.now().toString(36).slice(-3)}`;
      const cx = (idx % 5) * 32 - 64;
      const cz = Math.floor((idx % 20) / 5) * 28 - 40;
      const hw = kind === "Building" ? 11 : 18;
      const hd = kind === "Building" ? 10 : 15;
      const coords: Point2D[] = [
        [cx - hw, cz - hd],
        [cx + hw, cz - hd],
        [cx + hw, cz + hd],
        [cx - hw, cz + hd],
      ];
      const newEntity: CityEntity = {
        id,
        name: kind === "Building" ? `Manual Proposed Building ${idx}` : `Manual Pocket Park ${idx}`,
        type: kind,
        parentId: city?.id ?? null,
        status: "Proposed",
        creationMethod: "manual",
        crs: city?.crs ?? { code: "EPSG:4326", originLat: 0, originLon: 0, unit: "meters" },
        geometry: {
          kind: "Polygon",
          coordinates: coords,
          elevation: 0.4,
          height: kind === "Building" ? 17 : 0.3,
        },
        provenance: {
          sourceName: "Manual Studio Edit",
          organization: "Local Workspace User",
          collectedAt: now,
          license: "Project-owned",
          crs: "EPSG:4326 local meters",
          quality: "estimated",
          confidence: 0.8,
          processingHistory: ["Added manually in City Studio"],
        },
        inputParameters: { manualPlacement: [cx, cz] },
        generationVersion: 1,
        properties:
          kind === "Building"
            ? {
                landUse: "mixed_use",
                floors: 5,
                heightM: 17,
                footprintAreaM2: hw * 2 * hd * 2,
                gfaM2: hw * 2 * hd * 2 * 5,
                facadeStyle: "modern_timber",
                roofType: "flat_solar",
                shadingDevices: true,
                colorHex: "#c9ab85",
              }
            : {
                parkType: "pocket_plaza",
                areaM2: hw * 2 * hd * 2,
                canopyPct: 50,
                treeCount: 14,
              },
        validationState: { status: "unvalidated", messages: [] },
        createdAt: now,
        updatedAt: now,
      };
      const updatedProject = pushAudit(
        { ...current, entities: [...current.entities, newEntity] },
        "entity.added",
        `Added ${newEntity.name}`,
        id
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return {
        projects,
        selectedEntityId: id,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Add ${kind}` }],
        future: [],
        lastSavedAt: now,
        saveStatus: "saved",
      };
    });
  },

  deleteSelectedEntity: () => {
    set((state) => {
      const { selectedEntityId } = state;
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current || !selectedEntityId) return state;
      const target = current.entities.find((e) => e.id === selectedEntityId);
      if (!target || target.type === "City" || target.type === "GeographicBoundary") return state;
      const updatedProject = pushAudit(
        { ...current, entities: current.entities.filter((e) => e.id !== selectedEntityId) },
        "entity.deleted",
        `Removed ${target.name}`,
        selectedEntityId
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return {
        projects,
        selectedEntityId: null,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Delete ${target.name}` }],
        future: [],
        lastSavedAt: new Date().toISOString(),
        saveStatus: "saved",
      };
    });
  },

  applyControlledAiEdit: (entityId, instruction) => {
    const q = instruction.toLowerCase();
    const patch: Record<string, unknown> = {};
    const notes: string[] = [];

    const floorMatch = q.match(/(\d+)\s*(floor|storey|story|level)/);
    if (floorMatch) {
      const fl = Math.max(1, Math.min(35, Number(floorMatch[1])));
      patch.floors = fl;
      patch.heightM = Number((fl * 3.4).toFixed(1));
      notes.push(`${fl} floors (${patch.heightM} m)`);
    } else if (q.includes("taller") || q.includes("higher")) {
      const target = get().getActiveProject()?.entities.find((e) => e.id === entityId);
      const nextFl = Math.min(30, Number(target?.properties.floors ?? 4) + 2);
      patch.floors = nextFl;
      patch.heightM = Number((nextFl * 3.4).toFixed(1));
      notes.push(`raised to ${nextFl} floors`);
    } else if (q.includes("lower") || q.includes("shorter")) {
      const target = get().getActiveProject()?.entities.find((e) => e.id === entityId);
      const nextFl = Math.max(2, Number(target?.properties.floors ?? 4) - 2);
      patch.floors = nextFl;
      patch.heightM = Number((nextFl * 3.4).toFixed(1));
      notes.push(`lowered to ${nextFl} floors`);
    }

    if (q.includes("mixed")) { patch.landUse = "mixed_use"; notes.push("mixed-use"); }
    else if (q.includes("residential") || q.includes("housing")) { patch.landUse = "residential"; notes.push("residential"); }
    else if (q.includes("commercial") || q.includes("office")) { patch.landUse = "commercial"; notes.push("commercial"); }
    else if (q.includes("civic") || q.includes("public")) { patch.landUse = "civic"; notes.push("civic"); }

    if (q.includes("solar") || q.includes("pv")) { patch.roofType = "flat_solar"; notes.push("solar PV roof"); }
    else if (q.includes("green roof") || q.includes("garden")) { patch.roofType = "flat_green"; notes.push("green roof"); }
    else if (q.includes("step")) { patch.roofType = "stepped"; notes.push("stepped roof"); }

    if (q.includes("timber") || q.includes("wood")) { patch.facadeStyle = "modern_timber"; patch.colorHex = "#caa882"; notes.push("timber façade"); }
    else if (q.includes("terracotta") || q.includes("brick")) { patch.facadeStyle = "terracotta_brise_soleil"; patch.colorHex = "#b86b52"; notes.push("terracotta façade"); }
    else if (q.includes("limestone") || q.includes("stone")) { patch.facadeStyle = "limestone_grid"; patch.colorHex = "#d6cfc2"; notes.push("limestone façade"); }
    else if (q.includes("glass") || q.includes("glazed")) { patch.facadeStyle = "glazed_louvre"; patch.colorHex = "#7aa2ba"; notes.push("glazed louvre façade"); }

    if (q.includes("shading") || q.includes("shade") || q.includes("louvre") || q.includes("brise")) {
      patch.shadingDevices = true;
      notes.push("solar shading enabled");
    }

    if (notes.length === 0) {
      return "No structured change detected. Try specifying floors, land use, material (timber/terracotta/limestone/glass), roof (solar/green/stepped), or shading.";
    }
    get().updateEntityProperties(entityId, patch, `Rule-based edit: ${notes.join(", ")}`);
    return `Applied structured rule-based edit (no external LLM): ${notes.join(", ")}.`;
  },

  undo: () => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current || state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      const updated = { ...current, entities: prev.entities, updatedAt: new Date().toISOString() };
      const projects = state.projects.map((p) => (p.id === current.id ? updated : p));
      safeSave(projects, current.id);
      return {
        projects,
        past: state.past.slice(0, -1),
        future: [{ entities: current.entities, label: prev.label }, ...state.future.slice(0, 24)],
      };
    });
  },

  redo: () => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current || state.future.length === 0) return state;
      const next = state.future[0];
      const updated = { ...current, entities: next.entities, updatedAt: new Date().toISOString() };
      const projects = state.projects.map((p) => (p.id === current.id ? updated : p));
      safeSave(projects, current.id);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label: next.label }],
        future: state.future.slice(1),
      };
    });
  },

  runValidation: () => {
    const current = get().getActiveProject();
    if (!current) return { warningCount: 0, errorCount: 0 };
    const { report, updatedEntities } = validateCityEntities(current.entities);
    set((state) => {
      const updatedProject = pushAudit(
        { ...current, entities: updatedEntities },
        "validation.run",
        `Quality check: ${report.validCount} valid, ${report.warningCount} warnings, ${report.errorCount} errors.`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saved" };
    });
    return { warningCount: report.warningCount, errorCount: report.errorCount };
  },

  runSimulationNow: () => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const sim = runFullSimulation({
        projectId: current.id,
        scenarioId: current.activeScenarioId,
        cityVersion: current.versions.length,
        spec: current.spec,
        entities: current.entities,
        realWorldSnapshot: current.realWorldSnapshot,
      });
      const updatedScenarios = current.scenarios.map((s) =>
        s.id === current.activeScenarioId ? { ...s, simulation: sim } : s
      );
      const updatedProject = pushAudit(
        { ...current, simulation: sim, scenarios: updatedScenarios },
        "simulation.run",
        `Executed 7-domain simulation (pop est. ${sim.populationEstimate.toLocaleString()}, waste ${sim.waste.generatedTpd} t/d).`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saved" };
    });
  },

  saveVersionSnapshot: (label, summary) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const nextNum = current.versions.length + 1;
      const buildings = current.entities.filter((e) => e.type === "Building");
      const totalGfaM2 = buildings.reduce((sum, b) => sum + Number(b.properties.gfaM2 ?? 0), 0);
      const parkAreaM2 = current.entities
        .filter((e) => e.type === "GreenSpace")
        .reduce((sum, p) => sum + Number(p.properties.areaM2 ?? 0), 0);
      const ver: CityVersion = {
        id: `ver-${Date.now().toString(36)}`,
        versionNumber: nextNum,
        label: label || `v${nextNum} Snapshot`,
        summary: summary || `${buildings.length} buildings, ${totalGfaM2.toLocaleString()} m² GFA`,
        createdAt: new Date().toISOString(),
        entityCount: current.entities.length,
        buildingCount: buildings.length,
        parkAreaM2,
        totalGfaM2,
        scenarioId: current.activeScenarioId,
        entitiesSnapshot: current.entities,
      };
      const updatedProject = pushAudit(
        { ...current, versions: [...current.versions, ver] },
        "version.saved",
        `Saved CityVersion v${nextNum}: ${ver.label}`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saved" };
    });
  },

  restoreVersion: (versionId) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const ver = current.versions.find((v) => v.id === versionId);
      if (!ver) return state;
      const updatedProject = pushAudit(
        { ...current, entities: ver.entitiesSnapshot },
        "version.restored",
        `Restored CityVersion v${ver.versionNumber}: ${ver.label}`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Before restore v${ver.versionNumber}` }],
        future: [],
      };
    });
  },

  createScenarioBranch: (name, description, specPatch) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const mergedSpec: CitySpecification = {
        ...current.spec,
        ...specPatch,
        infrastructure: { ...current.spec.infrastructure, ...specPatch.infrastructure },
        urbanForm: { ...current.spec.urbanForm, ...specPatch.urbanForm },
        mobility: { ...current.spec.mobility, ...specPatch.mobility },
        environment: { ...current.spec.environment, ...specPatch.environment },
      };
      const scnId = `scn-${Date.now().toString(36)}`;
      const sim = runFullSimulation({
        projectId: current.id,
        scenarioId: scnId,
        cityVersion: current.versions.length,
        spec: mergedSpec,
        entities: current.entities,
        realWorldSnapshot: current.realWorldSnapshot,
      });
      const scn: Scenario = {
        id: scnId,
        name,
        description,
        createdAt: new Date().toISOString(),
        spec: mergedSpec,
        simulation: sim,
      };
      const updatedProject = pushAudit(
        {
          ...current,
          activeScenarioId: scnId,
          spec: mergedSpec,
          simulation: sim,
          scenarios: [...current.scenarios, scn],
        },
        "scenario.created",
        `Created scenario "${name}" and evaluated simulation metrics.`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saved" };
    });
  },

  switchScenario: (scenarioId) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const target = current.scenarios.find((s) => s.id === scenarioId);
      if (!target) return state;
      const updatedProject = {
        ...current,
        activeScenarioId: scenarioId,
        spec: target.spec,
        simulation: target.simulation ?? current.simulation,
        updatedAt: new Date().toISOString(),
      };
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      safeSave(projects, current.id);
      return { projects };
    });
  },

  persistNow: () => {
    const state = get();
    const ok = safeSave(state.projects, state.activeProjectId);
    set({ lastSavedAt: new Date().toISOString(), saveStatus: ok ? "saved" : "error" });
  },
}));
