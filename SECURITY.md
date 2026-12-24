# Security Policy

## Scope and Posture

ENGINEERED CITY handles urban planning geometry, provenance metadata, and optional third-party data/AI adapters.

Key safeguards implemented in the codebase:

- **Secret isolation:** Database credentials, session secrets, AI keys, and storage keys are restricted to server-side environment variables and excluded via `.gitignore`. Only intentionally public values may use the `NEXT_PUBLIC_` prefix.
- **Server-side authorization:** API routes validate session tokens via HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
- **SSRF protection:** The `/api/geodata` server proxy only connects to an explicit allowlist of public geodata hosts (`nominatim.openstreetmap.org`, `overpass-api.de`, `api.open-meteo.com`, `air-quality-api.open-meteo.com`). Arbitrary user-supplied URLs are rejected.
- **Rate limiting:** Sliding-window per-IP request limits protect external API proxies and planning endpoints.
- **Input and AI output validation:** Request payloads and structured specifications are validated with Zod (`apps/web`) and Pydantic (`services/api`).
- **HTTP security headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and a restrictive `Content-Security-Policy` are configured in `apps/web/next.config.ts`.

## Professional Disclaimer

Outputs from ENGINEERED CITY (massing, simulations, climate/waste/water/energy estimates, exports) are conceptual planning and analysis aids. They are **not** construction-ready designs, structural-safety certifications, environmental impact approvals, or regulatory compliance determinations. Independent verification by licensed architects, civil/environmental engineers, and local authorities is required before real-world execution.

## Reporting a Vulnerability

Please do not open a public issue containing credentials, exploit payloads, or sensitive planning data. Report security concerns privately to the repository owner via GitHub Security Advisories on `nexus-chinu/Engineered-City`.
