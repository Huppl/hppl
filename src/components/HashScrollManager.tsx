"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useProjects } from "@/lib/projects-store";
import { useSiteContent } from "@/lib/site-store";

export const PENDING_HASH_KEY = "hpl:pending-hash";
export const SCROLL_TO_EVENT = "hpl:scroll-to";

const VALID_SECTION_IDS = new Set(["works", "archive", "about", "contact", "top"]);
const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Space",
  " ",
  "Home",
  "End",
]);

const SETTLE_AFTER_LOAD_MS = 1600;
const MAX_LOCK_MS = 4500;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function normalizeSectionId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^#/, "").trim();
  return VALID_SECTION_IDS.has(cleaned) ? cleaned : null;
}

function consumePendingHash(): string | null {
  try {
    const stored = window.sessionStorage.getItem(PENDING_HASH_KEY);
    if (stored) {
      window.sessionStorage.removeItem(PENDING_HASH_KEY);
      return normalizeSectionId(stored);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
  return null;
}

function scrollToSection(id: string, behavior: ScrollBehavior): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  const marginTop = parseFloat(window.getComputedStyle(el).scrollMarginTop) || 0;
  const rect = el.getBoundingClientRect();
  if (behavior === "instant" && Math.abs(rect.top - marginTop) <= 2) {
    return true;
  }
  const top = Math.max(0, window.scrollY + rect.top - marginTop);
  window.scrollTo({ top, behavior });
  return true;
}

/**
 * Ensures hash navigation to home sections (#works, #archive, #about, #contact)
 * lands accurately on the first click even when arriving from /fresh or /project/[id]
 * while async Supabase data (projects & siteContent) and cover aspect ratios expand
 * the archive above #about and #contact.
 */
export function HashScrollManager() {
  const { loaded: projectsLoaded } = useProjects();
  const { loaded: siteLoaded } = useSiteContent();

  const lockIdRef = useRef<string | null>(null);
  const cleanupLockRef = useRef<(() => void) | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const loadedRef = useRef({ projectsLoaded, siteLoaded });

  const stopLock = useCallback(() => {
    lockIdRef.current = null;
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (cleanupLockRef.current) {
      cleanupLockRef.current();
      cleanupLockRef.current = null;
    }
  }, []);

  const startLock = useCallback(
    (id: string, initialSmooth = false) => {
      stopLock();
      lockIdRef.current = id;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const { projectsLoaded: pLoaded, siteLoaded: sLoaded } = loadedRef.current;

      // If data is already loaded and user clicked on the same page, smooth scroll once.
      if (initialSmooth && pLoaded && sLoaded) {
        scrollToSection(id, reduced ? "instant" : "smooth");
        lockIdRef.current = null;
        return;
      }

      scrollToSection(id, "instant");

      let rafId: number | null = null;
      const align = () => {
        rafId = null;
        if (!lockIdRef.current) return;
        scrollToSection(lockIdRef.current, "instant");
      };
      const scheduleAlign = () => {
        if (!lockIdRef.current || rafId !== null) return;
        rafId = window.requestAnimationFrame(align);
      };

      const onUserIntent = () => stopLock();
      const onKeyDown = (e: KeyboardEvent) => {
        if (SCROLL_KEYS.has(e.key)) stopLock();
      };

      window.addEventListener("wheel", onUserIntent, { passive: true });
      window.addEventListener("touchstart", onUserIntent, { passive: true });
      window.addEventListener("pointerdown", onUserIntent, { passive: true });
      window.addEventListener("keydown", onKeyDown);

      let ro: ResizeObserver | null = null;
      const main = document.getElementById("main-content") ?? document.body;
      if (typeof ResizeObserver !== "undefined" && main) {
        ro = new ResizeObserver(scheduleAlign);
        ro.observe(main);
      }

      cleanupLockRef.current = () => {
        window.removeEventListener("wheel", onUserIntent);
        window.removeEventListener("touchstart", onUserIntent);
        window.removeEventListener("pointerdown", onUserIntent);
        window.removeEventListener("keydown", onKeyDown);
        ro?.disconnect();
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };

      maxTimerRef.current = window.setTimeout(stopLock, MAX_LOCK_MS);
      if (pLoaded && sLoaded) {
        settleTimerRef.current = window.setTimeout(stopLock, SETTLE_AFTER_LOAD_MS);
      }
    },
    [stopLock],
  );

  // Run before first paint on client mount so arriving at /#about or /#contact
  // does not flash at scroll top before snapping to the target section.
  useIsomorphicLayoutEffect(() => {
    const pending = consumePendingHash();
    const fromLocation = normalizeSectionId(window.location.hash);
    const initialId = pending ?? fromLocation;

    if (initialId) {
      if (pending && window.location.hash !== `#${pending}`) {
        window.history.replaceState(null, "", `/#${pending}`);
      }
      startLock(initialId, false);
    }

    const onHashChange = () => {
      const id = normalizeSectionId(window.location.hash);
      if (id) startLock(id, true);
    };

    const onScrollTo = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; smooth?: boolean }>).detail;
      const id = normalizeSectionId(detail?.id);
      if (id) startLock(id, Boolean(detail?.smooth));
    };

    window.addEventListener("hashchange", onHashChange);
    window.addEventListener(SCROLL_TO_EVENT, onScrollTo);

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener(SCROLL_TO_EVENT, onScrollTo);
      stopLock();
    };
  }, [startLock, stopLock]);

  // Re-align immediately when async Supabase datasets finish rendering.
  useEffect(() => {
    loadedRef.current = { projectsLoaded, siteLoaded };

    const activeId = lockIdRef.current;
    if (!activeId) return;

    const rafId = window.requestAnimationFrame(() => {
      if (lockIdRef.current === activeId) {
        scrollToSection(activeId, "instant");
      }
    });

    if (projectsLoaded && siteLoaded && settleTimerRef.current === null) {
      settleTimerRef.current = window.setTimeout(stopLock, SETTLE_AFTER_LOAD_MS);
    }

    return () => window.cancelAnimationFrame(rafId);
  }, [projectsLoaded, siteLoaded, stopLock]);

  return null;
}
