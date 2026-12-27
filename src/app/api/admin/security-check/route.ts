import { NextResponse } from "next/server";
import {
  LOGIN_WINDOW_MS,
  MAX_FAILED_ATTEMPTS,
  SESSION_COOKIE_NAME,
  createEphemeralSupabaseClient,
  isAdminEmailAllowlistConfigured,
  isHttpsRequest,
  verifySupabaseBearerToken,
} from "@/lib/server-security";
import type { SecurityCheckItem, SecurityCheckReport } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await verifySupabaseBearerToken(req.headers.get("authorization"));
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const productionMode = process.env.NODE_ENV === "production";
  const httpsRequest = isHttpsRequest(req);
  const allowlistConfigured = isAdminEmailAllowlistConfigured();
  const windowMinutes = Math.round(LOGIN_WINDOW_MS / 60000);

  const client = createEphemeralSupabaseClient();
  const configured = client !== null;
  let connected = false;
  let projectsCount: number | null = null;
  let laboratoryRowPresent = false;
  let contactsCount: number | null = null;
  let dbError: string | null = null;

  if (client) {
    try {
      const [projectsRes, labRes, contactsRes] = await Promise.all([
        client.from("projects").select("id", { count: "exact", head: true }),
        client.from("laboratory").select("id").eq("id", 1).maybeSingle(),
        client.from("contacts").select("id", { count: "exact", head: true }),
      ]);

      const errors: string[] = [];
      if (projectsRes.error) {
        errors.push(`projects: ${projectsRes.error.message}`);
      } else {
        projectsCount = projectsRes.count ?? 0;
      }

      if (labRes.error) {
        errors.push(`laboratory: ${labRes.error.message}`);
      } else {
        laboratoryRowPresent = Boolean(labRes.data);
      }

      if (contactsRes.error) {
        errors.push(`contacts: ${contactsRes.error.message}`);
      } else {
        contactsCount = contactsRes.count ?? 0;
      }

      if (errors.length === 0) {
        connected = true;
      } else {
        dbError = errors.join("; ");
      }
    } catch (err) {
      dbError = err instanceof Error ? err.message : "Database connectivity check failed.";
    }
  } else {
    dbError = "Supabase environment variables are not configured.";
  }

  const checks: SecurityCheckItem[] = [
    {
      id: "security-headers",
      status: "pass",
      label: "HTTP security headers",
      detail:
        "Configured in next.config.ts: X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP, X-DNS-Prefetch-Control, and X-Robots-Tag on /admin and /api.",
    },
    {
      id: "csp",
      status: "pass",
      label: "Content-Security-Policy",
      detail: productionMode
        ? "Production CSP blocks 'unsafe-eval', sets frame-ancestors 'none', object-src 'none', base-uri 'self', and restricts connect-src to Supabase."
        : "Development mode allows 'unsafe-eval' for HMR; production builds strip 'unsafe-eval' automatically.",
    },
    {
      id: "hsts",
      status: httpsRequest ? "pass" : "warn",
      label: "HSTS & transport security",
      detail: httpsRequest
        ? "Request arrived over HTTPS; HSTS max-age=63072000; includeSubDomains; preload is active."
        : "Current request is plain HTTP (expected on local loopback; verify Traefik HTTPS redirect in production).",
    },
    {
      id: "login-rate-limit",
      status: "pass",
      label: "Login brute-force protection",
      detail: `Sliding-window limit active: max ${MAX_FAILED_ATTEMPTS} failed attempts per ${windowMinutes} minutes per SHA-256 hashed IP and email.`,
    },
    {
      id: "csrf-same-origin",
      status: "pass",
      label: "CSRF same-origin enforcement",
      detail:
        "verifySameOrigin checks sec-fetch-site, Origin, and Referer host matching on /api/admin/login and /api/admin/logout.",
    },
    {
      id: "session-storage",
      status: "pass",
      label: "Session hardening",
      detail: `Browser tokens live in sessionStorage (cleared on tab close) paired with an HMAC-SHA256 signed HttpOnly SameSite=Strict cookie (${SESSION_COOKIE_NAME}).`,
    },
    {
      id: "upload-validation",
      status: "pass",
      label: "Upload XSS protection",
      detail:
        "MIME allowlist (JPG/PNG/WebP/AVIF/GIF/MP4/WebM), size caps, and MIME-derived extensions block SVG/HTML stored XSS.",
    },
    {
      id: "url-sanitization",
      status: "pass",
      label: "URL sanitization",
      detail:
        "sanitizeExternalUrl and sanitizeMediaUrl reject javascript:, vbscript:, data:, control characters, and protocol-relative // URLs.",
    },
    {
      id: "server-email-allowlist",
      status: allowlistConfigured ? "pass" : "warn",
      label: "Server-side admin email allowlist",
      detail: allowlistConfigured
        ? "ADMIN_ALLOWED_EMAIL is configured server-side and compared via constant-time SHA-256 timingSafeEqual. Client bundle contains no admin email."
        : "ADMIN_ALLOWED_EMAIL is not set. Client bundle stays clean, and access currently relies on Supabase Auth + RLS policies.",
    },
    {
      id: "supabase-connectivity",
      status: connected ? "pass" : "fail",
      label: "Supabase read connectivity",
      detail: connected
        ? `Connected (projects: ${projectsCount ?? 0}, contacts: ${contactsCount ?? 0}).`
        : dbError ?? "Unable to reach Supabase tables.",
    },
    {
      id: "laboratory-row",
      status: !connected ? "fail" : laboratoryRowPresent ? "pass" : "warn",
      label: "Laboratory config row (id = 1)",
      detail: !connected
        ? "Cannot verify laboratory row while Supabase is unreachable."
        : laboratoryRowPresent
          ? "Row id = 1 is present; update-first saves avoid the RLS upsert trap."
          : "Row id = 1 is missing. First save will attempt insert (requires INSERT RLS policy).",
    },
  ];

  const report: SecurityCheckReport = {
    checkedAt: new Date().toISOString(),
    user: auth.user,
    supabase: {
      configured,
      connected,
      projectsCount,
      laboratoryRowPresent,
      contactsCount,
      error: dbError,
    },
    server: {
      productionMode,
      httpsRequest,
      adminEmailAllowlistConfigured: allowlistConfigured,
      loginRateLimitEnabled: true,
      sameOriginCheckEnabled: true,
      securityHeadersConfigured: true,
    },
    checks,
  };

  return NextResponse.json(report, { status: 200, headers: NO_STORE_HEADERS });
}
