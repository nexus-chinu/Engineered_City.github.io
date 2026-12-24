"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Boxes, Globe, PlusSquare, ShieldAlert, Trash2 } from "lucide-react";
import { useCityStore } from "@/lib/store/cityStore";
import { ProvenanceBadge } from "@/components/ui/Badge";

export default function ObservatoryPage() {
  const hydrated = useCityStore((s) => s.hydrated);
  const projects = useCityStore((s) => s.projects);
  const activeProjectId = useCityStore((s) => s.activeProjectId);
  const setActiveProject = useCityStore((s) => s.setActiveProject);
  const deleteProject = useCityStore((s) => s.deleteProject);

  const active = projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="label-caps">Project Observatory</div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            ENGINEERED CITY
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Canonical Digital City Model workspace for real-world redevelopment (Mode A) and
            procedural city generation (Mode B). Balances engineering feasibility, environmental
            sustainability, human-centred urban experience, and architectural quality.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/create" className="btn-primary">
            <PlusSquare className="w-4 h-4" /> Create City
          </Link>
          <Link href="/studio" className="btn-secondary">
            <Boxes className="w-4 h-4" /> Open City Studio
          </Link>
        </div>
      </div>

      {/* Mode Transparency Notice */}
      <div className="panel-card p-3.5 flex items-start gap-3 border-amber-500/30 bg-amber-500/5">
        <ShieldAlert className="w-4 h-4 text-accent-amber shrink-0 mt-0.5" />
        <div className="text-xs text-ink-secondary leading-relaxed">
          <strong className="text-ink-primary">Runtime & Provenance Disclosure:</strong>{" "}
          This deployment runs in <span className="font-mono text-amber-300">Local / Browser Persistence Mode</span>{" "}
          (no external PostGIS database or paid LLM API connected yet). Real-world weather, elevation, air quality,
          and OpenStreetMap lookups execute live through server-side public API proxies in{" "}
          <Link href="/intelligence" className="text-accent-sky hover:underline">Urban Intelligence</Link>.
          Synthetic, proposed, existing, and simulated entities are always explicitly labeled.
        </div>
      </div>

      {/* Active Project 4-Pillar Snapshot */}
      {hydrated && active && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-primary">
              Active Model: {active.name}
            </h2>
            <div className="flex items-center gap-2">
              <ProvenanceBadge
                tone={active.mode === "real_world_redevelopment" ? "Proposed" : "Synthetic"}
                label={active.mode === "real_world_redevelopment" ? "Mode A · Redevelopment" : "Mode B · Fictional"}
              />
              <Link href="/simulation" className="text-xs text-accent-sky hover:underline inline-flex items-center gap-1">
                Full Simulation <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Engineering Feasibility", value: active.simulation?.pillars.engineeringFeasibility ?? 0, note: "STP, waste gap, emergency, street grid" },
              { label: "Environmental Sustainability", value: active.simulation?.pillars.environmentalSustainability ?? 0, note: "Canopy, solar PV, shading, residual waste" },
              { label: "Human-Centred Experience", value: active.simulation?.pillars.humanCentredExperience ?? 0, note: "Parks, transit, health, universal access" },
              { label: "Architectural Quality", value: active.simulation?.pillars.architecturalQuality ?? 0, note: "Enclosure, shading, roof strategy, plazas" },
            ].map((pillar) => (
              <div key={pillar.label} className="panel-card p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-ink-secondary">{pillar.label}</span>
                  <ProvenanceBadge tone="Simulated" />
                </div>
                <div className="font-mono text-2xl font-semibold text-ink-primary">
                  {pillar.value}
                  <span className="text-xs font-normal text-ink-muted">/100</span>
                </div>
                <div className="h-1.5 w-full bg-surface-inset rounded overflow-hidden">
                  <div
                    className="h-full bg-accent-sky rounded"
                    style={{ width: `${pillar.value}%` }}
                  />
                </div>
                <p className="text-[11px] text-ink-muted">{pillar.note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div className="panel-card p-3">
              <div className="text-ink-muted text-[11px]">Canonical Entities</div>
              <div className="font-mono text-lg font-semibold mt-0.5">{active.entities.length}</div>
            </div>
            <div className="panel-card p-3">
              <div className="text-ink-muted text-[11px]">Buildings</div>
              <div className="font-mono text-lg font-semibold mt-0.5">
                {active.entities.filter((e) => e.type === "Building").length}
              </div>
            </div>
            <div className="panel-card p-3">
              <div className="text-ink-muted text-[11px]">Est. Population</div>
              <div className="font-mono text-lg font-semibold mt-0.5">
                {active.simulation?.populationEstimate.toLocaleString() ?? "—"}
              </div>
            </div>
            <div className="panel-card p-3">
              <div className="text-ink-muted text-[11px]">Waste Generated</div>
              <div className="font-mono text-lg font-semibold mt-0.5">
                {active.simulation?.waste.generatedTpd ?? 0} <span className="text-[11px] font-normal text-ink-muted">t/day</span>
              </div>
            </div>
            <div className="panel-card p-3">
              <div className="text-ink-muted text-[11px]">Saved Versions</div>
              <div className="font-mono text-lg font-semibold mt-0.5">{active.versions.length}</div>
            </div>
          </div>
        </section>
      )}

      {/* Workspace Projects Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Workspace Projects ({projects.length})</h2>
          <Link href="/exports" className="text-xs text-ink-secondary hover:text-ink-primary">
            Import / Export DCM JSON →
          </Link>
        </div>

        {!hydrated ? (
          <div className="panel-card p-6 text-xs font-mono text-ink-muted">Loading projects from browser storage...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((p) => {
              const isSelected = p.id === active?.id;
              return (
                <div
                  key={p.id}
                  className={`panel-card p-4 space-y-3 ${isSelected ? "border-accent-sky/60" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-ink-primary">{p.name}</h3>
                        <ProvenanceBadge
                          tone={p.mode === "real_world_redevelopment" ? "Existing" : "Synthetic"}
                          label={p.mode === "real_world_redevelopment" ? "Mode A" : "Mode B"}
                        />
                      </div>
                      <p className="text-xs text-ink-secondary mt-1 line-clamp-2">{p.description}</p>
                    </div>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteProject(p.id)}
                        title="Delete project"
                        className="text-ink-muted hover:text-accent-rose p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] bg-surface-inset rounded p-2 border border-border-subtle">
                    <div>
                      <div className="text-ink-muted">Scale</div>
                      <div className="capitalize">{p.scale}</div>
                    </div>
                    <div>
                      <div className="text-ink-muted">Entities</div>
                      <div>{p.entities.length}</div>
                    </div>
                    <div>
                      <div className="text-ink-muted">Scenarios</div>
                      <div>{p.scenarios.length}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono text-ink-muted">
                      Origin: {p.spec.geography.latitude?.toFixed(3) ?? "—"}, {p.spec.geography.longitude?.toFixed(3) ?? "—"}
                    </span>
                    <div className="flex gap-2">
                      {!isSelected && (
                        <button type="button" onClick={() => setActiveProject(p.id)} className="btn-secondary !py-1 text-xs">
                          Activate
                        </button>
                      )}
                      <Link
                        href="/studio"
                        onClick={() => setActiveProject(p.id)}
                        className="btn-primary !py-1 text-xs"
                      >
                        Open Studio
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Feature Links */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <Link href="/intelligence" className="panel-card p-4 hover:border-border-strong transition-colors space-y-1">
          <div className="font-semibold text-ink-primary flex items-center gap-2">
            <Globe className="w-4 h-4 text-accent-sky" /> Real-World Urban Intelligence
          </div>
          <p className="text-ink-secondary leading-relaxed">
            Query live OpenStreetMap, Open-Meteo elevation DEM, weather, and CAMS air quality with full source provenance.
          </p>
        </Link>
        <Link href="/library" className="panel-card p-4 hover:border-border-strong transition-colors space-y-1">
          <div className="font-semibold text-ink-primary">Urban Precedent Design Library</div>
          <p className="text-ink-secondary leading-relaxed">
            Inspect 9 documented contexts including Barcelona, Singapore, Copenhagen, Chandigarh, Curitiba, Tokyo, Seoul, and Indore.
          </p>
        </Link>
        <Link href="/exports" className="panel-card p-4 hover:border-border-strong transition-colors space-y-1">
          <div className="font-semibold text-ink-primary">GIS, 3D & CAD Exchange</div>
          <p className="text-ink-secondary leading-relaxed">
            Download RFC 7946 GeoJSON, embedded-buffer glTF 2.0, AutoCAD ASCII DXF, CSV ledgers, canonical JSON, and print PDF reports.
          </p>
        </Link>
      </section>
    </div>
  );
}
