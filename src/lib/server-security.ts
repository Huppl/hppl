import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AdminUserInfo } from "@/lib/types";

export const SESSION_COOKIE_NAME = "hpl_admin_session";
export const MAX_FAILED_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const MAX_MAP_SIZE = 5000;
const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 8;
const MAX_HEADER_TOKEN_LENGTH = 8192;
const FALLBACK_COOKIE_SECRET = randomBytes(32).toString("hex");
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

const loginAttempts = new Map<string, number[]>();

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function sha256Hex(value: string): string {
  return sha256Buffer(value).toString("hex");
}

function getCookieSecret(): string {
  const configured = process.env.ADMIN_COOKIE_SECRET?.trim();
  return configured && configured.length > 0 ? configured : FALLBACK_COOKIE_SECRET;
}

function getIpBucketKey(ip: string): string {
  const normalized = ip.trim().toLowerCase() || "unknown";
  return `ip:${sha256Hex(normalized)}`;
}

function getEmailBucketKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  return `email:${sha256Hex(normalized)}`;
}

function getPrunedTimestamps(key: string, now: number): number[] {
  const existing = loginAttempts.get(key);
  if (!existing) return [];
  const active = existing.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (active.length === 0) {
    loginAttempts.delete(key);
    return [];
  }
  if (active.length !== existing.length) {
    loginAttempts.set(key, active);
  }
  return active;
}

function evictStaleEntries(now: number): void {
  for (const [key, timestamps] of loginAttempts.entries()) {
    const active = timestamps.filter((ts) => now - ts < LOGIN_WINDOW_MS);
    if (active.length === 0) {
      loginAttempts.delete(key);
    } else if (active.length !== timestamps.length) {
      loginAttempts.set(key, active);
    }
  }

  while (loginAttempts.size >= MAX_MAP_SIZE) {
    const oldestKey = loginAttempts.keys().next().value;
    if (oldestKey === undefined) break;
    loginAttempts.delete(oldestKey);
  }
}

function recordBucketFailure(key: string, now: number): void {
  const active = getPrunedTimestamps(key, now);
  if (active.length === 0 && loginAttempts.size >= MAX_MAP_SIZE) {
    evictStaleEntries(now);
  }
  active.push(now);
  loginAttempts.set(key, active);
}

/**
 * Extracts the client IP address from proxy headers (`x-forwarded-for`, `x-real-ip`).
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

function getExpectedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const first = forwardedHost.split(",")[0]?.trim().toLowerCase();
    if (first) hosts.add(first);
  }
  const host = req.headers.get("host")?.trim().toLowerCase();
  if (host) hosts.add(host);
  return hosts;
}

function isEquivalentDevLoopbackHost(parsed: URL, expectedHosts: Set<string>): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!LOOPBACK_HOSTNAMES.has(parsed.hostname.toLowerCase())) return false;

  for (const expected of expectedHosts) {
    try {
      const expectedUrl = new URL(`http://${expected}`);
      if (
        LOOPBACK_HOSTNAMES.has(expectedUrl.hostname.toLowerCase()) &&
        expectedUrl.port === parsed.port
      ) {
        return true;
      }
    } catch {
      // Ignore malformed host header entries.
    }
  }
  return false;
}

/**
 * Verifies that a request originates from the same host to mitigate CSRF.
 * Rejects `sec-fetch-site: cross-site`, mismatched `Origin`/`Referer` hosts,
 * and state-changing requests lacking both `Origin`/`Referer` and `same-origin`.
 */
export function verifySameOrigin(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const expectedHosts = getExpectedHosts(req);
  if (expectedHosts.size === 0) {
    return false;
  }

  const originHeader = req.headers.get("origin")?.trim();
  const refererHeader = req.headers.get("referer")?.trim();
  const candidate = originHeader || refererHeader;

  if (candidate) {
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      return false;
    }

    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") {
      return false;
    }

    const candidateHost = parsed.host.toLowerCase();
    if (expectedHosts.has(candidateHost)) {
      return true;
    }

    return isEquivalentDevLoopbackHost(parsed, expectedHosts);
  }

  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  return secFetchSite === "same-origin";
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Evaluates the sliding-window brute-force limiter for the hashed IP and email pair.
 */
export function checkLoginRateLimit(ip: string, email: string): RateLimitResult {
  const now = Date.now();
  const ipHits = getPrunedTimestamps(getIpBucketKey(ip), now);
  const emailHits = getPrunedTimestamps(getEmailBucketKey(email), now);

  const highestCount = Math.max(ipHits.length, emailHits.length);
  if (highestCount >= MAX_FAILED_ATTEMPTS) {
    const blockingOldest: number[] = [];
    if (ipHits.length >= MAX_FAILED_ATTEMPTS) blockingOldest.push(ipHits[0]);
    if (emailHits.length >= MAX_FAILED_ATTEMPTS) blockingOldest.push(emailHits[0]);
    const oldestRelevant = Math.min(...blockingOldest);
    const retryAfterMs = Math.max(1000, oldestRelevant + LOGIN_WINDOW_MS - now);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      remaining: 0,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, MAX_FAILED_ATTEMPTS - highestCount),
  };
}

