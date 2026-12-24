"use client";

import React from "react";

export function HorizontalBarChart({
  items,
  maxValue,
  unit = "",
}: {
  items: Array<{ label: string; value: number; color: string; sublabel?: string }>;
  maxValue?: number;
  unit?: string;
}) {
  const peak = maxValue ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, (item.value / peak) * 100));
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-ink-secondary">{item.label}</span>
              <span className="font-mono text-ink-primary">
                {item.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                {unit ? ` ${unit}` : ""}
                {item.sublabel ? (
                  <span className="text-ink-muted ml-1.5 text-[10px]">{item.sublabel}</span>
                ) : null}
              </span>
            </div>
            <div className="h-2 w-full bg-surface-inset rounded overflow-hidden border border-border-subtle">
              <div
                className="h-full rounded transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CapacityVsThroughputRow({
  label,
  throughput,
  capacity,
  color,
}: {
  label: string;
  throughput: number;
  capacity: number;
  color: string;
}) {
  const denom = Math.max(0.01, capacity, throughput);
  const pct = Math.min(100, (throughput / denom) * 100);
  const utilPct = capacity > 0 ? (throughput / capacity) * 100 : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-ink-secondary font-medium">{label}</span>
        <span className="font-mono text-[11px] text-ink-primary">
          Throughput {throughput.toFixed(2)} / Cap {capacity.toFixed(2)} t/d{" "}
          <span className={utilPct > 95 ? "text-accent-amber" : "text-ink-muted"}>
            ({utilPct.toFixed(0)}%)
          </span>
        </span>
      </div>
      <div className="relative h-2.5 bg-surface-inset border border-border-subtle rounded overflow-hidden">
        <div
          className="h-full rounded"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
