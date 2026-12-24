import crypto from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "ec_session";

// Process-scoped fallback ONLY when ENGINEERED_SESSION_SECRET is unset (e.g. Preview hobby demo).
// Production deployments MUST configure ENGINEERED_SESSION_SECRET in environment variables.
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): { secret: string; isEphemeral: boolean } {
  const envSecret = process.env.ENGINEERED_SESSION_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return { secret: envSecret, isEphemeral: false };
  }
  return { secret: EPHEMERAL_FALLBACK_KEY, isEphemeral: true };
}

export interface SessionPayload {
  userId: string;
  email: string;
  displayName: string;
  role: "owner" | "planner" | "viewer";
  issuedAt: number;
  expiresAt: number;
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

export function signSession(payload: SessionPayload): { token: string; isEphemeral: boolean } {
  const { secret, isEphemeral } = getSigningSecret();
  const data = base64url(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  return { token: `${data}.${sig}`, isEphemeral };
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const { secret } = getSigningSecret();
  const expected = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as SessionPayload;
    if (typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) return null;
    if (!parsed.userId || !parsed.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<{
  session: SessionPayload | null;
  ephemeralSecretWarning: boolean;
}> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE_NAME)?.value;
  const { isEphemeral } = getSigningSecret();
  return {
    session: verifySessionToken(raw),
    ephemeralSecretWarning: isEphemeral,
  };
}

// Lightweight per-IP sliding window rate limiter for serverless protection
const rateStore = new Map<string, { timestamps: number[] }>();

export function checkRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const entry = rateStore.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
  if (entry.timestamps.length >= maxRequests) {
    rateStore.set(key, entry);
    return false;
  }
  entry.timestamps.push(now);
  rateStore.set(key, entry);
  // Prevent unbounded growth
  if (rateStore.size > 5000) {
    const firstKey = rateStore.keys().next().value;
    if (firstKey) rateStore.delete(firstKey);
  }
  return true;
}
