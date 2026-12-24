"use client";

import React, { useState } from "react";
import { ExternalLink } from "lucide-react";
import { URBAN_PRECEDENTS } from "@/lib/data/design-library";
import { HorizontalBarChart } from "@/components/charts/SimpleCharts";

export default function DesignLibraryPage() {
  const [filter, setFilter] = useState("");
  const items = URBAN_PRECEDENTS.filter((p) =>
    filter.trim()
      ? `${p.name} ${p.location} ${p.climate} ${p.typology}`.toLowerCase().includes(filter.toLowerCase())
      : true
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <div className="label-caps">Phase 5 · Design & Reference Intelligence</div>
          <h1 className="text-xl font-semibold">Urban Precedent Library</h1>
          <p className="text-xs text-ink-secondary max-w-2xl">
            Explainable design precedents with attribution, license notices, materials, climate context, and human-scale
            evaluation scores. No copyrighted assets copied; no endorsement implied.
          </p>
        </div>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter city, climate, typology..."
          className="input-field md:w-64"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((p) => (
          <article key={p.id} className="panel-card p-4 space-y-3 text-xs flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-ink-primary">{p.name}</h2>
                  <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                    {p.location} · {p.year} · {p.climate}
                  </div>
                </div>
                <a
                  href={p.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary !py-1 !px-2 text-[10px] shrink-0"
                >
                  Source <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="text-[11px] text-ink-secondary">
                <span className="text-ink-muted">Author/Org:</span> {p.authorOrOrg} ·{" "}
                <span className="text-ink-muted">Typology:</span> {p.typology}
              </div>

              <div>
                <div className="label-caps mb-1">Core Principles</div>
                <ul className="space-y-1 text-ink-secondary">
                  {p.principles.map((pr, i) => (
                    <li key={i}>• {pr}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {p.materials.map((m) => (
                  <span
                    key={m}
                    className="px-2 py-0.5 bg-surface-inset border border-border-subtle rounded text-[10px] font-mono text-ink-secondary"
                  >
                    {m}
                  </span>
                ))}
              </div>

              <p className="text-[11px] text-ink-secondary bg-surface-inset border border-border-subtle rounded p-2">
                <strong className="text-ink-primary">Human Scale Note:</strong> {p.humanScaleNotes}
              </p>

              <HorizontalBarChart
                maxValue={100}
                unit="/100"
                items={[
                  { label: "Street Enclosure", value: p.scores.streetEnclosure, color: "#38bdf8" },
                  { label: "Active Frontage", value: p.scores.activeFrontage, color: "#10b981" },
                  { label: "Shade & Ventilation", value: p.scores.shadeAndVentilation, color: "#f59e0b" },
                  { label: "Universal Access", value: p.scores.universalAccess, color: "#818cf8" },
                  { label: "Public Realm Quality", value: p.scores.publicRealmQuality, color: "#22d3ee" },
                ]}
              />
            </div>

            <div className="pt-2 border-t border-border-subtle text-[10px] text-ink-muted font-mono">
              {p.licenseNote}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
