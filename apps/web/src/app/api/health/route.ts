import { NextResponse } from "next/server";

export async function GET() {
  const hasBackend = Boolean(process.env.BACKEND_API_URL);
  const hasDatabase = Boolean(process.env.DATABASE_URL || process.env.SUPABASE_URL);
  const hasAiKey = Boolean(process.env.AI_API_KEY);
  const hasSessionSecret = Boolean(
    process.env.ENGINEERED_SESSION_SECRET && process.env.ENGINEERED_SESSION_SECRET.length >= 16
  );

  return NextResponse.json({
    status: "ok",
    service: "engineered-city-web",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
    runtimeMode: hasBackend && hasDatabase ? "connected_backend" : "local_browser_persistence",
    capabilities: {
      publicGeodataProxy: true,
      deterministicBriefParser: true,
      externalLlmAdapter: hasAiKey,
      postgisBackendConnected: hasDatabase,
      fastApiBackendConnected: hasBackend,
      tripo3dEnabled: false,
      persistentSessionSecretConfigured: hasSessionSecret,
    },
    notice: hasBackend
      ? "Connected to configured external FastAPI backend."
      : "Running in transparent Local / Browser Persistence Mode. No backend database or paid LLM API is configured.",
  });
}
