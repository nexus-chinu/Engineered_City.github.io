"use client";

import React, { useState } from "react";
import { Download, Printer, Upload } from "lucide-react";
import { useCityStore } from "@/lib/store/cityStore";
import { downloadProjectExport } from "@/lib/export/exporters";
import { ProvenanceBadge } from "@/components/ui/Badge";

export default function ExportsPage() {
  const hydrated = useCityStore((s) => s.hydrated);
  const project = useCityStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0] ?? null
  );
  const importProjectJson = useCityStore((s) => s.importProjectJson);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  if (!hydrated || !project) {
    return <div className="panel-card p-6 text-xs font-mono text-ink-muted">Loading Exports & Reports...</div>;
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importProjectJson(text);
    setImportMsg(res.ok ? `Imported "${file.name}" into workspace.` : `Import failed: ${res.error}`);
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <div className="label-caps">Exchange & Reporting</div>
          <h1 className="text-xl font-semibold">Exports & Planning Report</h1>
          <p className="text-xs text-ink-secondary max-w-2xl">
            Every enabled download button generates a real file directly from the active canonical Digital City Model.
            Formats requiring server-side GDAL, OpenCASCADE, or IfcOpenShell are clearly marked as planned.
          </p>
        </div>
        <div className="flex gap-2">
          <label className="btn-secondary cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import DCM JSON
            <input type="file" accept=".json,application/json" onChange={handleImport} className="hidden" />
          </label>
          <button type="button" onClick={() => window.print()} className="btn-primary">
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF Report
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="no-print panel-card p-3 text-xs font-mono text-accent-sky">{importMsg}</div>
      )}

      {/* Live Working Exports */}
      <section className="no-print grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        {[
          { fmt: "geojson" as const, title: "GeoJSON (.geojson)", desc: "RFC 7946 FeatureCollection with EPSG:4326 coords & full provenance. Ready for QGIS / MapLibre." },
          { fmt: "gltf" as const, title: "glTF 2.0 (.gltf)", desc: "Valid embedded-buffer 3D mesh export with PBR materials. Ready for Blender / Three.js / Unreal." },
          { fmt: "dxf" as const, title: "AutoCAD DXF (.dxf)", desc: "ASCII AC1009 CAD export with semantic layers (WATER, ROADS, FOOTPATHS, BUILDINGS, PARKS)." },
          { fmt: "csv" as const, title: "Entity Ledger (.csv)", desc: "Flat spreadsheet table with IDs, heights, GFA, land use, validation status, and source licenses." },
          { fmt: "json" as const, title: "Canonical DCM (.json)", desc: "Lossless reloadable project snapshot including specs, entities, scenarios, versions, and audit log." },
        ].map((item) => (
          <div key={item.fmt} className="panel-card p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink-primary">{item.title}</h2>
                <ProvenanceBadge tone="good" label="Live" />
              </div>
              <p className="text-ink-secondary leading-relaxed">{item.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => downloadProjectExport(project, item.fmt)}
              className="btn-secondary justify-center"
            >
              <Download className="w-3.5 h-3.5" /> Download {item.fmt.toUpperCase()}
            </button>
          </div>
        ))}

        <div className="panel-card p-4 space-y-2 border-border-subtle bg-surface-inset">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-secondary">Backend-Only Formats</h2>
            <ProvenanceBadge tone="neutral" label="Planned" />
          </div>
          <p className="text-ink-muted leading-relaxed">
            GeoPackage, GeoParquet, GeoTIFF, binary GLB, USD, FBX, IFC, and STEP require the containerized FastAPI +
            GDAL / IfcOpenShell / OpenCASCADE pipeline (not bundled in serverless frontend).
          </p>
        </div>
      </section>

      {/* Printable Planning Report Sheet */}
      <article className="panel-card print-surface p-6 space-y-5 text-xs">
        <div className="border-b border-border-subtle pb-4 flex items-start justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
              ENGINEERED CITY · Conceptual Urban Planning Report
            </div>
            <h2 className="text-lg font-semibold mt-1">{project.name}</h2>
            <p className="text-ink-secondary mt-1 max-w-2xl">{project.description}</p>
          </div>
          <div className="font-mono text-[10px] text-right text-ink-muted space-y-0.5 shrink-0">
            <div>Mode: {project.mode}</div>
            <div>Scale: {project.scale}</div>
            <div>Schema: {project.schemaVersion}</div>
            <div>Entities: {project.entities.length}</div>
          </div>
        </div>

        {project.simulation && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <div className="text-ink-muted">Engineering Feasibility</div>
              <div className="font-mono text-lg font-semibold">{project.simulation.pillars.engineeringFeasibility}/100</div>
            </div>
            <div>
              <div className="text-ink-muted">Environmental Sustainability</div>
              <div className="font-mono text-lg font-semibold">{project.simulation.pillars.environmentalSustainability}/100</div>
            </div>
            <div>
              <div className="text-ink-muted">Human-Centred Experience</div>
              <div className="font-mono text-lg font-semibold">{project.simulation.pillars.humanCentredExperience}/100</div>
            </div>
            <div>
              <div className="text-ink-muted">Architectural Quality</div>
              <div className="font-mono text-lg font-semibold">{project.simulation.pillars.architecturalQuality}/100</div>
            </div>
          </div>
        )}

        {project.simulation && (
          <div className="border-t border-border-subtle pt-4 space-y-2">
            <div className="font-semibold text-sm">Separated Waste Flow Summary (Conceptual Estimate)</div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 font-mono text-[11px]">
              <div>Generated: {project.simulation.waste.generatedTpd} t/d</div>
              <div>Collected: {project.simulation.waste.collectedTpd} t/d</div>
              <div>Uncollected Gap: {project.simulation.waste.uncollectedGapTpd} t/d</div>
              <div>MRF Throughput/Cap: {project.simulation.waste.mrfSortedThroughputTpd}/{project.simulation.waste.mrfDesignCapacityTpd} t/d</div>
              <div>Recycled: {project.simulation.waste.recycledThroughputTpd} t/d</div>
              <div>Compost+BioCNG: {(project.simulation.waste.compostThroughputTpd + project.simulation.waste.biomethanationThroughputTpd).toFixed(2)} t/d</div>
              <div>Landfill Residual: {project.simulation.waste.landfillDisposedTpd} t/d</div>
              <div>Est. Leachate: {project.simulation.waste.estimatedLeachateM3PerDay} m³/d</div>
            </div>
          </div>
        )}

        <div className="border-t border-border-subtle pt-4 space-y-1 text-[11px] text-ink-muted">
          <div className="font-semibold text-ink-secondary">Professional Limitation Disclaimer</div>
          <p>
            All massing, infrastructure, waste, water, energy, and environmental figures in this report are preliminary
            conceptual planning estimates labeled as Synthetic, Proposed, or Simulated unless explicitly attributed to a
            verified public source (e.g., OpenStreetMap ODbL or Open-Meteo CC BY 4.0). This report does NOT certify
            construction readiness, structural safety, environmental compliance, or statutory building permits.
          </p>
        </div>
      </article>
    </div>
  );
}
