import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { sanitizeExternalUrl } from "@/lib/security";
import {
  SESSION_COOKIE_NAME,
  createEphemeralSupabaseClient,
  getClientIp,
  verifySameOrigin,
} from "@/lib/server-security";
import type { AnalyticsDeviceType, AnalyticsEventType } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_EVENT_TYPES = new Set<AnalyticsEventType>([
  "pageview",
  "project_view",
  "contact_click",
  "project_external_click",
  "email_copy",
]);

const BOT_UA_RE =
  /bot|crawler|spider|slurp|mediapartners|facebookexternalhit|bingpreview|whatsapp|telegrambot|discordbot|headlesschrome|lighthouse|playwright|puppeteer|curl|wget|python-requests|go-http-client|axios|node-fetch|uptime/i;

const RATE_WINDOW_MS = 60 * 1000;
const MAX_EVENTS_PER_WINDOW = 60;
const MAX_TRACKED_IPS = 5000;
const FALLBACK_HASH_SALT = randomBytes(32).toString("hex");

const collectHits = new Map<string, number[]>();

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow",
};

function getVisitorSalt(): string {
  const configured = process.env.ADMIN_COOKIE_SECRET?.trim();
  return configured && configured.length > 0 ? configured : FALLBACK_HASH_SALT;
}

function isRateLimited(ipKey: string, now: number): boolean {
  const existing = collectHits.get(ipKey) ?? [];
  const active = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (active.length >= MAX_EVENTS_PER_WINDOW) {
    collectHits.set(ipKey, active);
    return true;
  }
  if (active.length === 0 && collectHits.size >= MAX_TRACKED_IPS) {
    for (const [k, list] of collectHits.entries()) {
      const kept = list.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (kept.length === 0) collectHits.delete(k);
      else collectHits.set(k, kept);
    }
    while (collectHits.size >= MAX_TRACKED_IPS) {
      const oldest = collectHits.keys().next().value;
      if (oldest === undefined) break;
      collectHits.delete(oldest);
    }
  }
  active.push(now);
  collectHits.set(ipKey, active);
  return false;
}

function hasAdminSessionCookie(req: Request): boolean {
  const cookie = req.headers.get("cookie") ?? "";
  return cookie.includes(`${SESSION_COOKIE_NAME}=`);
}

function detectDeviceType(ua: string): AnalyticsDeviceType {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    return "tablet";
  }
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

function extractReferrerHost(rawReferrer: string | undefined, req: Request): string {
  if (!rawReferrer) return "direct";
  const trimmed = rawReferrer.trim();
  if (!trimmed) return "direct";

  try {
    const parsed = new URL(trimmed);
    const refHost = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!refHost) return "direct";

    const currentHost = (
      req.headers.get("x-forwarded-host")?.split(",")[0] ??
      req.headers.get("host") ??
      ""
    )
      .trim()
      .toLowerCase()
      .split(":")[0]
      .replace(/^www\./, "");

    if (
      refHost === currentHost ||
      refHost === "hhppll.online" ||
      refHost === "localhost" ||
      refHost === "127.0.0.1"
    ) {
      return "direct";
    }
    return refHost.slice(0, 160);
  } catch {
    return "direct";
  }
}

function extractCountry(req: Request): string | null {
  const headerCode =
    req.headers.get("cf-ipcountry") ??
    req.headers.get("x-vercel-ip-country") ??
    req.headers.get("x-country-code") ??
    req.headers.get("x-geo-country");
  if (headerCode) {
    const clean = headerCode.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(clean) && clean !== "XX" && clean !== "T1") {
      return clean;
    }
  }
  const acceptLang = req.headers.get("accept-language");
  if (acceptLang) {
    const match = acceptLang.match(/\b[a-z]{2}-([A-Z]{2})\b/);
    if (match?.[1]) return match[1];
  }
  return null;
}

function normalizePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  const clean = trimmed.split("?")[0]?.split("#")[0] ?? "/";
  if (!clean || clean.startsWith("/admin") || clean.startsWith("/api")) return null;
  return clean.slice(0, 255);
}

function normalizeUtm(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  return clean ? clean.slice(0, 80) : null;
}

export async function POST(req: Request): Promise<NextResponse> {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  // Exclude authenticated admin sessions from visitor statistics.
  if (hasAdminSessionCookie(req)) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const ua = (req.headers.get("user-agent") ?? "").slice(0, 400);
  if (!ua || BOT_UA_RE.test(ua)) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(req);
  const ipHash = createHash("sha256").update(ip, "utf8").digest("hex");
  if (isRateLimited(ipHash, Date.now())) {
    return new NextResponse(null, { status: 429, headers: NO_STORE_HEADERS });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid payload." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const record = body as Record<string, unknown>;
  const eventType = record.eventType;
  if (
    typeof eventType !== "string" ||
    !VALID_EVENT_TYPES.has(eventType as AnalyticsEventType)
  ) {
    return NextResponse.json(
      { error: "Invalid eventType." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const cleanPath = normalizePath(record.path);
  if (!cleanPath) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const client = createEphemeralSupabaseClient();
  if (!client) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const utcDay = new Date().toISOString().slice(0, 10);
  const visitorHash = createHash("sha256")
    .update(`${ip}|${ua}|${utcDay}|${getVisitorSalt()}`, "utf8")
    .digest("hex")
    .slice(0, 24);

  const referrerHost = extractReferrerHost(
    typeof record.referrer === "string" ? record.referrer : undefined,
    req,
  );
  const utmSource = normalizeUtm(record.utmSource);
  const deviceType = detectDeviceType(ua);
  const country = extractCountry(req);
  const targetLabel =
    typeof record.targetLabel === "string" && record.targetLabel.trim()
      ? record.targetLabel.trim().slice(0, 160)
      : null;

  let targetUrl: string | null = null;
  if (typeof record.targetUrl === "string" && record.targetUrl.trim()) {
    const safe = sanitizeExternalUrl(record.targetUrl.trim(), {
      allowMailto: true,
      allowTel: true,
    });
    targetUrl = safe ? safe.slice(0, 400) : null;
  }

  const projectId =
    typeof record.projectId === "number" &&
    Number.isInteger(record.projectId) &&
    record.projectId > 0
      ? record.projectId
      : null;

  const { error } = await client.from("analytics_events").insert({
    event_type: eventType,
    path: cleanPath,
    visitor_hash: visitorHash,
    referrer_host: referrerHost,
    utm_source: utmSource,
    country,
    device_type: deviceType,
    target_label: targetLabel,
    target_url: targetUrl,
    project_id: projectId,
  });

  if (error) {
    console.error("analytics collect insert failed:", error.message);
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
}
