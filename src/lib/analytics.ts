"use client";

import type { AnalyticsEventType } from "@/lib/types";

export interface TrackEventInput {
  eventType: AnalyticsEventType;
  path?: string;
  targetLabel?: string;
  targetUrl?: string;
  projectId?: number;
}

function readUtmSource(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = params.get("utm_source")?.trim();
    return utm ? utm.slice(0, 80) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sends a privacy-first analytics event to `/api/analytics/collect`.
 * Uses `navigator.sendBeacon` when available so outbound link clicks are not
 * lost on navigation, with a `keepalive` fetch fallback. Never throws.
 */
export function trackAnalyticsEvent(input: TrackEventInput): void {
  if (typeof window === "undefined") return;

  const rawPath = (input.path ?? window.location.pathname ?? "/").trim() || "/";
  if (rawPath.startsWith("/admin") || rawPath.startsWith("/api")) return;

  const payload = JSON.stringify({
    eventType: input.eventType,
    path: rawPath.slice(0, 255),
    referrer:
      typeof document !== "undefined" ? (document.referrer || "").slice(0, 500) : "",
    utmSource: readUtmSource(),
    targetLabel: input.targetLabel?.trim().slice(0, 160),
    targetUrl: input.targetUrl?.trim().slice(0, 400),
    projectId:
      typeof input.projectId === "number" &&
      Number.isInteger(input.projectId) &&
      input.projectId > 0
        ? input.projectId
        : undefined,
  });

  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics/collect", blob)) {
        return;
      }
    }
  } catch {
    // Fall through to keepalive fetch.
  }

  try {
    void fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
      credentials: "same-origin",
    });
  } catch {
    // Analytics must never interrupt UX.
  }
}
