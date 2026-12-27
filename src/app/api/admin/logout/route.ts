import { NextResponse } from "next/server";
import {
  buildClearSessionCookieHeader,
  createEphemeralSupabaseClient,
  verifySameOrigin,
  verifySupabaseBearerToken,
} from "@/lib/server-security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function POST(req: Request): Promise<NextResponse> {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const authHeader = req.headers.get("authorization");
  if (authHeader) {
    try {
      const verified = await verifySupabaseBearerToken(authHeader);
      if (verified.ok) {
        const scopedClient = createEphemeralSupabaseClient(verified.accessToken);
        if (scopedClient) {
          await scopedClient.auth.signOut();
        }
      }
    } catch {
      // Best-effort revocation; cookie clearing must still succeed.
    }
  }

  const response = NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
  response.headers.append("Set-Cookie", buildClearSessionCookieHeader(req));
  return response;
}
