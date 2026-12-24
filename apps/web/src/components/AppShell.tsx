"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Boxes,
  Compass,
  Download,
  GitCompare,
  Globe,
  Home,
  PlusSquare,
  Redo2,
  Save,
  Settings,
  Undo2,
} from "lucide-react";
import { useCityStore } from "@/lib/store/cityStore";
import { downloadProjectExport } from "@/lib/export/exporters";

const NAV_ITEMS = [
  { href: "/", label: "Observatory", icon: Home },
  { href: "/create", label: "Create City", icon: PlusSquare },
  { href: "/studio", label: "City Studio", icon: Boxes },
  { href: "/intelligence", label: "Urban Intel", icon: Globe },
  { href: "/library", label: "Design Library", icon: BookOpen },
  { href: "/simulation", label: "Simulation Lab", icon: Activity },
  { href: "/scenarios", label: "Scenario Lab", icon: GitCompare },
  { href: "/exports", label: "Exports & Reports", icon: Download },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hydrate = useCityStore((s) => s.hydrate);
  const hydrated = useCityStore((s) => s.hydrated);
  const projects = useCityStore((s) => s.projects);
  const activeProjectId = useCityStore((s) => s.activeProjectId);
  const setActiveProject = useCityStore((s) => s.setActiveProject);
  const switchScenario = useCityStore((s) => s.switchScenario);
  const undo = useCityStore((s) => s.undo);
  const redo = useCityStore((s) => s.redo);
  const pastLen = useCityStore((s) => s.past.length);
  const futureLen = useCityStore((s) => s.future.length);
  const saveStatus = useCityStore((s) => s.saveStatus);
  const storageBackend = useCityStore((s) => s.storageBackend);
  const persistNow = useCityStore((s) => s.persistNow);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  const isStudio = pathname === "/studio";

  return (
    <div className="min-h-screen flex bg-surface-base text-ink-primary">
      {/* Left Navigation Rail */}
      <aside className="no-print w-52 shrink-0 border-r border-border-subtle bg-surface-panel flex flex-col justify-between">
        <div>
          <Link
            href="/"
            className="flex items-center gap-2.5 px-4 h-12 border-b border-border-subtle hover:bg-surface-elevated/50 transition-colors"
          >
            <div className="w-6 h-6 rounded bg-accent-sky/15 border border-accent-sky/40 flex items-center justify-center">
              <Compass className="w-3.5 h-3.5 text-accent-sky" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold tracking-wider text-ink-primary">
                ENGINEERED CITY
              </div>
              <div className="text-[10px] font-mono text-ink-muted">DCM v1.0</div>
            </div>
          </Link>

          <nav className="p-2 space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] transition-colors ${
                    active
                      ? "bg-accent-sky/10 text-accent-sky border border-accent-sky/25 font-medium"
                      : "text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary border border-transparent"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-border-subtle space-y-1.5 text-[11px] text-ink-muted">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-accent-amber" />
            <span className="font-mono">Local Persistence Mode</span>
          </div>
          <p className="leading-snug text-[10px]">
            Conceptual planning & simulation only. Not certified for construction.
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Engineering Status Bar */}
        <header className="no-print h-12 shrink-0 border-b border-border-subtle bg-surface-panel/95 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {hydrated && activeProject ? (
              <>
                <select
                  aria-label="Active project"
                  value={activeProject.id}
                  onChange={(e) => setActiveProject(e.target.value)}
                  className="bg-surface-inset border border-border-subtle rounded px-2 py-1 text-xs font-medium text-ink-primary max-w-[230px] truncate"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded border border-border-strong text-ink-secondary">
                  {activeProject.mode === "real_world_redevelopment"
                    ? "MODE A · REDEV"
                    : "MODE B · FICTIONAL"}
                </span>
                <select
                  aria-label="Active scenario"
                  value={activeProject.activeScenarioId}
                  onChange={(e) => switchScenario(e.target.value)}
                  className="hidden md:block bg-surface-inset border border-border-subtle rounded px-2 py-1 text-[11px] font-mono text-ink-secondary max-w-[180px]"
                >
                  {activeProject.scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <span className="text-xs text-ink-muted font-mono">
                Loading Digital City Workspace...
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={undo}
              disabled={pastLen === 0}
              title="Undo last city edit"
              className="btn-secondary !px-2 !py-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={futureLen === 0}
              title="Redo city edit"
              className="btn-secondary !px-2 !py-1"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={persistNow}
              title={`Save workspace to ${storageBackend}`}
              className="btn-secondary !py-1 text-xs"
            >
              <Save className="w-3.5 h-3.5 text-accent-emerald" />
              <span className="hidden sm:inline font-mono text-[11px]">
                {saveStatus === "saved" ? "Saved" : saveStatus === "saving" ? "Saving" : saveStatus === "error" ? "Err" : "Save"}
              </span>
            </button>
            <button
              type="button"
              disabled={!activeProject}
              onClick={() => activeProject && downloadProjectExport(activeProject, "geojson")}
              title="Quick export GeoJSON"
              className="btn-secondary !py-1 text-xs hidden sm:inline-flex"
            >
              <Download className="w-3.5 h-3.5" />
              <span>GeoJSON</span>
            </button>
            <Link
              href="/settings"
              className="btn-secondary !py-1 text-[11px] font-mono"
              title="Workspace account & runtime settings"
            >
              Account
            </Link>
          </div>
        </header>

        <main className={isStudio ? "flex-1 min-h-0 flex flex-col" : "flex-1 p-5 lg:p-6 max-w-[1440px] w-full mx-auto"}>
          {children}
        </main>
      </div>
    </div>
  );
}
