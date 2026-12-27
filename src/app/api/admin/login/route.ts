import { NextResponse } from "next/server";
import {
  buildSessionCookieHeader,
  checkLoginRateLimit,
  clearLoginFailures,
  createEphemeralSupabaseClient,
  getClientIp,
  isEmailAllowedByServer,
  recordLoginFailure,
  verifySameOrigin,
} from "@/lib/server-security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow",
};

const CONTROL_OR_SPACE_RE = /[\s\u0000-\u001f\u007f]/;

function parseLoginPayload(raw: unknown): { email: string; password: string } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const candidate = raw as { email?: unknown; password?: unknown };

  if (typeof candidate.email !== "string" || typeof candidate.password !== "string") {
    return null;
  }

  const email = candidate.email.trim().toLowerCase();
  const password = candidate.password;

  if (
    email.length < 3 ||
    email.length > 254 ||
    !email.includes("@") ||
    CONTROL_OR_SPACE_RE.test(email)
  ) {
    return null;
  }

  if (password.length < 1 || password.length > 256) {
    return null;
  }

  return { email, password };
}

export async function POST(req: Request): Promise<NextResponse> {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json(
      { error: "Content-Type must be application/json." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const credentials = parseLoginPayload(parsedBody);
  if (!credentials) {
    return NextResponse.json(
      { error: "Invalid email or password format." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { email, password } = credentials;
  const ip = getClientIp(req);

  const limit = checkLoginRateLimit(ip, email);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: "Too many failed attempts.",
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  // Uniform 401 prevents disclosing whether an email is allowlisted.
  if (!isEmailAllowedByServer(email)) {
    recordLoginFailure(ip, email);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const client = createEphemeralSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { error: "Authentication service unavailable." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (
    error ||
    !data?.session?.access_token ||
    !data?.session?.refresh_token ||
    !data?.user
  ) {
    recordLoginFailure(ip, email);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const verified = await client.auth.getUser(data.session.access_token);
  const verifiedUser = verified.data?.user;

  if (
    verified.error ||
    !verifiedUser ||
    ("email_confirmed_at" in verifiedUser && !verifiedUser.email_confirmed_at) ||
    !isEmailAllowedByServer(verifiedUser.email ?? "")
  ) {
    recordLoginFailure(ip, email);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  clearLoginFailures(ip, email);

  const response = NextResponse.json(
    {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: {
        id: verifiedUser.id,
        email: verifiedUser.email ?? "",
        lastSignInAt: verifiedUser.last_sign_in_at ?? null,
      },
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );

  response.headers.append("Set-Cookie", buildSessionCookieHeader(verifiedUser.id, req));
  return response;
}
