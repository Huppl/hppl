"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackAnalyticsEvent } from "@/lib/analytics";

const PROJECT_PATH_RE = /^\/project\/(\d+)(?:\/|$)/;

/**
 * Lightweight route-level pageview & project-view tracker.
 * Skips `/admin` and `/api` routes completely and deduplicates rapid
 * consecutive path renders.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<{ path: string; at: number } | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/api")) {
      return;
    }

    const now = Date.now();
    const prev = lastTrackedRef.current;
    if (prev && prev.path === pathname && now - prev.at < 1500) {
      return;
    }
    lastTrackedRef.current = { path: pathname, at: now };

    trackAnalyticsEvent({
      eventType: "pageview",
      path: pathname,
    });

    const projectMatch = pathname.match(PROJECT_PATH_RE);
    if (projectMatch) {
      const projectId = Number(projectMatch[1]);
      if (Number.isInteger(projectId) && projectId > 0) {
        trackAnalyticsEvent({
          eventType: "project_view",
          path: pathname,
          projectId,
        });
      }
    }
  }, [pathname]);

  return null;
}
