"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { useCityStore } from "@/lib/store/cityStore";
import { ProvenanceBadge } from "@/components/ui/Badge";
import { CapacityVsThroughputRow, HorizontalBarChart } from "@/components/charts/SimpleCharts";

export default function SimulationLabPage() {
  const hydrated = useCityStore((s) => s.hydrated);
  const project = useCityStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0] ?? null
  );
  const runSimulationNow = useCityStore((s) => s.runSimulationNow);

  if (!hydrated || !project || !project.simulation) {
    return (
      <div className="panel-card p-6 text-xs font-mono text-ink-muted">
        Loading Simulation Laboratory...
      </div>
    );
  }

  const sim = project.simulation;
  const w = sim.waste;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <div className="label-caps">Phase 6 · Simulation Laboratory</div>
          <h1 className="text-xl font-semibold">{project.name} — Multi-Domain Evaluation</h1>
          <p className="text-xs text-ink-secondary max-w-2xl">
            {sim.disclaimer}
          </p>
        </div>
        <button type="button" onClick={runSimulationNow} className="btn-primary">
          <RefreshCw className="w-3.5 h-3.5" /> Re-Run All 7 Domains
        </button>
      </div>

      {/* Separated Waste Material Flow Panel */}
      <section className="panel-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="label-caps">Dedicated Material Flow · Waste Management Separation</div>
            <h2 className="text-sm font-semibold mt-0.5">
              Generated → Collected → Sorted → Recovered → Disposed (Capacity ≠ Throughput)
            </h2>
          </div>
          <ProvenanceBadge tone="Simulated" label="Separated Stages" />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs font-mono">
          {[
            { label: "Generated", val: w.generatedTpd, unit: "t/d", tone: "text-ink-primary" },
            { label: "Collected", val: w.collectedTpd, unit: "t/d", tone: "text-accent-sky" },
            { label: "Uncollected Gap", val: w.uncollectedGapTpd, unit: "t/d", tone: w.uncollectedGapTpd > 0.5 ? "text-accent-rose" : "text-accent-emerald" },
            { label: "Recycled", val: w.recycledThroughputTpd, unit: "t/d", tone: "text-accent-emerald" },
            { label: "Compost + Bio-CNG", val: Number((w.compostThroughputTpd + w.biomethanationThroughputTpd).toFixed(2)), unit: "t/d", tone: "text-accent-emerald" },
            { label: "Residual Landfill", val: w.landfillDisposedTpd, unit: "t/d", tone: "text-accent-amber" },
            { label: "Est. Leachate", val: w.estimatedLeachateM3PerDay, unit: "m³/d", tone: "text-amber-300" },
          ].map((c) => (
            <div key={c.label} className="bg-surface-inset border border-border-subtle rounded p-2.5">
              <div className="text-[10px] text-ink-muted uppercase">{c.label}</div>
              <div className={`text-base font-semibold mt-0.5 ${c.tone}`}>
                {c.val} <span className="text-[10px] font-normal text-ink-muted">{c.unit}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          <div className="space-y-3">
            <div className="label-caps">Facility Actual Throughput vs Design Capacity</div>
            <CapacityVsThroughputRow label="Material Recovery Facility (MRF)" throughput={w.mrfSortedThroughputTpd} capacity={w.mrfDesignCapacityTpd} color="#38bdf8" />
            <CapacityVsThroughputRow label="Organic Composting" throughput={w.compostThroughputTpd} capacity={w.compostDesignCapacityTpd} color="#10b981" />
            <CapacityVsThroughputRow label="Biomethanation (Bio-CNG)" throughput={w.biomethanationThroughputTpd} capacity={w.biomethanationDesignCapacityTpd} color="#22d3ee" />
            <CapacityVsThroughputRow label="Waste-to-Energy (WtE)" throughput={w.wteThroughputTpd} capacity={w.wteDesignCapacityTpd} color="#818cf8" />
            <CapacityVsThroughputRow label="Sanitary Landfill Cell" throughput={w.landfillDisposedTpd} capacity={w.landfillDesignCapacityTpd} color="#f59e0b" />
          </div>

          <div className="space-y-3">
            <div className="label-caps">Assumed Municipal Waste Composition (% of stream)</div>
            <HorizontalBarChart
              maxValue={100}
              unit="%"
              items={[
                { label: "Organic / Wet Food & Garden", value: w.compositionPct.organic, color: "#10b981" },
                { label: "Dry Recyclable (Paper, Plastic, Metal, Glass)", value: w.compositionPct.recyclablePaperPlasticMetalGlass, color: "#38bdf8" },
                { label: "Inert & Construction / Demolition", value: w.compositionPct.inertConstruction, color: "#94a3b8" },
                { label: "Hazardous & E-Waste", value: w.compositionPct.hazardousAndEWaste, color: "#f43f5e" },
              ]}
            />
          </div>
        </div>
      </section>

      {/* All 7 Simulation Domain Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sim.domains.map((dom) => (
          <section key={dom.id} className="panel-card p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{dom.title}</h3>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-ink-muted">
                  Conf. {Math.round(dom.confidence * 100)}%
                </span>
                <ProvenanceBadge tone="Simulated" />
              </div>
            </div>

            <div className="divide-y divide-border-subtle">
              {dom.metrics.map((m) => (
                <div key={m.label} className="py-1.5 flex items-center justify-between gap-3">
                  <span className="text-ink-secondary">{m.label}</span>
                  <div className="flex items-center gap-2 font-mono">
                    <span className="text-ink-primary font-medium">
                      {m.value.toLocaleString()} {m.unit}
                    </span>
                    <ProvenanceBadge tone={m.status} label={m.status} />
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-surface-inset border border-border-subtle rounded p-2.5 space-y-1 text-[11px]">
              <div className="label-caps text-[10px]">Assumptions</div>
              {dom.assumptions.map((a, i) => <div key={i} className="text-ink-secondary">• {a}</div>)}
              <div className="label-caps text-[10px] pt-1.5">Limitations</div>
              {dom.limitations.map((l, i) => <div key={i} className="text-amber-200/90">• {l}</div>)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
