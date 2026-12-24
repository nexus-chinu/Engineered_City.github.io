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
import { readWorkspaceFromIDB, writeWorkspaceToIDB } from "./idbStorage";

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
  hydrating: boolean;
  storageBackend: "indexeddb" | "localstorage" | "memory";
  storageError: string | null;
  projects: DigitalCityProject[];
  activeProjectId: string | null;
  selectedEntityId: string | null;
  layers: LayerVisibility;
  past: HistoryEntry[];
  future: HistoryEntry[];
  lastSavedAt: string | null;
  saveStatus: "saved" | "saving" | "unsaved" | "error";

  hydrate: (forceReload?: boolean) => void;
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
  runSimulationNow: () => { ranAt: string; populationEstimate: number } | null;
  saveVersionSnapshot: (label: string, summary?: string) => void;
  restoreVersion: (versionId: string) => void;

  createScenarioBranch: (name: string, description: string, specPatch: Partial<CitySpecification>) => void;
  switchScenario: (scenarioId: string) => void;
  persistNow: () => void;
}

/**
 * Non-destructive project repair: preserves EVERY existing entity (e.g. all 245 entities)
 * while backfilling any missing optional metadata, simulation, scenarios, or auditLog arrays.
 */
export function normalizeLoadedProject(raw: DigitalCityProject): DigitalCityProject | null {
  if (!raw || !raw.id || !Array.isArray(raw.entities) || raw.entities.length === 0) {
    return null;
  }
  const now = new Date().toISOString();
  const baseSpec = raw.spec ?? createBlankSpecification(raw.mode ?? "fictional_generation");
  const defaults = createBlankSpecification(baseSpec.mode ?? raw.mode ?? "fictional_generation");
  const normalizedSpec: CitySpecification = {
    ...defaults,
    ...baseSpec,
    geography: {
      ...defaults.geography,
      ...(baseSpec.geography ?? {}),
    },
    climate: { ...(baseSpec.climate ?? {}) },
    environment: { ...(baseSpec.environment ?? {}) },
    population: { ...(baseSpec.population ?? {}) },
    urbanForm: { ...(baseSpec.urbanForm ?? {}) },
    mobility: { ...(baseSpec.mobility ?? {}) },
    infrastructure: { ...(baseSpec.infrastructure ?? {}) },
    humanExperience: { ...(baseSpec.humanExperience ?? {}) },
    aesthetics: {
      ...defaults.aesthetics,
      ...(baseSpec.aesthetics ?? {}),
    },
    budgetAndConstraints: { ...(baseSpec.budgetAndConstraints ?? {}) },
  };

  const entities = raw.entities.filter((e) => e && e.id && e.geometry);
  const scenarioId = raw.activeScenarioId || raw.scenarios?.[0]?.id || `scn-recovered-${raw.id}`;
  const simulation =
    raw.simulation ??
    runFullSimulation({
      projectId: raw.id,
      scenarioId,
      cityVersion: Math.max(1, raw.versions?.length ?? 1),
      spec: normalizedSpec,
      entities,
      realWorldSnapshot: raw.realWorldSnapshot ?? null,
    });

  return {
    ...raw,
    schemaVersion: "1.0.0",
    name: raw.name || normalizedSpec.projectName || "Recovered City Project",
    description: raw.description ?? "",
    mode: raw.mode ?? normalizedSpec.mode,
    scale: raw.scale ?? normalizedSpec.scale,
    ownerId: raw.ownerId || "local-workspace-user",
    persistenceMode: "local_browser",
    activeScenarioId: scenarioId,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
    spec: normalizedSpec,
    entities,
    materials: Array.isArray(raw.materials) ? raw.materials : [],
    scenarios:
      Array.isArray(raw.scenarios) && raw.scenarios.length > 0
        ? raw.scenarios
        : [
            {
              id: scenarioId,
              name: "Baseline Scenario",
              description: "Recovered baseline scenario.",
              createdAt: raw.createdAt || now,
              spec: normalizedSpec,
              simulation,
            },
          ],
    simulation,
    jobs: Array.isArray(raw.jobs) ? raw.jobs : [],
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : [],
  };
}

function safeSaveLocalSlim(projects: DigitalCityProject[], activeProjectId: string | null): boolean {
  if (typeof window === "undefined") return false;
  const savedAt = new Date().toISOString();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ projects, activeProjectId, savedAt }));
    return true;
  } catch {
    try {
      // Preserve ALL active entities intact; only trim duplicated older version snapshots on quota limit
      const slim = projects.map((p) => ({
        ...p,
        versions: p.versions.slice(-2).map((v, idx, arr) => ({
          ...v,
          entitiesSnapshot: idx === arr.length - 1 ? v.entitiesSnapshot : [],
        })),
      }));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ projects: slim, activeProjectId, savedAt }));
      return true;
    } catch {
      return false;
    }
  }
}

let hydrateInFlight = false;

