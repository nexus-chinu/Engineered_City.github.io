"use client";

import React, { useState } from "react";
import { GitCompare, Plus } from "lucide-react";
import { useCityStore } from "@/lib/store/cityStore";
import { ProvenanceBadge } from "@/components/ui/Badge";

export default function ScenarioLabPage() {
  const hydrated = useCityStore((s) => s.hydrated);
  const project = useCityStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0] ?? null
  );
  const createScenarioBranch = useCityStore((s) => s.createScenarioBranch);
  const switchScenario = useCityStore((s) => s.switchScenario);

  const [name, setName] = useState("Zero-Waste Solar Retrofit");
  const [collectionPct, setCollectionPct] = useState(99);
  const [mrfCap, setMrfCap] = useState(14);
  const [stpCap, setStpCap] = useState(4.2);
  const [rwhPct, setRwhPct] = useState(65);
  const [evPct, setEvPct] = useState(60);

  if (!hydrated || !project) {
    return <div className="panel-card p-6 text-xs font-mono text-ink-muted">Loading Scenario Lab...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border-subtle pb-4 space-y-1">
        <div className="label-caps">Scenario Lab</div>
        <h1 className="text-xl font-semibold">Trade-Off Comparison & Branching</h1>
        <p className="text-xs text-ink-secondary max-w-2xl">
          Create alternative policy/infrastructure scenarios and compare all four pillars plus waste, water, and energy
          trade-offs side by side. Never optimize for a single score.
        </p>
      </div>

      {/* Create New Scenario Branch */}
      <div className="panel-card p-4 space-y-3 text-xs">
        <div className="label-caps flex items-center gap-1.5">
          <GitCompare className="w-3.5 h-3.5 text-accent-sky" /> Branch New Scenario from {project.name}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
          <label className="space-y-1 md:col-span-2">
            <span className="text-ink-muted">Scenario Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input-field" />
          </label>
          <label className="space-y-1">
            <span className="text-ink-muted">Waste Coll. %</span>
            <input type="number" min={20} max={100} value={collectionPct} onChange={(e) => setCollectionPct(Number(e.target.value))} className="input-field font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-ink-muted">MRF Cap (t/d)</span>
            <input type="number" value={mrfCap} onChange={(e) => setMrfCap(Number(e.target.value))} className="input-field font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-ink-muted">STP Cap (MLD)</span>
            <input type="number" step="0.2" value={stpCap} onChange={(e) => setStpCap(Number(e.target.value))} className="input-field font-mono" />
          </label>
          <button
            type="button"
            onClick={() =>
              createScenarioBranch(
                name.trim() || "Scenario Alternative",
                `Waste coll ${collectionPct}%, MRF ${mrfCap} t/d, STP ${stpCap} MLD, RWH ${rwhPct}%, EV ${evPct}%`,
                {
                  infrastructure: {
                    wasteCollectionTargetPct: collectionPct,
                    mrfCapacityTpd: mrfCap,
                    stpCapacityMLD: stpCap,
                    rainwaterHarvestingPct: rwhPct,
                    evChargingSharePct: evPct,
                  },
                }
              )
            }
            className="btn-primary justify-center"
          >
            <Plus className="w-3.5 h-3.5" /> Add Branch
          </button>
        </div>
        <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-ink-secondary">
          <label className="flex items-center gap-2">
            Rainwater Harvest %:
            <input type="number" min={0} max={100} value={rwhPct} onChange={(e) => setRwhPct(Number(e.target.value))} className="input-field !w-20 !py-0.5 font-mono" />
          </label>
          <label className="flex items-center gap-2">
            EV Charging Share %:
            <input type="number" min={0} max={100} value={evPct} onChange={(e) => setEvPct(Number(e.target.value))} className="input-field !w-20 !py-0.5 font-mono" />
          </label>
        </div>
      </div>

      {/* Side-by-side comparison table */}
      <div className="panel-card overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-surface-inset border-b border-border-subtle text-[11px] font-mono uppercase text-ink-muted">
            <tr>
              <th className="p-3">Metric</th>
              {project.scenarios.map((s) => (
                <th key={s.id} className="p-3 min-w-[180px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-primary normal-case font-sans font-semibold">{s.name}</span>
                    {s.id === project.activeScenarioId ? (
                      <ProvenanceBadge tone="good" label="Active" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => switchScenario(s.id)}
                        className="text-[10px] text-accent-sky hover:underline font-sans normal-case"
                      >
                        Activate
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle font-mono">
            {[
              { label: "Engineering Feasibility (/100)", fn: (s: typeof project.scenarios[number]) => s.simulation?.pillars.engineeringFeasibility ?? "—" },
              { label: "Environmental Sustainability (/100)", fn: (s: typeof project.scenarios[number]) => s.simulation?.pillars.environmentalSustainability ?? "—" },
              { label: "Human-Centred Experience (/100)", fn: (s: typeof project.scenarios[number]) => s.simulation?.pillars.humanCentredExperience ?? "—" },
              { label: "Architectural Quality (/100)", fn: (s: typeof project.scenarios[number]) => s.simulation?.pillars.architecturalQuality ?? "—" },
              { label: "Waste Generated (t/d)", fn: (s: typeof project.scenarios[number]) => s.simulation?.waste.generatedTpd ?? "—" },
              { label: "Waste Collected (t/d)", fn: (s: typeof project.scenarios[number]) => s.simulation?.waste.collectedTpd ?? "—" },
              { label: "Uncollected Gap (t/d)", fn: (s: typeof project.scenarios[number]) => s.simulation?.waste.uncollectedGapTpd ?? "—" },
              { label: "MRF Cap / Throughput (t/d)", fn: (s: typeof project.scenarios[number]) => s.simulation ? `${s.simulation.waste.mrfSortedThroughputTpd} / ${s.simulation.waste.mrfDesignCapacityTpd}` : "—" },
              { label: "Residual Landfill (t/d)", fn: (s: typeof project.scenarios[number]) => s.simulation?.waste.landfillDisposedTpd ?? "—" },
              { label: "Est. Leachate (m³/d)", fn: (s: typeof project.scenarios[number]) => s.simulation?.waste.estimatedLeachateM3PerDay ?? "—" },
              { label: "STP Capacity (MLD)", fn: (s: typeof project.scenarios[number]) => s.spec.infrastructure.stpCapacityMLD ?? "—" },
            ].map((row) => (
              <tr key={row.label} className="hover:bg-surface-elevated/30">
                <td className="p-3 font-sans text-ink-secondary">{row.label}</td>
                {project.scenarios.map((s) => (
                  <td key={s.id} className="p-3 text-ink-primary">{row.fn(s)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
