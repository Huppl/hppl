"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { fixWidows } from "@/lib/typograf";
import { useProjects } from "@/lib/projects-store";
import { sanitizeMediaUrl } from "@/lib/security";
import { useSiteContent } from "@/lib/site-store";
import { CATEGORIES } from "@/data/site";
import {
  MediaPreview,
  isVideoUrl,
  type NaturalSize,
} from "@/components/MediaPreview";
import type { CategoryValue, Project } from "@/lib/types";

const AUTOPLAY_MS = 5500;
const HOVER_INTENT_MS = 65;
const VALID_CATEGORIES = new Set<string>(CATEGORIES.map((c) => c.value));
const CATEGORY_I18N = new Map<CategoryValue, string>(
  CATEGORIES.map((c) => [c.value, c.i18nKey]),
);

type Orientation = "wide" | "square" | "portrait";

function getOrientation(
  size: NaturalSize | undefined,
  wideThreshold: number,
): Orientation {
  if (!size || size.width <= 0 || size.height <= 0) return "portrait";
  const ratio = size.width / size.height;
  if (ratio >= wideThreshold) return "wide";
  if (ratio >= 0.85) return "square";
  return "portrait";
}

function getProjectCategories(project: Project): CategoryValue[] {
  const source =
    Array.isArray(project.tags) && project.tags.length > 0
      ? project.tags
      : project.category
        ? [project.category]
        : [];
  const clean: CategoryValue[] = [];
  for (const raw of source) {
    if (VALID_CATEGORIES.has(raw) && !clean.includes(raw)) {
      clean.push(raw);
    }
  }
  return clean;
}

