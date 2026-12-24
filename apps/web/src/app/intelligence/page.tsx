"use client";

import React, { useState } from "react";
import { AlertTriangle, Globe, Search } from "lucide-react";
import { RealWorldSnapshot } from "@/lib/city-model/types";
import { ProvenanceBadge } from "@/components/ui/Badge";

const PRESET_SITES = [
  { label: "Chandigarh Sector 17, India", lat: 30.7398, lon: 76.7827 },
  { label: "Copenhagen Nordhavn, Denmark", lat: 55.7069, lon: 12.5964 },
  { label: "Barcelona Eixample, Spain", lat: 41.3917, lon: 2.1649 },
  { label: "Singapore Marina / Tiong Bahru", lat: 1.2868, lon: 103.827 },
];

export default function UrbanIntelligencePage() {
  const [query, setQuery] = useState("Chandigarh, India");
  const [radiusM, setRadiusM] = useState(400);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RealWorldSnapshot | null>(null);

  const runLookup = async (payload: { query?: string; latitude?: number; longitude?: number }) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/geodata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, radiusM }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Lookup failed.");
        return;
      }
      setSnapshot(data as RealWorldSnapshot);
    } catch {
      setError("Network error querying /api/geodata.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border-subtle pb-4 space-y-1">
        <div className="label-caps">Phase 3 · Real-World Intelligence</div>
        <h1 className="text-xl font-semibold">Live Public Geodata & Provenance Registry</h1>
        <p className="text-xs text-ink-secondary max-w-2xl">
          Queries OpenStreetMap Nominatim (geocoding), Overpass API (≤600 m radius fair-use), Open-Meteo Elevation DEM,
          Forecast Weather, and CAMS Air Quality via an SSRF-safe, rate-limited server proxy. Unavailable or private
          municipal datasets are always reported honestly as MISSING.
        </p>
      </div>

      {/* Query Bar */}
      <div className="panel-card p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="City, district, or street..."
            className="input-field flex-1"
          />
          <select
            value={radiusM}
            onChange={(e) => setRadiusM(Number(e.target.value))}
            className="input-field md:w-36 font-mono"
          >
            <option value={250}>250 m radius</option>
            <option value={400}>400 m radius</option>
            <option value={600}>600 m radius</option>
          </select>
          <button
            type="button"
            disabled={loading || query.trim().length < 2}
            onClick={() => runLookup({ query })}
            className="btn-primary whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            {loading ? "Querying..." : "Analyze Site"}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_SITES.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setQuery(s.label);
                runLookup({ query: s.label, latitude: s.lat, longitude: s.lon });
              }}
              className="btn-secondary !py-1 text-[11px]"
            >
              <Globe className="w-3 h-3 text-accent-sky" /> {s.label}
            </button>
          ))}
        </div>
        {error && <div className="text-xs text-accent-rose">{error}</div>}
      </div>

      {!snapshot ? (
        <div className="panel-card p-8 text-center text-xs text-ink-muted">
          Select a preset site or enter a real-world location above to retrieve live verified observations and inspect coverage gaps.
        </div>
      ) : (
        <div className="space-y-4">
          {snapshot.warnings.length > 0 && (
            <div className="panel-card p-3.5 border-amber-500/35 bg-amber-500/5 space-y-1 text-xs text-amber-200">
              {snapshot.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-accent-amber" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="panel-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="label-caps">Site & DEM Elevation</span>
                <ProvenanceBadge tone={snapshot.elevationM != null ? "verified" : "incomplete"} />
              </div>
              <div className="font-mono space-y-1 text-[11px]">
                <div>Lat: {snapshot.latitude.toFixed(5)}°</div>
                <div>Lon: {snapshot.longitude.toFixed(5)}°</div>
                <div>Center Elev: {snapshot.elevationM != null ? `${snapshot.elevationM.toFixed(1)} m` : "MISSING"}</div>
                <div className="text-ink-muted truncate">{snapshot.query}</div>
              </div>
            </div>

            <div className="panel-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="label-caps">Current Meteorology</span>
                <ProvenanceBadge tone={snapshot.weather ? "verified" : "incomplete"} />
              </div>
              {snapshot.weather ? (
                <div className="font-mono space-y-1 text-[11px]">
                  <div>Temp: {snapshot.weather.temperatureC ?? "—"} °C</div>
                  <div>Humidity: {snapshot.weather.humidityPct ?? "—"} %</div>
                  <div>Wind: {snapshot.weather.windSpeedMs ?? "—"} m/s @ {snapshot.weather.windDirectionDeg ?? "—"}°</div>
                  <div>Pressure: {snapshot.weather.pressureHpa ?? "—"} hPa</div>
                </div>
              ) : (
                <div className="text-ink-muted">Unavailable from upstream API</div>
              )}
            </div>

            <div className="panel-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="label-caps">Air Quality (CAMS)</span>
                <ProvenanceBadge tone={snapshot.airQuality ? "verified" : "incomplete"} />
              </div>
              {snapshot.airQuality ? (
                <div className="font-mono space-y-1 text-[11px]">
                  <div>US AQI: {snapshot.airQuality.usAqi ?? "—"}</div>
                  <div>European AQI: {snapshot.airQuality.europeanAqi ?? "—"}</div>
                  <div>PM2.5: {snapshot.airQuality.pm25 ?? "—"} µg/m³</div>
                  <div>PM10: {snapshot.airQuality.pm10 ?? "—"} µg/m³</div>
                </div>
              ) : (
                <div className="text-ink-muted">Unavailable from upstream API</div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="panel-card p-4 space-y-2">
              <div className="label-caps">Source Provenance Ledger</div>
              <div className="space-y-2">
                {snapshot.provenance.map((p, idx) => (
                  <div key={idx} className="bg-surface-inset border border-border-subtle rounded p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink-primary">{p.sourceName}</span>
                      <ProvenanceBadge tone={p.quality === "verified" ? "verified" : "incomplete"} label={p.quality} />
                    </div>
                    <div className="font-mono text-[10px] text-ink-muted">
                      {p.organization} · {p.license} · {p.crs} · {p.coverage}
                    </div>
                    {p.sourceUrl && (
                      <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="text-[10px] text-accent-sky hover:underline">
                        {p.sourceUrl}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-card p-4 space-y-2">
              <div className="label-caps">Explicitly Missing / Unavailable Data</div>
              <p className="text-[11px] text-ink-secondary">
                ENGINEERED CITY refuses to fabricate unverified real-world municipal records. Acquire these datasets
                from authorized municipal portals before engineering design:
              </p>
              <ul className="space-y-1.5 pt-1">
                {snapshot.missingData.map((m, i) => (
                  <li key={i} className="bg-surface-inset border border-border-subtle rounded px-2.5 py-1.5 font-mono text-[11px] text-amber-200">
                    • {m}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
