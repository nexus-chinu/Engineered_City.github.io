"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, Globe, Play, Sparkles, Square } from "lucide-react";
import {
  createBlankSpecification,
  proposeMissingAssumptions,
} from "@/lib/city-model/defaults";
import {
  AssumptionProposal,
  CityMode,
  CitySpecification,
  EnvironmentPreset,
  FacadeStyle,
  RealWorldSnapshot,
  RoofType,
} from "@/lib/city-model/types";
import { useCityStore } from "@/lib/store/cityStore";
import { ProvenanceBadge } from "@/components/ui/Badge";

type SpecTab =
  | "geography"
  | "climate"
  | "environment"
  | "population"
  | "urbanForm"
  | "mobility"
  | "infrastructure"
  | "humanExperience"
  | "aesthetics"
  | "budget";

const SPEC_TABS: Array<{ id: SpecTab; label: string }> = [
  { id: "geography", label: "Geography" },
  { id: "climate", label: "Climate" },
  { id: "environment", label: "Environment" },
  { id: "population", label: "Population" },
  { id: "urbanForm", label: "Urban Form" },
  { id: "mobility", label: "Mobility" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "humanExperience", label: "Human Exp." },
  { id: "aesthetics", label: "Aesthetics" },
  { id: "budget", label: "Budget & Rules" },
];

