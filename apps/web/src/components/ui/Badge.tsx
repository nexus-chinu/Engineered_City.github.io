"use client";

import React from "react";

type BadgeTone =
  | "Existing"
  | "Proposed"
  | "Synthetic"
  | "Derived"
  | "Imported"
  | "Simulated"
  | "verified"
  | "estimated"
  | "incomplete"
  | "good"
  | "caution"
  | "critical"
  | "neutral";

const TONE_MAP: Record<BadgeTone, string> = {
  Existing: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  Imported: "bg-indigo-500/15 text-indigo-300 border-indigo-500/35",
  Proposed: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  Synthetic: "bg-slate-500/15 text-slate-300 border-slate-500/35",
  Derived: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
  Simulated: "bg-violet-500/15 text-violet-300 border-violet-500/35",
  verified: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  estimated: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  incomplete: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  good: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  caution: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  critical: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  neutral: "bg-slate-500/15 text-slate-300 border-slate-500/35",
};

export function ProvenanceBadge({
  tone,
  label,
}: {
  tone: BadgeTone;
  label?: string;
}) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider border rounded ${TONE_MAP[tone]}`}
    >
      {label ?? tone}
    </span>
  );
}