function schedulePersist(
  projects: DigitalCityProject[],
  activeProjectId: string | null,
  set: (partial: Partial<CityWorkspaceState>) => void
): void {
  const savedAt = new Date().toISOString();
  if (typeof window === "undefined") return;

  const localOk = safeSaveLocalSlim(projects, activeProjectId);

  writeWorkspaceToIDB({ projects, activeProjectId, savedAt, schemaVersion: 1 })
    .then((idbOk) => {
      if (idbOk) {
        set({ storageBackend: "indexeddb", storageError: null, saveStatus: "saved", lastSavedAt: savedAt });
      } else if (localOk) {
        set({
          storageBackend: "localstorage",
          storageError: "IndexedDB unavailable; using browser localStorage fallback (~5 MB limit).",
          saveStatus: "saved",
          lastSavedAt: savedAt,
        });
      } else {
        set({
          storageBackend: "memory",
          storageError: "Browser storage blocked or full. Export Canonical DCM JSON to avoid losing changes.",
          saveStatus: "error",
        });
      }
    })
    .catch((err) => {
      if (localOk) {
        set({
          storageBackend: "localstorage",
          storageError: `IndexedDB error (${err instanceof Error ? err.message : "unknown"}); saved backup to localStorage.`,
          saveStatus: "saved",
          lastSavedAt: savedAt,
        });
      } else {
        set({
          storageBackend: "memory",
          storageError: "Could not persist to IndexedDB or localStorage. Export JSON immediately.",
          saveStatus: "error",
        });
      }
    });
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
  hydrating: false,
  storageBackend: "localstorage",
  storageError: null,
  projects: [],
  activeProjectId: null,
  selectedEntityId: null,
  layers: DEFAULT_LAYERS,
  past: [],
  future: [],
  lastSavedAt: null,
  saveStatus: "saved",

  hydrate: (forceReload = false) => {
    if (typeof window === "undefined") return;
    if ((get().hydrated && !forceReload) || hydrateInFlight) return;
    hydrateInFlight = true;
    set({ hydrating: true, storageError: null });

    const finishWith = (
      projects: DigitalCityProject[],
      activeProjectId: string | null,
      savedAt: string | null,
      backend: "indexeddb" | "localstorage" | "memory",
      error: string | null = null
    ) => {
      const normalized = projects
        .map((p) => normalizeLoadedProject(p))
        .filter((p): p is DigitalCityProject => p !== null);

      if (normalized.length > 0) {
        const chosenId = normalized.some((p) => p.id === activeProjectId)
          ? activeProjectId
          : normalized[0].id;
        hydrateInFlight = false;
        set({
          hydrated: true,
          hydrating: false,
          projects: normalized,
          activeProjectId: chosenId,
          lastSavedAt: savedAt ?? new Date().toISOString(),
          saveStatus: error ? "error" : "saved",
          storageBackend: backend,
          storageError: error,
        });
        // Migrate existing localStorage projects cleanly into IndexedDB without altering any entity
        if (backend === "localstorage") {
          void writeWorkspaceToIDB({
            projects: normalized,
            activeProjectId: chosenId,
            savedAt: savedAt ?? new Date().toISOString(),
            schemaVersion: 1,
          })
            .then((ok) => {
              if (ok) set({ storageBackend: "indexeddb", storageError: null });
            })
            .catch(() => {
              // Retain localStorage copy safely
            });
        }
        return true;
      }
      return false;
    };

    const fallbackLocalThenSeed = () => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            projects?: DigitalCityProject[];
            activeProjectId?: string | null;
            savedAt?: string;
          };
          if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
            if (finishWith(parsed.projects, parsed.activeProjectId ?? null, parsed.savedAt ?? null, "localstorage")) {
              return;
            }
          }
        }
      } catch (err) {
        hydrateInFlight = false;
        const starters = makeSeedProjects();
        set({
          hydrated: true,
          hydrating: false,
          projects: starters,
          activeProjectId: starters[0].id,
          lastSavedAt: new Date().toISOString(),
          saveStatus: "error",
          storageBackend: "memory",
          storageError: `Failed reading saved localStorage (${err instanceof Error ? err.message : "corrupt JSON"}). Loaded clean starter projects.`,
        });
        return;
      }

      const starters = makeSeedProjects();
      hydrateInFlight = false;
      set({
        hydrated: true,
        hydrating: false,
        projects: starters,
        activeProjectId: starters[0].id,
        lastSavedAt: new Date().toISOString(),
        saveStatus: "saved",
        storageBackend: "indexeddb",
        storageError: null,
      });
      schedulePersist(starters, starters[0].id, set);
    };

    readWorkspaceFromIDB<DigitalCityProject>()
      .then((idbData) => {
        if (idbData && Array.isArray(idbData.projects) && idbData.projects.length > 0) {
          if (finishWith(idbData.projects, idbData.activeProjectId ?? null, idbData.savedAt ?? null, "indexeddb")) {
            return;
          }
        }
        fallbackLocalThenSeed();
      })
      .catch(() => {
        fallbackLocalThenSeed();
      });
  },

  getActiveProject: () => {
    const { projects, activeProjectId } = get();
    return projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;
  },

  setActiveProject: (projectId) => {
    set((state) => {
      schedulePersist(state.projects, projectId, set);
      return { activeProjectId: projectId, selectedEntityId: null, past: [], future: [], saveStatus: "saving" };
    });
  },

  createProject: (spec, realWorldSnapshot = null) => {
    const created = generateDigitalCity({ spec, realWorldSnapshot });
    set((state) => {
      const projects = [created, ...state.projects];
      schedulePersist(projects, created.id, set);
      return {
        projects,
        activeProjectId: created.id,
        selectedEntityId: null,
        past: [],
        future: [],
        lastSavedAt: new Date().toISOString(),
        saveStatus: "saving",
      };
    });
    return created;
  },

  deleteProject: (projectId) => {
    set((state) => {
      const projects = state.projects.filter((p) => p.id !== projectId);
      const nextId = state.activeProjectId === projectId ? (projects[0]?.id ?? null) : state.activeProjectId;
      schedulePersist(projects, nextId, set);
      return { projects, activeProjectId: nextId, selectedEntityId: null, past: [], future: [], saveStatus: "saving" };
    });
  },

  importProjectJson: (raw) => {
    try {
      const parsed = JSON.parse(raw) as DigitalCityProject;
      const normalized = normalizeLoadedProject(parsed);
      if (!normalized) {
        return { ok: false, error: "Invalid Digital City Model JSON structure or empty entities array." };
      }
      const imported: DigitalCityProject = {
        ...normalized,
        id: `imp-${Date.now().toString(36)}`,
        name: `${normalized.name} (Imported)`,
        updatedAt: new Date().toISOString(),
      };
      set((state) => {
        const projects = [imported, ...state.projects];
        schedulePersist(projects, imported.id, set);
        return { projects, activeProjectId: imported.id, selectedEntityId: null, past: [], future: [], saveStatus: "saving" };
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
      schedulePersist(projects, current.id, set);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label }],
        future: [],
        lastSavedAt: now,
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Regen ${entityId}` }],
        future: [],
        lastSavedAt: new Date().toISOString(),
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return {
        projects,
        selectedEntityId: id,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Add ${kind}` }],
        future: [],
        lastSavedAt: now,
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return {
        projects,
        selectedEntityId: null,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Delete ${target.name}` }],
        future: [],
        lastSavedAt: new Date().toISOString(),
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return {
        projects,
        past: state.past.slice(0, -1),
        future: [{ entities: current.entities, label: prev.label }, ...state.future.slice(0, 24)],
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label: next.label }],
        future: state.future.slice(1),
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saving" };
    });
    return { warningCount: report.warningCount, errorCount: report.errorCount };
  },

  runSimulationNow: () => {
    const current = get().getActiveProject();
    if (!current) return null;
    const sim = runFullSimulation({
      projectId: current.id,
      scenarioId: current.activeScenarioId,
      cityVersion: current.versions.length,
      spec: current.spec,
      entities: current.entities,
      realWorldSnapshot: current.realWorldSnapshot,
    });
    set((state) => {
      const updatedScenarios = current.scenarios.map((s) =>
        s.id === current.activeScenarioId ? { ...s, simulation: sim } : s
      );
      const updatedProject = pushAudit(
        { ...current, simulation: sim, scenarios: updatedScenarios },
        "simulation.run",
        `Executed 7-domain simulation (pop est. ${sim.populationEstimate.toLocaleString()}, waste ${sim.waste.generatedTpd} t/d).`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      schedulePersist(projects, current.id, set);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saving" };
    });
    return { ranAt: sim.ranAt, populationEstimate: sim.populationEstimate };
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
      schedulePersist(projects, current.id, set);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saving" };
    });
  },

  restoreVersion: (versionId) => {
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const ver = current.versions.find((v) => v.id === versionId);
      if (!ver || !Array.isArray(ver.entitiesSnapshot) || ver.entitiesSnapshot.length === 0) return state;
      const updatedProject = pushAudit(
        { ...current, entities: ver.entitiesSnapshot },
        "version.restored",
        `Restored CityVersion v${ver.versionNumber}: ${ver.label}`
      );
      const projects = state.projects.map((p) => (p.id === current.id ? updatedProject : p));
      schedulePersist(projects, current.id, set);
      return {
        projects,
        past: [...state.past.slice(-24), { entities: current.entities, label: `Before restore v${ver.versionNumber}` }],
        future: [],
        saveStatus: "saving",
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
      schedulePersist(projects, current.id, set);
      return { projects, lastSavedAt: new Date().toISOString(), saveStatus: "saving" };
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
      schedulePersist(projects, current.id, set);
      return { projects, saveStatus: "saving" };
    });
  },

  persistNow: () => {
    const state = get();
    set({ saveStatus: "saving" });
    schedulePersist(state.projects, state.activeProjectId, set);
  },
}));