function cleanMetaParts(meta: string | null | undefined): string[] {
  if (!meta) return [];
  return meta
    .split(/\/{1,2}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function extractYear(meta: string | null | undefined): string {
  if (!meta) return "";
  const match = meta.match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : "";
}

function cleanExcerpt(
  description: string | null | undefined,
  meta: string | null | undefined,
): string {
  const normalized = (description ?? "").replace(/\s+/g, " ").trim();
  if (normalized) return normalized;
  return cleanMetaParts(meta).join(" / ");
}

function getInitials(title: string | null | undefined): string {
  const clean = (title ?? "").trim();
  if (!clean) return "HPL";
  const words = clean.split(/\s+/).slice(0, 2);
  return words.map((w) => w.charAt(0)).join("").toUpperCase();
}

export function Works() {
  const { lang, t } = useLang();
  const { projects, loaded } = useProjects();
  const { siteContent, loaded: siteLoaded } = useSiteContent();

  const [activeIdx, setActiveIdx] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [tabHidden, setTabHidden] = useState(false);
  const [stageHover, setStageHover] = useState(false);
  const [stageFocused, setStageFocused] = useState(false);

  const [cardSizes, setCardSizes] = useState<Record<number, NaturalSize>>({});

  const [filter, setFilter] = useState<"all" | CategoryValue>("all");
  const [viewMode, setViewMode] = useState<"visual" | "index">("visual");
  const [hoveredLedger, setHoveredLedger] = useState<Project | null>(null);

  const stageRef = useRef<HTMLElement>(null);
  const ambientStackRef = useRef<HTMLDivElement>(null);
  const ledgerProofRef = useRef<HTMLDivElement>(null);
  const ledgerRafRef = useRef<number | null>(null);
  const ledgerTargetYRef = useRef<number>(0);
  const manualViewOverrideRef = useRef(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!siteLoaded || manualViewOverrideRef.current) return;
    setViewMode(siteContent.display.defaultArchiveView);
  }, [siteLoaded, siteContent.display.defaultArchiveView]);

  const featured = useMemo(() => {
    const pinned = projects.filter((p) => p.is_pinned);
    return pinned.length > 0 ? pinned : projects.slice(0, 6);
  }, [projects]);

  const safeIdx =
    featured.length > 0
      ? Math.min(Math.max(activeIdx, 0), featured.length - 1)
      : 0;
  const active = featured[safeIdx] ?? null;

  const autoplayRunning =
    siteContent.display.stageAutoplay &&
    featured.length > 1 &&
    !reducedMotion &&
    !stageHover &&
    !stageFocused &&
    inViewport &&
    !tabHidden;

  const recordCardSize = useCallback((id: number, size: NaturalSize) => {
    if (size.width <= 0 || size.height <= 0) return;
    setCardSizes((prev) =>
      prev[id]?.width === size.width && prev[id]?.height === size.height
        ? prev
        : { ...prev, [id]: size },
    );
  }, []);

  // Listen for discipline filter jumps from Laboratory.tsx.
  useEffect(() => {
    const onExternalFilter = (e: Event) => {
      const detail = (e as CustomEvent<"all" | CategoryValue>).detail;
      if (detail === "all" || (detail && VALID_CATEGORIES.has(detail))) {
        setFilter(detail);
      }
    };
    window.addEventListener("hpl:filter", onExternalFilter);
    return () => window.removeEventListener("hpl:filter", onExternalFilter);
  }, []);

  // Track reduced motion preference and tab visibility for smart autoplay pausing.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener("change", syncMotion);

    const syncVis = () => setTabHidden(document.hidden);
    syncVis();
    document.addEventListener("visibilitychange", syncVis);

    return () => {
      mq.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncVis);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (ledgerRafRef.current !== null) {
        window.cancelAnimationFrame(ledgerRafRef.current);
        ledgerRafRef.current = null;
      }
    };
  }, []);

  // Pause autoplay whenever the stage scrolls mostly out of view.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => setInViewport(entry.isIntersecting),
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [loaded, active?.id]);

  // Automatic calm rotation while running.
  useEffect(() => {
    if (!autoplayRunning) return;
    const timer = window.setTimeout(() => {
      setActiveIdx((prev) => (prev + 1) % featured.length);
      setCycleKey((k) => k + 1);
    }, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoplayRunning, safeIdx, cycleKey, featured.length]);

  const selectIndex = useCallback(
    (next: number) => {
      if (featured.length === 0) return;
      const wrapped = ((next % featured.length) + featured.length) % featured.length;
      setActiveIdx(wrapped);
      setCycleKey((k) => k + 1);
    },
    [featured.length],
  );

  const handleThumbHover = useCallback(
    (idx: number) => {
      if (
        typeof window === "undefined" ||
        !window.matchMedia("(hover: hover) and (pointer: fine)").matches
      ) {
        return;
      }
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = setTimeout(() => {
        setActiveIdx((prev) => {
          if (prev === idx) return prev;
          setCycleKey((k) => k + 1);
          return idx;
        });
      }, HOVER_INTENT_MS);
    },
    [],
  );

  const clearHoverIntent = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (reducedMotion || e.pointerType !== "mouse") return;
      const stack = ambientStackRef.current;
      if (!stack) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      stack.style.setProperty("--amb-x", `${(-nx * 24).toFixed(1)}px`);
      stack.style.setProperty("--amb-y", `${(-ny * 16).toFixed(1)}px`);
    },
    [reducedMotion],
  );

  const handleStagePointerLeave = useCallback(() => {
    setStageHover(false);
    ambientStackRef.current?.style.setProperty("--amb-x", "0px");
    ambientStackRef.current?.style.setProperty("--amb-y", "0px");
  }, []);

  const handleStageKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        selectIndex(safeIdx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        selectIndex(safeIdx - 1);
      }
    },
    [safeIdx, selectIndex],
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const delta = endX - startX;
    if (Math.abs(delta) >= 44) {
      selectIndex(delta < 0 ? safeIdx + 1 : safeIdx - 1);
    }
  };

  // Archive category counts + filtered list.
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set("all", projects.length);
    for (const c of CATEGORIES) counts.set(c.value, 0);
    for (const p of projects) {
      for (const cat of getProjectCategories(p)) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
    }
    return counts;
  }, [projects]);

  const filtered = useMemo(() => {
    if (filter === "all") return projects;
    return projects.filter((p) => getProjectCategories(p).includes(filter));
  }, [projects, filter]);

  const filterOptions: { value: "all" | CategoryValue; labelKey: string }[] = [
    { value: "all", labelKey: "works_all_short" },
    ...CATEGORIES.map((c) => ({ value: c.value, labelKey: c.i18nKey })),
  ];

  const activeMetaParts = useMemo(() => {
    if (!active) return [];
    const metaParts = cleanMetaParts(active.meta);
    if (metaParts.length > 0) return metaParts;
    return getProjectCategories(active).map((cat) =>
      t(CATEGORY_I18N.get(cat) ?? cat),
    );
  }, [active, t]);

  const scheduleProofY = useCallback(
    (clientY: number) => {
      if (reducedMotion || typeof window === "undefined") return;
      ledgerTargetYRef.current = clientY;
      if (ledgerRafRef.current !== null) return;
      ledgerRafRef.current = window.requestAnimationFrame(() => {
        ledgerRafRef.current = null;
        const el = ledgerProofRef.current;
        if (!el) return;
        const plateH =
          el.firstElementChild instanceof HTMLElement
            ? el.firstElementChild.offsetHeight || 280
            : 280;
        const minY = 76;
        const maxY = Math.max(minY, window.innerHeight - plateH - 24);
        const clamped = Math.min(
          maxY,
          Math.max(minY, ledgerTargetYRef.current - plateH / 2),
        );
        el.style.setProperty("--proof-y", `${clamped.toFixed(1)}px`);
      });
    },
    [reducedMotion],
  );

  const handleLedgerMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (
        reducedMotion ||
        window.innerWidth < 1024 ||
        !window.matchMedia("(hover: hover) and (pointer: fine)").matches
      ) {
        return;
      }
      scheduleProofY(e.clientY);
    },
    [reducedMotion, scheduleProofY],
  );

  const density = siteContent.display.archiveGridDensity;
  const archiveGridClass =
    density === "compact"
      ? "archive-grid archive-grid--compact"
      : density === "wide"
        ? "archive-grid archive-grid--wide"
        : "archive-grid";

  const renderDisciplines = (p: Project): string => {
    const cats = getProjectCategories(p);
    if (cats.length > 0) {
      return cats.map((cat) => t(CATEGORY_I18N.get(cat) ?? cat)).join(" / ");
    }
    return cleanMetaParts(p.meta).join(" / ");
  };

  return (
    <>
      <hr className="rail-seam" />

      {/* ── PART A: Calm Automatic Interactive Stage ────────────────────── */}
      <section
        ref={stageRef}
        id="works"
        className="stage-section"
        aria-label={t("stage_label")}
        onKeyDown={handleStageKeyDown}
        onFocus={() => setStageFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setStageFocused(false);
          }
        }}
      >
        {!loaded ? (
          <div className="stage-viewport">
            <div className="stage-skeleton" aria-busy="true">
              <div className="stage-skel-copy">
                <div className="skeleton-block stage-skel-title" />
                <div className="skeleton-block stage-skel-line" />
                <div className="skeleton-block stage-skel-cta" />
              </div>
              <div className="skeleton-block stage-skel-poster" />
            </div>
            <div className="stage-skel-dock" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="stage-skel-thumb skeleton-block" />
              ))}
            </div>
          </div>
        ) : active ? (
          <>
            <div
              className="stage-viewport"
              data-ambient-active={stageHover ? "true" : undefined}
              onPointerEnter={() => setStageHover(true)}
              onPointerMove={handleStagePointerMove}
              onPointerLeave={handleStagePointerLeave}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              <div
                ref={ambientStackRef}
                className="stage-ambient-stack"
                aria-hidden="true"
              >
                {featured.map((item, idx) => {
                  const safeAmbient = sanitizeMediaUrl(item.image);
                  return safeAmbient && !isVideoUrl(safeAmbient) ? (
                    <img
                      key={item.id}
                      src={safeAmbient}
                      alt=""
                      loading={idx === 0 ? "eager" : "lazy"}
                      className={`stage-ambient-img${idx === safeIdx ? " is-active" : ""}`}
                    />
                  ) : null;
                })}
              </div>
              <div className="stage-ambient-scrim" aria-hidden="true" />

              <span className="stage-vf-tick stage-vf-tick--tl" aria-hidden="true" />
              <span className="stage-vf-tick stage-vf-tick--tr" aria-hidden="true" />
              <span className="stage-vf-tick stage-vf-tick--bl" aria-hidden="true" />
              <span className="stage-vf-tick stage-vf-tick--br" aria-hidden="true" />

              <div className="stage-inner">
                <div className="stage-copy">
                  <div className="stage-topbar">
                    <div className="stage-topbar-left">
                      <span className="stage-counter tabular-nums">
                        <span className="stage-counter-aperture">
                          <span key={safeIdx} className="stage-counter-roll">
                            {String(safeIdx + 1).padStart(2, "0")}
                          </span>
                        </span>
                        <span className="stage-counter-total">
                          {" "}
                          / {String(featured.length).padStart(2, "0")}
                        </span>
                      </span>

                      {activeMetaParts.length > 0 ? (
                        <span className="stage-meta-line">
                          {activeMetaParts.map((part, i) => (
                            <span key={`${part}-${i}`}>
                              {i > 0 ? (
                                <span className="stage-meta-sep" aria-hidden="true">
                                  {" / "}
                                </span>
                              ) : null}
                              {fixWidows(part)}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div key={active.id} className="stage-main-block">
                    <h2 className="stage-title">
                      {fixWidows(active.title || "Untitled")}
                    </h2>

                    <div className="stage-desc-row">
                      <span className="stage-accent-rule" aria-hidden="true" />
                      <p className="stage-desc">
                        {fixWidows(cleanExcerpt(active.description, active.meta))}
                      </p>
                    </div>

                    <div className="stage-actions">
                      <Link
                        href={`/project/${active.id}`}
                        className="btn-primary ui-press ui-magnetic ui-focus"
                        data-magnetic="5"
                      >
                        <span>{t("stage_open_case")}</span>
                        <svg
                          className="icon-svg ui-icon-nudge"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M3 8H13M9 4L13 8L9 12"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="square"
                          />
                        </svg>
                      </Link>

                      <a
                        href="#archive"
                        className="btn-ghost ui-press ui-press--on-dark ui-focus"
                      >
                        <span>{t("stage_all_works")}</span>
                        <span className="btn-ghost-count tabular-nums">
                          {projects.length}
                        </span>
                      </a>

                      <div className="stage-stepper">
                        <button
                          type="button"
                          className="stage-nav-btn ui-press ui-press--on-dark ui-focus"
                          aria-label={t("stage_prev")}
                          onClick={() => selectIndex(safeIdx - 1)}
                        >
                          <svg
                            className="icon-svg"
                            viewBox="0 0 16 16"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M10 3.5L5.5 8L10 12.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="square"
                            />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className="stage-nav-btn ui-press ui-press--on-dark ui-focus"
                          aria-label={t("stage_next")}
                          onClick={() => selectIndex(safeIdx + 1)}
                        >
                          <svg
                            className="icon-svg"
                            viewBox="0 0 16 16"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M6 3.5L10.5 8L6 12.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="square"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="stage-poster-col">
                  <div className="stage-poster-tilt ui-tilt" data-tilt="5">
                    <Link
                      href={`/project/${active.id}`}
                      className="stage-poster-frame ui-press ui-press--on-dark ui-press--surface ui-focus"
                      aria-label={active.title || "Project"}
                    >
                      <div key={active.id} className="stage-poster-media-wrap">
                        {active.image ? (
                          <MediaPreview
                            src={active.image}
                            alt={active.title || "Project preview"}
                            className="stage-poster-media"
                            loading="eager"
                          />
                        ) : (
                          <div className="plate-fallback">
                            {getInitials(active.title)}
                          </div>
                        )}
                        <span className="stage-shutter-line" aria-hidden="true" />
                      </div>
                      <span className="ui-tilt-sheen" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Calm Zero-Scroll 6-Card Dock with Integrated Top Progress Line */}
            <div
              className="stage-dock"
              onPointerEnter={() => setStageHover(true)}
              onPointerLeave={() => {
                clearHoverIntent();
                setStageHover(false);
              }}
            >
              <div className="stage-dock-strip">
                {featured.map((item, idx) => {
                  const isActive = idx === safeIdx;
                  return (
                    <Link
                      key={item.id}
                      href={`/project/${item.id}`}
                      className={`stage-thumb ui-press ui-press--on-dark ui-press--surface ui-focus${
                        isActive ? " is-active" : ""
                      }`}
                      aria-current={isActive ? "true" : undefined}
                      onPointerEnter={() => handleThumbHover(idx)}
                      onPointerLeave={clearHoverIntent}
                      onFocus={() => {
                        setActiveIdx(idx);
                        setCycleKey((k) => k + 1);
                      }}
                    >
                      <span className="stage-thumb-track" aria-hidden="true">
                        {isActive ? (
                          <span
                            key={`${item.id}-${cycleKey}`}
                            className="stage-thumb-progress"
                            data-running={autoplayRunning ? "true" : "false"}
                            data-static={reducedMotion ? "true" : "false"}
                          />
                        ) : null}
                      </span>

                      <div className="stage-thumb-frame ui-tilt" data-tilt="6">
                        {item.image ? (
                          <MediaPreview
                            src={item.image}
                            alt={item.title || "Project thumbnail"}
                            className="stage-thumb-media"
                            autoPlay={false}
                            preload="metadata"
                          />
                        ) : (
                          <div className="plate-fallback">
                            {getInitials(item.title)}
                          </div>
                        )}
                        <span className="ui-tilt-sheen" aria-hidden="true" />
                      </div>
                      <div className="stage-thumb-meta">
                        <span className="stage-thumb-title">
                          {fixWidows(item.title || "Untitled")}
                        </span>
                        <span className="stage-thumb-idx tabular-nums">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </>
        ) : null}
      </section>

      <hr className="rail-seam" />

      {/* ── PART B: Complete Archive Catalogue ──────────────────────────── */}
      <section id="archive" className="archive-section">
        <div className="archive-toolbar">
          <div className="container">
            <div className="archive-toolbar-inner">
              <div
                className="filter-strip fx-scroll-fade"
                role="group"
                aria-label={lang === "ru" ? "Фильтр по категориям" : "Filter projects"}
              >
                {filterOptions.map((opt) => {
                  const count = categoryCounts.get(opt.value) ?? 0;
                  const pressed = filter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="filter-chip ui-press ui-press--on-dark ui-focus"
                      aria-pressed={pressed}
                      onClick={() => setFilter(opt.value)}
                    >
                      <span>{t(opt.labelKey)}</span>
                      <span className="filter-chip-count tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                className="view-switch"
                role="group"
                aria-label={lang === "ru" ? "Вид каталога" : "Archive view"}
              >
                <button
                  type="button"
                  className="view-switch-btn ui-press ui-press--on-dark ui-focus"
                  aria-pressed={viewMode === "visual"}
                  onClick={() => {
                    manualViewOverrideRef.current = true;
                    setViewMode("visual");
                    setHoveredLedger(null);
                  }}
                >
                  {t("works_view_visual")}
                </button>
                <button
                  type="button"
                  className="view-switch-btn ui-press ui-press--on-dark ui-focus"
                  aria-pressed={viewMode === "index"}
                  onClick={() => {
                    manualViewOverrideRef.current = true;
                    setViewMode("index");
                  }}
                >
                  {t("works_view_index")}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="container">
          <div className="archive-body">
            <div className="archive-header-row" data-reveal="fade-up">
              <h2 className="archive-heading">{t("works_archive")}</h2>
              {loaded ? (
                <span className="archive-count tabular-nums">
                  {filtered.length} {t("projects_count")}
                </span>
              ) : null}
            </div>

            {!loaded ? (
              <div className={archiveGridClass} aria-busy="true">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="archive-slot archive-slot--portrait">
                    <div className="archive-card">
                      <div className="archive-card-frame archive-card-frame--empty skeleton-block" />
                      <div className="skeleton-block stage-skel-line" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="archive-empty">
                <p>{t("works_empty_filter")}</p>
                <button
                  type="button"
                  className="btn-ghost ui-press ui-press--on-dark ui-focus"
                  onClick={() => setFilter("all")}
                >
                  {t("works_reset_filter")}
                </button>
              </div>
            ) : viewMode === "visual" ? (
              <div className={archiveGridClass}>
                {filtered.map((p, idx) => {
                  const spanOverride =
                    siteContent.display.projectSpanOverrides[String(p.id)];
                  const orientation: Orientation =
                    spanOverride === "wide"
                      ? "wide"
                      : spanOverride === "standard"
                        ? "portrait"
                        : getOrientation(cardSizes[p.id], 1.28);
                  const disciplines = renderDisciplines(p);
                  const year = extractYear(p.meta);
                  return (
                    <div
                      key={p.id}
                      className={`archive-slot archive-slot--${orientation}`}
                      data-reveal="fade-up"
                      style={
                        { "--reveal-delay": `${(idx % 3) * 55}ms` } as React.CSSProperties
                      }
                    >
                      <div className="ui-tilt" data-tilt="5">
                        <Link
                          href={`/project/${p.id}`}
                          className="archive-card ui-press ui-press--on-dark ui-press--surface ui-focus"
                        >
                          <div
                            className={`archive-card-frame${
                              p.image ? "" : " archive-card-frame--empty"
                            }`}
                          >
                            {p.image ? (
                              <MediaPreview
                                src={p.image}
                                alt={p.title || "Project preview"}
                                className="archive-card-media"
                                onNaturalSize={(size) => recordCardSize(p.id, size)}
                              />
                            ) : (
                              <div className="plate-fallback">
                                {getInitials(p.title)}
                              </div>
                            )}
                            <span className="ui-tilt-sheen" aria-hidden="true" />
                          </div>

                          <div className="archive-card-caption">
                            <div className="archive-card-title-row">
                              <div className="archive-card-title-group">
                                {p.is_pinned ? (
                                  <span
                                    className="status-dot"
                                    title={t("pinned")}
                                    aria-label={t("pinned")}
                                  />
                                ) : null}
                                <h3 className="archive-card-title">
                                  {fixWidows(p.title || "Untitled")}
                                </h3>
                              </div>
                              <span className="archive-card-index tabular-nums">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                            </div>
                            <span className="archive-card-meta">
                              {fixWidows(disciplines)}
                              {year && !disciplines.includes(year) ? (
                                <>
                                  <span aria-hidden="true">/</span>
                                  <span className="tabular-nums">{year}</span>
                                </>
                              ) : null}
                            </span>
                          </div>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="ledger-list"
                onMouseMove={handleLedgerMouseMove}
                onMouseLeave={() => setHoveredLedger(null)}
              >
                {filtered.map((p, idx) => (
                  <Link
                    key={p.id}
                    href={`/project/${p.id}`}
                    className="ledger-row ui-press ui-press--on-dark ui-press--surface ui-focus"
                    onMouseEnter={(e) => {
                      setHoveredLedger(p);
                      if (
                        window.innerWidth >= 1024 &&
                        window.matchMedia("(hover: hover) and (pointer: fine)").matches
                      ) {
                        scheduleProofY(e.clientY);
                      }
                    }}
                    onFocus={(e) => {
                      setHoveredLedger(p);
                      if (window.innerWidth >= 1024) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        scheduleProofY(rect.top + rect.height / 2);
                      }
                    }}
                    onBlur={() => setHoveredLedger(null)}
                  >
                    <span className="ledger-index tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="ledger-title-group">
                      {p.is_pinned ? (
                        <span
                          className="status-dot"
                          title={t("pinned")}
                          aria-label={t("pinned")}
                        />
                      ) : null}
                      <span className="ledger-title">
                        {fixWidows(p.title || "Untitled")}
                      </span>
                    </span>
                    <span className="ledger-disciplines">
                      {fixWidows(renderDisciplines(p))}
                    </span>
                    <span className="ledger-year tabular-nums">
                      {extractYear(p.meta) ||
                        cleanMetaParts(p.meta).slice(-1)[0] ||
                        ""}
                    </span>
                    <span className="ledger-arrow" aria-hidden="true">
                      <svg
                        className="icon-svg ui-icon-nudge"
                        viewBox="0 0 16 16"
                        fill="none"
                      >
                        <path
                          d="M4.5 11.5L11.5 4.5M6 4.5H11.5V10"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="square"
                        />
                      </svg>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Fixed Cursor-Tracking Exhibition Proof Plate (Desktop Index Mode) */}
        {viewMode === "index" ? (
          <div
            ref={ledgerProofRef}
            className="ledger-proof-track"
            aria-hidden="true"
          >
            {hoveredLedger && sanitizeMediaUrl(hoveredLedger.image) ? (
              <div key={hoveredLedger.id} className="ledger-proof">
                <MediaPreview
                  src={hoveredLedger.image}
                  alt=""
                  className="ledger-proof-media"
                  autoPlay={false}
                  preload="metadata"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
