import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import { CitySpecificationSchema } from "@/lib/city-model/schema";

export async function GET() {
  const { session } = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required to access server-side workspace projects." },
      { status: 401 }
    );
  }
  return NextResponse.json({
    persistenceMode: process.env.DATABASE_URL ? "postgis_configured" : "local_browser_only",
    userId: session.userId,
    projects: [],
    notice: process.env.DATABASE_URL
      ? "PostGIS configured; connect FastAPI service for full spatial queries."
      : "No server database connected yet — active projects are persisted safely in your browser LocalStorage and downloadable as canonical JSON.",
  });
}

export async function POST(req: NextRequest) {
  const { session } = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in first to validate and register projects server-side." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CitySpecificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Specification validation failed.", issues: parsed.error.issues }, { status: 422 });
  }

  return NextResponse.json({
    validated: true,
    ownerId: session.userId,
    persistenceMode: "local_browser_only",
    spec: parsed.data,
    notice: "Specification validated server-side. No remote PostGIS database is provisioned in this deployment; save locally in browser storage.",
  });
}
