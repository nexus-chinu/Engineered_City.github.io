"use client";

import React, { useEffect, useState } from "react";
import { LogOut, Shield, UserCheck } from "lucide-react";
import { useCityStore } from "@/lib/store/cityStore";
import { ProvenanceBadge } from "@/components/ui/Badge";

interface HealthState {
  runtimeMode?: string;
  notice?: string;
  capabilities?: Record<string, boolean>;
}

interface SessionState {
  authenticated: boolean;
  user: { userId: string; email: string; displayName: string; role: string } | null;
  ephemeralSecretWarning?: boolean;
}

export default function SettingsPage() {
  const project = useCityStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0] ?? null
  );
  const [health, setHealth] = useState<HealthState | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const [h, s] = await Promise.all([
        fetch("/api/health").then((r) => r.json()),
        fetch("/api/auth/session").then((r) => r.json()),
      ]);
      setHealth(h);
      setSession(s);
    } catch {
      setAuthMsg("Could not read runtime health endpoint.");
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, displayName: displayName || undefined }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMsg(data.error ?? "Sign-in failed.");
      return;
    }
    setEmail("");
    setDisplayName("");
    setAuthMsg("Signed in via HMAC-SHA256 HttpOnly session cookie.");
    await refresh();
  };

  const signOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setAuthMsg("Signed out.");
    await refresh();
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border-subtle pb-4 space-y-1">
        <div className="label-caps">Settings & Governance</div>
        <h1 className="text-xl font-semibold">Workspace Security, Runtime & Audit Log</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        {/* Session Auth */}
        <section className="panel-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-accent-sky" /> Server-Side Session Auth
            </h2>
            <ProvenanceBadge tone={session?.authenticated ? "good" : "neutral"} label={session?.authenticated ? "Signed In" : "Guest"} />
          </div>

          {session?.authenticated && session.user ? (
            <div className="space-y-3">
              <div className="bg-surface-inset border border-border-subtle rounded p-3 font-mono text-[11px] space-y-1">
                <div>User: {session.user.displayName} ({session.user.email})</div>
                <div>ID: {session.user.userId}</div>
                <div>Role: {session.user.role}</div>
              </div>
              <button type="button" onClick={signOut} className="btn-secondary">
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          ) : (
            <form onSubmit={signIn} className="space-y-2.5">
              <p className="text-ink-secondary">
                Create a local signed HttpOnly session cookie to test server-side protected routes (`/api/projects`).
                Production multi-tenant auth requires an OIDC/Clerk/Supabase Auth provider.
              </p>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="planner@example.com"
                className="input-field"
              />
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name (optional)"
                className="input-field"
              />
              <button type="submit" className="btn-primary">Sign In Workspace</button>
            </form>
          )}
          {session?.ephemeralSecretWarning && (
            <p className="text-[10px] text-amber-300 font-mono">
              Note: Set ENGINEERED_SESSION_SECRET in Vercel env vars for persistent cross-invocation signing.
            </p>
          )}
          {authMsg && <p className="text-[11px] text-accent-sky">{authMsg}</p>}
        </section>

        {/* Runtime Capabilities */}
        <section className="panel-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Shield className="w-4 h-4 text-accent-emerald" /> Live Runtime Capabilities
            </h2>
            <span className="font-mono text-[10px] text-ink-muted">{health?.runtimeMode ?? "..."}</span>
          </div>
          <p className="text-ink-secondary">{health?.notice}</p>
          {health?.capabilities && (
            <div className="divide-y divide-border-subtle font-mono text-[11px]">
              {Object.entries(health.capabilities).map(([k, v]) => (
                <div key={k} className="py-1.5 flex items-center justify-between">
                  <span className="text-ink-secondary">{k}</span>
                  <ProvenanceBadge tone={v ? "good" : "caution"} label={v ? "enabled" : "disabled / pending"} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Audit Log */}
      <section className="panel-card p-4 space-y-3 text-xs">
        <div className="label-caps">Workspace Audit Log ({project?.auditLog.length ?? 0} entries)</div>
        <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle font-mono text-[11px]">
          {(project?.auditLog ?? []).map((entry) => (
            <div key={entry.id} className="py-1.5 flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <span className="text-accent-sky mr-2">{entry.action}</span>
                <span className="font-sans text-ink-primary">{entry.detail}</span>
              </div>
              <span className="text-ink-muted text-[10px] shrink-0">
                {new Date(entry.timestamp).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
