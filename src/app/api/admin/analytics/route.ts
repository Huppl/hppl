import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifySameOrigin, verifySupabaseBearerToken } from "@/lib/server-security";
import type {
  AnalyticsClickStat,
  AnalyticsDailyPoint,
  AnalyticsDeviceType,
  AnalyticsEventType,
  AnalyticsPageStat,
  AnalyticsProjectStat,
  AnalyticsRange,
  AnalyticsRecentEvent,
  AnalyticsReport,
  AnalyticsSourceStat,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow",
};

interface RawAnalyticsRow {
  id: number;
  created_at: string;
  event_type: AnalyticsEventType;
  path: string;
  visitor_hash: string;
  referrer_host: string;
  utm_source: string | null;
  country: string | null;
  device_type: AnalyticsDeviceType;
  target_label: string | null;
  target_url: string | null;
  project_id: number | null;
}

const RANGE_DAYS: Record<Exclude<AnalyticsRange, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

function parseRange(raw: string | null): AnalyticsRange {
  if (raw === "7d" || raw === "30d" || raw === "90d" || raw === "all") return raw;
  return "30d";
}

function createAuthedSupabaseClient(accessToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildDailySkeleton(range: AnalyticsRange, rows: RawAnalyticsRow[]): string[] {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  let daysCount = range === "all" ? 30 : RANGE_DAYS[range];
  if (range === "all" && rows.length > 0) {
    const oldest = new Date(rows[rows.length - 1].created_at);
    oldest.setUTCHours(0, 0, 0, 0);
    const diffDays = Math.ceil((today.getTime() - oldest.getTime()) / 86_400_000) + 1;
    daysCount = Math.min(Math.max(diffDays, 7), 180);
  }

  const dates: string[] = [];
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86_400_000);
    dates.push(utcDateKey(d));
  }
  return dates;
}

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await verifySupabaseBearerToken(req.headers.get("authorization"));
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const client = createAuthedSupabaseClient(auth.accessToken);
  if (!client) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const url = new URL(req.url);
  const range = parseRange(url.searchParams.get("range"));

  let query = client
    .from("analytics_events")
    .select(
      "id, created_at, event_type, path, visitor_hash, referrer_host, utm_source, country, device_type, target_label, target_url, project_id",
    )
    .order("created_at", { ascending: false })
    .limit(10000);

  if (range !== "all") {
    const since = new Date(Date.now() - RANGE_DAYS[range] * 86_400_000).toISOString();
    query = query.gte("created_at", since);
  }

  const { data, error } = await query;
  if (error) {
    console.error("admin analytics query failed:", error.message);
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const rows = (data as RawAnalyticsRow[] | null) ?? [];

  const uniqueVisitorSet = new Set<string>();
  let pageviews = 0;
  let projectViews = 0;
  let linkClicks = 0;
  let emailCopies = 0;

  const dailyBuckets = new Map<
    string,
    { pageviews: number; visitors: Set<string>; clicks: number }
  >();
  for (const dayKey of buildDailySkeleton(range, rows)) {
    dailyBuckets.set(dayKey, { pageviews: 0, visitors: new Set<string>(), clicks: 0 });
  }

  const sourceMap = new Map<string, number>();
  const pageMap = new Map<string, { views: number; visitors: Set<string> }>();
  const projectMap = new Map<number, { views: number; externalClicks: number }>();
  const clickMap = new Map<string, AnalyticsClickStat>();
  const deviceVisitorSets: Record<AnalyticsDeviceType, Set<string>> = {
    desktop: new Set<string>(),
    mobile: new Set<string>(),
    tablet: new Set<string>(),
  };

  for (const row of rows) {
    const dayKey = (row.created_at || "").slice(0, 10);
    const dayBucket = dailyBuckets.get(dayKey);

    if (row.event_type === "pageview") {
      pageviews += 1;
      uniqueVisitorSet.add(row.visitor_hash);
      if (dayBucket) {
        dayBucket.pageviews += 1;
        dayBucket.visitors.add(row.visitor_hash);
      }

      const sourceKey = row.utm_source
        ? `utm:${row.utm_source}`
        : row.referrer_host || "direct";
      sourceMap.set(sourceKey, (sourceMap.get(sourceKey) ?? 0) + 1);

      const pageEntry = pageMap.get(row.path) ?? { views: 0, visitors: new Set<string>() };
      pageEntry.views += 1;
      pageEntry.visitors.add(row.visitor_hash);
      pageMap.set(row.path, pageEntry);

      const dev: AnalyticsDeviceType =
        row.device_type === "mobile" || row.device_type === "tablet"
          ? row.device_type
          : "desktop";
      deviceVisitorSets[dev].add(row.visitor_hash);
    } else if (row.event_type === "project_view") {
      projectViews += 1;
      if (typeof row.project_id === "number" && row.project_id > 0) {
        const entry = projectMap.get(row.project_id) ?? { views: 0, externalClicks: 0 };
        entry.views += 1;
        projectMap.set(row.project_id, entry);
      }
    } else if (
      row.event_type === "contact_click" ||
      row.event_type === "project_external_click" ||
      row.event_type === "email_copy"
    ) {
      linkClicks += 1;
      if (row.event_type === "email_copy") emailCopies += 1;
      if (dayBucket) dayBucket.clicks += 1;

      if (
        row.event_type === "project_external_click" &&
        typeof row.project_id === "number" &&
        row.project_id > 0
      ) {
        const entry = projectMap.get(row.project_id) ?? { views: 0, externalClicks: 0 };
        entry.externalClicks += 1;
        projectMap.set(row.project_id, entry);
      }

      const label = row.target_label || row.target_url || row.path;
      const targetUrl = row.target_url || "";
      const clickKey = `${row.event_type}|${label}|${targetUrl}`;
      const existing = clickMap.get(clickKey);
      if (existing) {
        existing.clicks += 1;
      } else {
        clickMap.set(clickKey, {
          eventType: row.event_type,
          label,
          url: targetUrl,
          clicks: 1,
        });
      }
    }
  }

  const dailySeries: AnalyticsDailyPoint[] = Array.from(dailyBuckets.entries()).map(
    ([date, bucket]) => ({
      date,
      pageviews: bucket.pageviews,
      uniqueVisitors: bucket.visitors.size,
      clicks: bucket.clicks,
    }),
  );

  const totalSourceVisits = Array.from(sourceMap.values()).reduce((sum, n) => sum + n, 0);
  const sources: AnalyticsSourceStat[] = Array.from(sourceMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([source, visits]) => ({
      source,
      visits,
      share: totalSourceVisits > 0 ? Math.round((visits / totalSourceVisits) * 1000) / 10 : 0,
    }));

  const topPages: AnalyticsPageStat[] = Array.from(pageMap.entries())
    .sort((a, b) => b[1].views - a[1].views)
    .slice(0, 12)
    .map(([path, stat]) => ({
      path,
      views: stat.views,
      uniqueVisitors: stat.visitors.size,
    }));

  const topProjects: AnalyticsProjectStat[] = Array.from(projectMap.entries())
    .sort((a, b) => b[1].views - a[1].views || b[1].externalClicks - a[1].externalClicks)
    .slice(0, 12)
    .map(([projectId, stat]) => ({
      projectId,
      views: stat.views,
      externalClicks: stat.externalClicks,
    }));

  const linkClicksList: AnalyticsClickStat[] = Array.from(clickMap.values())
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 16);

  const recentEvents: AnalyticsRecentEvent[] = rows.slice(0, 25).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    eventType: r.event_type,
    path: r.path,
    referrerHost: r.referrer_host,
    utmSource: r.utm_source,
    deviceType: r.device_type,
    targetLabel: r.target_label,
    projectId: r.project_id,
  }));

  const uniqueVisitors = uniqueVisitorSet.size;
  const clickThroughRate =
    uniqueVisitors > 0 ? Math.round((linkClicks / uniqueVisitors) * 1000) / 10 : 0;

  const report: AnalyticsReport = {
    range,
    generatedAt: new Date().toISOString(),
    summary: {
      pageviews,
      uniqueVisitors,
      projectViews,
      linkClicks,
      emailCopies,
      clickThroughRate,
    },
    dailySeries,
    sources,
    topPages,
    topProjects,
    linkClicks: linkClicksList,
    devices: {
      desktop: deviceVisitorSets.desktop.size,
      mobile: deviceVisitorSets.mobile.size,
      tablet: deviceVisitorSets.tablet.size,
    },
    recentEvents,
  };

  return NextResponse.json(report, { status: 200, headers: NO_STORE_HEADERS });
}

export async function DELETE(req: Request): Promise<NextResponse> {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await verifySupabaseBearerToken(req.headers.get("authorization"));
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  const client = createAuthedSupabaseClient(auth.accessToken);
  if (!client) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const { error } = await client.from("analytics_events").delete().gte("id", 0);
  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
}
