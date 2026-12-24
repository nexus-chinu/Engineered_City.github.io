import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  getServerSession,
  signSession,
} from "@/lib/auth/session";

const SignInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(120),
  displayName: z.string().trim().min(2).max(80).optional(),
});

export async function GET() {
  const { session, ephemeralSecretWarning } = await getServerSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    user: session
      ? {
          userId: session.userId,
          email: session.email,
          displayName: session.displayName,
          role: session.role,
          expiresAt: session.expiresAt,
        }
      : null,
    authMode: "local_workspace_cookie",
    ephemeralSecretWarning,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SignInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid sign-in details." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const userId = `usr_${crypto.createHash("sha256").update(email).digest("hex").slice(0, 12)}`;
    const displayName = parsed.data.displayName || email.split("@")[0];
    const now = Date.now();
    const payload = {
      userId,
      email,
      displayName,
      role: "owner" as const,
      issuedAt: now,
      expiresAt: now + 7 * 24 * 60 * 60 * 1000,
    };

    const { token, isEphemeral } = signSession(payload);
    const res = NextResponse.json({
      authenticated: true,
      user: payload,
      authMode: "local_workspace_cookie",
      ephemeralSecretWarning: isEphemeral,
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false, user: null });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