export default function CreateCityPage() {
  const router = useRouter();
  const createProject = useCityStore((s) => s.createProject);

  const [spec, setSpec] = useState<CitySpecification>(() =>
    createBlankSpecification("fictional_generation")
  );
  const [tab, setTab] = useState<SpecTab>("geography");
  const [brief, setBrief] = useState("");
  const [parsing, setParsing] = useState(false);
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [assumptions, setAssumptions] = useState<AssumptionProposal[]>([]);
  const [fetchingGeo, setFetchingGeo] = useState(false);
  const [geoSnapshot, setGeoSnapshot] = useState<RealWorldSnapshot | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const switchMode = (mode: CityMode) => {
    setSpec(createBlankSpecification(mode));
    setGeoSnapshot(null);
    setGeoError(null);
    setAssumptions([]);
    setConflicts([]);
  };

  const handleParseBrief = async () => {
    if (brief.trim().length < 5) return;
    setParsing(true);
    setPlanNotice(null);
    setConflicts([]);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, mode: spec.mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlanNotice(data.error ?? "Brief parsing failed.");
        return;
      }
      const p = data.proposedSpecPatch ?? {};
      setSpec((prev) => ({
        ...prev,
        naturalLanguageBrief: brief,
        geography: { ...prev.geography, ...(p.geography ?? {}) },
        population: { ...prev.population, ...(p.population ?? {}) },
        urbanForm: { ...prev.urbanForm, ...(p.urbanForm ?? {}) },
        mobility: { ...prev.mobility, ...(p.mobility ?? {}) },
        environment: { ...prev.environment, ...(p.environment ?? {}) },
        aesthetics: { ...prev.aesthetics, ...(p.aesthetics ?? {}) },
      }));
      setAssumptions([
        ...(data.assumptions ?? []),
        ...proposeMissingAssumptions({ ...spec, naturalLanguageBrief: brief }),
      ]);
      setConflicts(data.conflicts ?? []);
      setPlanNotice(data.parserNotice ?? "Parsed brief into structured planning specification.");
    } catch {
      setPlanNotice("Network error calling /api/plan.");
    } finally {
      setParsing(false);
    }
  };

  const handleFetchGeodata = async () => {
    setFetchingGeo(true);
    setGeoError(null);
    try {
      const res = await fetch("/api/geodata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: spec.geography.locationLabel || undefined,
          latitude: spec.geography.latitude ?? undefined,
          longitude: spec.geography.longitude ?? undefined,
          radiusM: 400,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGeoError(data.error ?? "Geodata lookup failed.");
        return;
      }
      const snap = data as RealWorldSnapshot;
      setGeoSnapshot(snap);
      setSpec((prev) => ({
        ...prev,
        geography: {
          ...prev.geography,
          locationLabel: snap.query,
          latitude: snap.latitude,
          longitude: snap.longitude,
          elevationBaseM: snap.elevationM ?? prev.geography.elevationBaseM,
        },
        climate: {
          ...prev.climate,
          meanTempC: snap.weather?.temperatureC ?? prev.climate.meanTempC,
          humidityPct: snap.weather?.humidityPct ?? prev.climate.humidityPct,
          windSpeedMs: snap.weather?.windSpeedMs ?? prev.climate.windSpeedMs,
          windDirectionDeg: snap.weather?.windDirectionDeg ?? prev.climate.windDirectionDeg,
          atmosphericPressureHpa: snap.weather?.pressureHpa ?? prev.climate.atmosphericPressureHpa,
        },
        environment: {
          ...prev.environment,
          aqi: snap.airQuality?.usAqi ?? prev.environment.aqi,
          pm25: snap.airQuality?.pm25 ?? prev.environment.pm25,
          pm10: snap.airQuality?.pm10 ?? prev.environment.pm10,
        },
      }));
    } catch {
      setGeoError("Failed contacting /api/geodata server proxy.");
    } finally {
      setFetchingGeo(false);
    }
  };

  const handleReviewMissing = () => {
    setAssumptions(proposeMissingAssumptions(spec));
  };

  const toggleAssumption = (id: string) => {
    setAssumptions((prev) => prev.map((a) => (a.id === id ? { ...a, approved: !a.approved } : a)));
  };

  const handleGenerate = () => {
    createProject(spec, geoSnapshot);
    router.push("/studio");
  };

  const numOrNull = (v: string): number | null => (v.trim() === "" ? null : Number(v));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <div className="label-caps">Specification & Pipeline Launch</div>
          <h1 className="text-xl font-semibold">Create Digital City</h1>
          <p className="text-xs text-ink-secondary max-w-2xl">
            Optional parameters may remain blank. Use natural language to draft a structured planning spec,
            fetch verified public geodata for real-world sites, review assumptions explicitly, then execute the 9-stage pipeline.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handleReviewMissing} className="btn-secondary">
            Review Missing Assumptions
          </button>
          <button type="button" onClick={handleGenerate} className="btn-primary">
            <Play className="w-3.5 h-3.5" /> Generate City & Open Studio
          </button>
        </div>
      </div>

      {/* Mode Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => switchMode("fictional_generation")}
          className={`panel-card p-4 text-left space-y-1.5 transition-colors ${
            spec.mode === "fictional_generation" ? "border-accent-sky bg-accent-sky/5" : "hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Mode B — Fictional City Generation</span>
            <ProvenanceBadge tone="Synthetic" />
          </div>
          <p className="text-xs text-ink-secondary">
            Generate coherent coastal, riverine, mountainous, arid, tropical, or temperate cities with clearly labeled synthetic geography.
          </p>
        </button>

        <button
          type="button"
          onClick={() => switchMode("real_world_redevelopment")}
          className={`panel-card p-4 text-left space-y-1.5 transition-colors ${
            spec.mode === "real_world_redevelopment" ? "border-accent-sky bg-accent-sky/5" : "hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Mode A — Real-World Redevelopment</span>
            <ProvenanceBadge tone="Existing" />
          </div>
          <p className="text-xs text-ink-secondary">
            Fetch real-world elevation, weather, AQI, and OpenStreetMap footprints, keeping verified existing data distinct from proposals.
          </p>
        </button>
      </div>

      {/* Natural Language Brief -> Structured Spec */}
      <div className="panel-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="label-caps flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-accent-sky" /> Natural-Language Urban Vision Brief
          </span>
          <span className="text-[10px] font-mono text-ink-muted">
            Deterministic structured parser (no unvalidated 3D prompt-to-mesh)
          </span>
        </div>
        <div className="flex flex-col md:flex-row gap-2">
          <textarea
            rows={2}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder='Example: "A car-free coastal district for 25,000 residents using mass timber, green roofs, metro transit, and strong tree canopy shading."'
            className="input-field flex-1"
          />
          <button
            type="button"
            disabled={parsing || brief.trim().length < 5}
            onClick={handleParseBrief}
            className="btn-secondary md:self-start whitespace-nowrap"
          >
            {parsing ? "Parsing..." : "Parse Brief to Spec"}
          </button>
        </div>
        {planNotice && <p className="text-xs text-accent-sky">{planNotice}</p>}
        {conflicts.length > 0 && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded p-2.5 text-xs text-rose-200 space-y-1">
            {conflicts.map((c, i) => <div key={i}>• {c}</div>)}
          </div>
        )}
      </div>

      {/* Identity Row */}
      <div className="panel-card p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
        <label className="space-y-1 md:col-span-2">
          <span className="text-ink-muted">Project Name</span>
          <input
            value={spec.projectName}
            onChange={(e) => setSpec((p) => ({ ...p, projectName: e.target.value }))}
            className="input-field"
          />
        </label>
        <label className="space-y-1">
          <span className="text-ink-muted">Planning Scale</span>
          <select
            value={spec.scale}
            onChange={(e) => setSpec((p) => ({ ...p, scale: e.target.value as CitySpecification["scale"] }))}
            className="input-field"
          >
            <option value="neighbourhood">Neighbourhood</option>
            <option value="district">District</option>
            <option value="city">City</option>
            <option value="metropolitan">Metropolitan</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-ink-muted">Deterministic Seed</span>
          <input
            type="number"
            value={spec.seed}
            onChange={(e) => setSpec((p) => ({ ...p, seed: Math.max(1, Number(e.target.value) || 4207) }))}
            className="input-field font-mono"
          />
        </label>
      </div>

      {/* 10 Input Groups Tabs */}
      <div className="panel-card overflow-hidden">
        <div className="flex overflow-x-auto border-b border-border-subtle bg-surface-inset px-2">
          {SPEC_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id
                  ? "border-accent-sky text-accent-sky"
                  : "border-transparent text-ink-muted hover:text-ink-secondary"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          {tab === "geography" && (
            <>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-ink-muted">Location Label / Real-World Query</span>
                <div className="flex gap-2">
                  <input
                    value={spec.geography.locationLabel ?? ""}
                    onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, locationLabel: e.target.value } }))}
                    placeholder="e.g. Chandigarh, India or Copenhagen"
                    className="input-field"
                  />
                  {spec.mode === "real_world_redevelopment" && (
                    <button
                      type="button"
                      disabled={fetchingGeo}
                      onClick={handleFetchGeodata}
                      className="btn-secondary whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      {fetchingGeo ? "Fetching..." : "Fetch Live Data"}
                    </button>
                  )}
                </div>
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Environment Preset</span>
                <select
                  value={spec.geography.terrainPreset}
                  onChange={(e) =>
                    setSpec((p) => ({
                      ...p,
                      geography: {
                        ...p.geography,
                        terrainPreset: e.target.value as EnvironmentPreset,
                        hasCoastline: e.target.value === "coastal",
                      },
                    }))
                  }
                  className="input-field"
                >
                  <option value="riverine">Riverine</option>
                  <option value="coastal">Coastal</option>
                  <option value="mountainous">Mountainous</option>
                  <option value="arid">Arid</option>
                  <option value="tropical">Tropical</option>
                  <option value="temperate">Temperate</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Latitude (EPSG:4326)</span>
                <input type="number" step="0.0001" value={spec.geography.latitude ?? ""} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, latitude: numOrNull(e.target.value) } }))} className="input-field font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Longitude (EPSG:4326)</span>
                <input type="number" step="0.0001" value={spec.geography.longitude ?? ""} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, longitude: numOrNull(e.target.value) } }))} className="input-field font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Boundary Width (m)</span>
                <input type="number" value={spec.geography.boundaryWidthM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, boundaryWidthM: numOrNull(e.target.value) } }))} className="input-field font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Boundary Depth (m)</span>
                <input type="number" value={spec.geography.boundaryDepthM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, boundaryDepthM: numOrNull(e.target.value) } }))} className="input-field font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Base Elevation (m)</span>
                <input type="number" value={spec.geography.elevationBaseM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, elevationBaseM: numOrNull(e.target.value) } }))} className="input-field font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-muted">Avg Slope (%)</span>
                <input type="number" step="0.1" value={spec.geography.slopePct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, slopePct: numOrNull(e.target.value) } }))} className="input-field font-mono" />
              </label>
              <div className="flex items-center gap-4 sm:col-span-3 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(spec.geography.hasRiver)} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, hasRiver: e.target.checked } }))} />
                  Include River Corridor
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(spec.geography.hasCoastline)} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, hasCoastline: e.target.checked } }))} />
                  Include Coastline
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={Boolean(spec.geography.hasLake)} onChange={(e) => setSpec((p) => ({ ...p, geography: { ...p.geography, hasLake: e.target.checked } }))} />
                  Include Retention Lake
                </label>
              </div>
              {geoError && <div className="sm:col-span-3 text-accent-rose text-xs">{geoError}</div>}
              {geoSnapshot && (
                <div className="sm:col-span-3 bg-surface-inset border border-emerald-500/30 rounded p-2.5 text-[11px] font-mono space-y-1">
                  <div className="text-accent-emerald">
                    Live snapshot loaded: {geoSnapshot.latitude.toFixed(4)}, {geoSnapshot.longitude.toFixed(4)} · DEM: {geoSnapshot.elevationM ?? "missing"} m · OSM: {geoSnapshot.osmCounts ? `${geoSnapshot.osmCounts.buildings} bldgs, ${geoSnapshot.osmCounts.roads} roads` : "MISSING"}
                  </div>
                  {geoSnapshot.warnings.map((w, i) => <div key={i} className="text-amber-300">⚠ {w}</div>)}
                </div>
              )}
            </>
          )}

          {tab === "climate" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Mean Temp (°C) — optional</span><input type="number" step="0.1" value={spec.climate.meanTempC ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, meanTempC: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Humidity (%) — optional</span><input type="number" value={spec.climate.humidityPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, humidityPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Annual Rainfall (mm/yr)</span><input type="number" value={spec.climate.annualRainfallMm ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, annualRainfallMm: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Wind Speed (m/s)</span><input type="number" step="0.1" value={spec.climate.windSpeedMs ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, windSpeedMs: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Wind Direction (°)</span><input type="number" value={spec.climate.windDirectionDeg ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, windDirectionDeg: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Solar Exposure (kWh/m²/day)</span><input type="number" step="0.1" value={spec.climate.solarExposureKwhM2Day ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, solarExposureKwhM2Day: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Atmospheric Pressure (hPa)</span><input type="number" value={spec.climate.atmosphericPressureHpa ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, atmosphericPressureHpa: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Köppen Classification</span><input value={spec.climate.koppenClass ?? ""} onChange={(e) => setSpec((p) => ({ ...p, climate: { ...p.climate, koppenClass: e.target.value } }))} placeholder="e.g. Cwa, Cfb, Aw" className="input-field font-mono" /></label>
            </>
          )}

          {tab === "environment" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Baseline AQI (US)</span><input type="number" value={spec.environment.aqi ?? ""} onChange={(e) => setSpec((p) => ({ ...p, environment: { ...p.environment, aqi: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">PM2.5 (µg/m³)</span><input type="number" step="0.1" value={spec.environment.pm25 ?? ""} onChange={(e) => setSpec((p) => ({ ...p, environment: { ...p.environment, pm25: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">PM10 (µg/m³)</span><input type="number" step="0.1" value={spec.environment.pm10 ?? ""} onChange={(e) => setSpec((p) => ({ ...p, environment: { ...p.environment, pm10: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Target Tree Canopy (%)</span><input type="number" value={spec.environment.targetTreeCanopyPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, environment: { ...p.environment, targetTreeCanopyPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Flood Exposure</span><select value={spec.environment.floodExposure ?? "unknown"} onChange={(e) => setSpec((p) => ({ ...p, environment: { ...p.environment, floodExposure: e.target.value as "low" | "moderate" | "high" | "unknown" } }))} className="input-field"><option value="unknown">Unknown</option><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option></select></label>
              <label className="space-y-1"><span className="text-ink-muted">Heat Exposure</span><select value={spec.environment.heatExposure ?? "unknown"} onChange={(e) => setSpec((p) => ({ ...p, environment: { ...p.environment, heatExposure: e.target.value as "low" | "moderate" | "high" | "unknown" } }))} className="input-field"><option value="unknown">Unknown</option><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option></select></label>
            </>
          )}

          {tab === "population" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Target Population</span><input type="number" value={spec.population.targetPopulation ?? ""} onChange={(e) => setSpec((p) => ({ ...p, population: { ...p.population, targetPopulation: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Target Density (persons/ha)</span><input type="number" value={spec.population.targetDensityPerHa ?? ""} onChange={(e) => setSpec((p) => ({ ...p, population: { ...p.population, targetDensityPerHa: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Avg Household Size</span><input type="number" step="0.1" value={spec.population.avgHouseholdSize ?? ""} onChange={(e) => setSpec((p) => ({ ...p, population: { ...p.population, avgHouseholdSize: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Employment Ratio (%)</span><input type="number" value={spec.population.employmentRatioPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, population: { ...p.population, employmentRatioPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Annual Growth (%)</span><input type="number" step="0.1" value={spec.population.annualGrowthPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, population: { ...p.population, annualGrowthPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Day/Night Pop Ratio</span><input type="number" step="0.05" value={spec.population.dayPopulationFactor ?? ""} onChange={(e) => setSpec((p) => ({ ...p, population: { ...p.population, dayPopulationFactor: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
            </>
          )}

          {tab === "urbanForm" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Target FAR / FSI</span><input type="number" step="0.1" value={spec.urbanForm.targetFAR ?? ""} onChange={(e) => setSpec((p) => ({ ...p, urbanForm: { ...p.urbanForm, targetFAR: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Max Height (m)</span><input type="number" value={spec.urbanForm.maxBuildingHeightM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, urbanForm: { ...p.urbanForm, maxBuildingHeightM: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Skyline Profile</span><select value={spec.urbanForm.skylineProfile ?? "mid_rise_stepped"} onChange={(e) => setSpec((p) => ({ ...p, urbanForm: { ...p.urbanForm, skylineProfile: e.target.value as NonNullable<CitySpecification["urbanForm"]["skylineProfile"]> } }))} className="input-field"><option value="low_rise">Low-Rise</option><option value="mid_rise_stepped">Mid-Rise Stepped</option><option value="corridor_high_rise">Corridor High-Rise</option><option value="polycentric">Polycentric</option></select></label>
              <label className="space-y-1"><span className="text-ink-muted">Block Length (m)</span><input type="number" value={spec.urbanForm.blockLengthM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, urbanForm: { ...p.urbanForm, blockLengthM: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Block Depth (m)</span><input type="number" value={spec.urbanForm.blockDepthM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, urbanForm: { ...p.urbanForm, blockDepthM: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Mixed-Use Share (%)</span><input type="number" value={spec.urbanForm.mixedUseSharePct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, urbanForm: { ...p.urbanForm, mixedUseSharePct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
            </>
          )}

          {tab === "mobility" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Transit Spine Mode</span><select value={spec.mobility.transitMode ?? "brt"} onChange={(e) => setSpec((p) => ({ ...p, mobility: { ...p.mobility, transitMode: e.target.value as NonNullable<CitySpecification["mobility"]["transitMode"]> } }))} className="input-field"><option value="brt">BRT</option><option value="light_rail">Light Rail / Tram</option><option value="metro">Metro</option><option value="bus">Bus Network</option><option value="none">None</option></select></label>
              <label className="space-y-1"><span className="text-ink-muted">Pedestrian Priority</span><select value={spec.mobility.pedestrianPriority ?? "high"} onChange={(e) => setSpec((p) => ({ ...p, mobility: { ...p.mobility, pedestrianPriority: e.target.value as NonNullable<CitySpecification["mobility"]["pedestrianPriority"]> } }))} className="input-field"><option value="car_free_core">Car-Free Core</option><option value="high">High</option><option value="standard">Standard</option></select></label>
              <label className="space-y-1"><span className="text-ink-muted">Cycle Network Target (%)</span><input type="number" value={spec.mobility.cycleNetworkTargetPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, mobility: { ...p.mobility, cycleNetworkTargetPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Emergency Target (min)</span><input type="number" value={spec.mobility.emergencyTargetMin ?? ""} onChange={(e) => setSpec((p) => ({ ...p, mobility: { ...p.mobility, emergencyTargetMin: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
            </>
          )}

          {tab === "infrastructure" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Waste Collection Target (%)</span><input type="number" value={spec.infrastructure.wasteCollectionTargetPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, wasteCollectionTargetPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">MRF Capacity (t/day)</span><input type="number" value={spec.infrastructure.mrfCapacityTpd ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, mrfCapacityTpd: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Compost Capacity (t/day)</span><input type="number" value={spec.infrastructure.compostCapacityTpd ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, compostCapacityTpd: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Biomethanation Cap (t/day)</span><input type="number" value={spec.infrastructure.biomethanationCapacityTpd ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, biomethanationCapacityTpd: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Water Demand (L/cap/day)</span><input type="number" value={spec.infrastructure.waterDemandLpcd ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, waterDemandLpcd: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">STP Capacity (MLD)</span><input type="number" step="0.1" value={spec.infrastructure.stpCapacityMLD ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, stpCapacityMLD: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Rainwater Harvest (%)</span><input type="number" value={spec.infrastructure.rainwaterHarvestingPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, rainwaterHarvestingPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Renewable Target (%)</span><input type="number" value={spec.infrastructure.renewableShareTargetPct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, renewableShareTargetPct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">EV Charging Share (%)</span><input type="number" value={spec.infrastructure.evChargingSharePct ?? ""} onChange={(e) => setSpec((p) => ({ ...p, infrastructure: { ...p.infrastructure, evChargingSharePct: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
            </>
          )}

          {tab === "humanExperience" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Green Access Radius (m)</span><input type="number" value={spec.humanExperience.greenAccessRadiusM ?? ""} onChange={(e) => setSpec((p) => ({ ...p, humanExperience: { ...p.humanExperience, greenAccessRadiusM: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Max Ambient Noise Target (dB)</span><input type="number" value={spec.humanExperience.targetNoiseMaxDb ?? ""} onChange={(e) => setSpec((p) => ({ ...p, humanExperience: { ...p.humanExperience, targetNoiseMaxDb: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="flex items-center gap-2 pt-5 cursor-pointer"><input type="checkbox" checked={Boolean(spec.humanExperience.universalAccess)} onChange={(e) => setSpec((p) => ({ ...p, humanExperience: { ...p.humanExperience, universalAccess: e.target.checked } }))} />Universal Barrier-Free Access</label>
            </>
          )}

          {tab === "aesthetics" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Façade System</span><select value={spec.aesthetics.facadePalette} onChange={(e) => setSpec((p) => ({ ...p, aesthetics: { ...p.aesthetics, facadePalette: e.target.value as FacadeStyle } }))} className="input-field"><option value="terracotta_brise_soleil">Terracotta Brise-Soleil</option><option value="modern_timber">Mass Timber & Plaster</option><option value="limestone_grid">Limestone Grid</option><option value="glazed_louvre">Glazed Louvre</option><option value="concrete_civic">Architectural Concrete</option></select></label>
              <label className="space-y-1"><span className="text-ink-muted">Roof Strategy</span><select value={spec.aesthetics.roofStrategy} onChange={(e) => setSpec((p) => ({ ...p, aesthetics: { ...p.aesthetics, roofStrategy: e.target.value as RoofType } }))} className="input-field"><option value="flat_solar">Solar PV Roof</option><option value="flat_green">Sedum Green Roof</option><option value="stepped">Stepped Terrace</option><option value="courtyard">Courtyard</option><option value="pitched">Pitched</option></select></label>
              <label className="flex items-center gap-2 pt-5 cursor-pointer"><input type="checkbox" checked={spec.aesthetics.shadingDevices} onChange={(e) => setSpec((p) => ({ ...p, aesthetics: { ...p.aesthetics, shadingDevices: e.target.checked } }))} />Enable Solar Shading Louvers</label>
            </>
          )}

          {tab === "budget" && (
            <>
              <label className="space-y-1"><span className="text-ink-muted">Budget (USD Millions) — optional</span><input type="number" value={spec.budgetAndConstraints.budgetUsdMillions ?? ""} onChange={(e) => setSpec((p) => ({ ...p, budgetAndConstraints: { ...p.budgetAndConstraints, budgetUsdMillions: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1"><span className="text-ink-muted">Timeline (years)</span><input type="number" value={spec.budgetAndConstraints.timelineYears ?? ""} onChange={(e) => setSpec((p) => ({ ...p, budgetAndConstraints: { ...p.budgetAndConstraints, timelineYears: numOrNull(e.target.value) } }))} className="input-field font-mono" /></label>
              <label className="space-y-1 sm:col-span-3"><span className="text-ink-muted">Regulatory / Ownership Notes</span><input value={spec.budgetAndConstraints.regulatoryNote ?? ""} onChange={(e) => setSpec((p) => ({ ...p, budgetAndConstraints: { ...p.budgetAndConstraints, regulatoryNote: e.target.value } }))} className="input-field" /></label>
            </>
          )}
        </div>
      </div>

      {/* Assumption Review Table */}
      {assumptions.length > 0 && (
        <div className="panel-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="label-caps">Proposed Assumptions for Explicit Approval ({assumptions.length})</div>
            <span className="text-[11px] font-mono text-ink-muted">
              Click rows to approve/unapprove before generating
            </span>
          </div>
          <div className="divide-y divide-border-subtle text-xs">
            {assumptions.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => toggleAssumption(a.id)}
                className="w-full py-2 flex items-start justify-between gap-3 text-left hover:bg-surface-elevated/40 px-2 rounded"
              >
                <div className="flex items-start gap-2">
                  {a.approved ? (
                    <CheckSquare className="w-4 h-4 text-accent-emerald shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium text-ink-primary">
                      {a.group} · <span className="font-mono text-accent-sky">{a.field}</span> ={" "}
                      <span className="font-mono">{String(a.proposedValue)}</span>
                    </div>
                    <div className="text-[11px] text-ink-secondary">{a.reason}</div>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-ink-muted shrink-0">
                  {Math.round(a.confidence * 100)}% conf.
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