/**
 * Records a failed login attempt for both the hashed IP and hashed email keys.
 */
export function recordLoginFailure(ip: string, email: string): void {
  const now = Date.now();
  recordBucketFailure(getIpBucketKey(ip), now);
  recordBucketFailure(getEmailBucketKey(email), now);
}

/**
 * Clears failed login counters after a verified authentication.
 */
export function clearLoginFailures(ip: string, email: string): void {
  loginAttempts.delete(getIpBucketKey(ip));
  loginAttempts.delete(getEmailBucketKey(email));
}

function getAllowedEmailList(): string[] {
  const raw = process.env.ADMIN_ALLOWED_EMAIL;
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

export function isAdminEmailAllowlistConfigured(): boolean {
  return getAllowedEmailList().length > 0;
}

/**
 * Checks whether an email matches the optional server-only `ADMIN_ALLOWED_EMAIL`
 * allowlist using constant-time comparison over SHA-256 digests.
 * Returns `true` when `ADMIN_ALLOWED_EMAIL` is unset or empty.
 */
export function isEmailAllowedByServer(email: string): boolean {
  const allowlist = getAllowedEmailList();
  if (allowlist.length === 0) return true;

  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  const candidateDigest = sha256Buffer(normalized);
  let matched = false;

  for (const allowed of allowlist) {
    const allowedDigest = sha256Buffer(allowed);
    if (timingSafeEqual(candidateDigest, allowedDigest)) {
      matched = true;
    }
  }

  return matched;
}

/**
 * Creates a stateless Supabase client suitable for server-side request handlers.
 */
export function createEphemeralSupabaseClient(accessToken?: string): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    ...(accessToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        }
      : {}),
  });
}

export type VerifyBearerResult =
  | { ok: true; user: AdminUserInfo; accessToken: string }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Validates a Supabase Bearer JWT directly via `auth.getUser(token)`, checks
 * email confirmation (when present on the user schema), and enforces the
 * optional server-side `ADMIN_ALLOWED_EMAIL` allowlist.
 */
export async function verifySupabaseBearerToken(
  authHeader: string | null,
): Promise<VerifyBearerResult> {
  if (!authHeader) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim() ?? "";
  if (
    !token ||
    token.length > MAX_HEADER_TOKEN_LENGTH ||
    /[\s\u0000-\u001f\u007f]/.test(token)
  ) {
    return { ok: false, status: 401, error: "Invalid authorization header." };
  }

  const client = createEphemeralSupabaseClient();
  if (!client) {
    return { ok: false, status: 401, error: "Authentication service unavailable." };
  }

  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) {
      return { ok: false, status: 401, error: "Invalid or expired session token." };
    }

    if ("email_confirmed_at" in data.user && !data.user.email_confirmed_at) {
      return { ok: false, status: 403, error: "Email address is not confirmed." };
    }

    const email = data.user.email ?? "";
    if (!isEmailAllowedByServer(email)) {
      return { ok: false, status: 403, error: "Access denied." };
    }

    return {
      ok: true,
      user: {
        id: data.user.id,
        email,
        lastSignInAt: data.user.last_sign_in_at ?? null,
      },
      accessToken: token,
    };
  } catch {
    return { ok: false, status: 401, error: "Token verification failed." };
  }
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    const first = forwardedProto.split(",")[0]?.trim().toLowerCase();
    if (first === "https") return true;
    if (first === "http") return false;
  }
  return req.url.toLowerCase().startsWith("https://");
}

function shouldSetSecureCookie(req: Request): boolean {
  return process.env.NODE_ENV === "production" && isHttpsRequest(req);
}

/**
 * Signs a minimal `{ uid, exp }` session cookie payload using HMAC-SHA256.
 */
export function signSessionCookieValue(
  userId: string,
  ttlSeconds = SESSION_COOKIE_MAX_AGE_SECONDS,
): string {
  const payload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", getCookieSecret())
    .update(encodedPayload, "utf8")
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 signed session cookie value in constant time.
 */
export function verifySessionCookieValue(
  cookieValue: string | null | undefined,
): { uid: string; exp: number } | null {
  if (!cookieValue || typeof cookieValue !== "string") return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = createHmac("sha256", getCookieSecret())
    .update(encodedPayload, "utf8")
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as { uid?: unknown }).uid !== "string" ||
      typeof (parsed as { exp?: unknown }).exp !== "number"
    ) {
      return null;
    }
    const { uid, exp } = parsed as { uid: string; exp: number };
    if (!uid || !Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { uid, exp };
  } catch {
    return null;
  }
}

export function buildSessionCookieHeader(
  userId: string,
  req: Request,
  maxAgeSeconds = SESSION_COOKIE_MAX_AGE_SECONDS,
): string {
  const signed = signSessionCookieValue(userId, maxAgeSeconds);
  const parts = [
    `${SESSION_COOKIE_NAME}=${signed}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (shouldSetSecureCookie(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(req: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    "Max-Age=0",
  ];
  if (shouldSetSecureCookie(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
