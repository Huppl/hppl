"use client";

import { useCallback, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { fixWidows } from "@/lib/typograf";
import type { Lang } from "@/lib/translations";
import { useProjects, ProjectsProvider } from "@/lib/projects-store";
import { CATEGORIES } from "@/data/site";
import { MediaPreview, type NaturalSize } from "@/components/MediaPreview";
import { Hud } from "@/components/Hud";
import { CardErrorBoundary } from "@/components/CardErrorBoundary";
import type { Project } from "@/lib/types";

const WIDE_COVER_RATIO = 1.28;

interface FreshProjectEntry {
  project: Project;
  coverUrl: string | null;
  latestIso: string;
  latestMs: number;
}

function getUploadTimestamp(project: Project): { iso: string; ms: number } {
  const tryParse = (raw: string | null | undefined): { iso: string; ms: number } | null => {
    if (!raw) return null;
    const ms = new Date(raw).getTime();
    if (Number.isNaN(ms)) return null;
    return { iso: raw, ms };
  };

  // Primary: exact database upload timestamp (`created_at`).
  const created = tryParse(project.created_at);
  if (created) return created;

  // Fallback: epoch ms embedded in cover filename by sbUploadImage (`covers/<ms>-...`).
  const coverMatch = (project.image ?? "").match(/\/(\d{13})-[^/?#]+/);
  if (coverMatch) {
    const ms = Number(coverMatch[1]);
    if (Number.isFinite(ms) && ms > 1577836800000) {
      return { iso: new Date(ms).toISOString(), ms };
    }
  }

  // Fallback: updated_at when created_at is absent.
  const updated = tryParse(project.updated_at);
  if (updated) return updated;

  return { iso: "", ms: 0 };
}

function getProjectCover(project: Project): string | null {
  const main = project.image?.trim();
  if (main) return main;
  const first = project.gallery?.[0];
  if (!first) return null;
  const url = typeof first === "string" ? first : first?.url;
  return url?.trim() || null;
}

function buildFreshFeed(projects: Project[]): FreshProjectEntry[] {
  return projects
    .map((project) => {
      const { iso, ms } = getUploadTimestamp(project);
      return {
        project,
        coverUrl: getProjectCover(project),
        latestIso: iso,
        latestMs: ms,
      };
    })
    .sort((a, b) => b.latestMs - a.latestMs || b.project.id - a.project.id);
}

function resolveDisciplines(project: Project, t: (k: string) => string): string {
  const raw = project.tags?.length ? project.tags : project.category ? [project.category] : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const key = item.trim();
    if (!key || /[\[\]{}"]/.test(key) || seen.has(key)) continue;
    seen.add(key);
    const match = CATEGORIES.find((c) => c.value === key);
    out.push(match ? t(match.i18nKey) : key);
  }
  return out.join(", ");
}

function formatDate(iso: string, lang: Lang): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(lang === "en" ? "en-US" : "ru-RU", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function revealStyle(delayMs: number): CSSProperties {
  return { "--reveal-delay": `${delayMs}ms` } as CSSProperties;
}

function FreshCard({
  entry,
  lang,
  discipline,
  eager,
  onSize,
}: {
  entry: FreshProjectEntry;
  lang: Lang;
  discipline: string;
  eager: boolean;
  onSize: (projectId: number, size: NaturalSize) => void;
}) {
  const { project, coverUrl, latestIso } = entry;
  const dateLabel = formatDate(latestIso, lang);

  return (
    <div className="ui-tilt" data-tilt="5">
      <Link
        href={`/project/${project.id}`}
        className="fresh-item ui-press ui-press--on-dark ui-press--surface ui-focus"
      >
        <div
          className={`fresh-item-frame${coverUrl ? "" : " fresh-item-frame--empty"}`}
        >
          {coverUrl ? (
            <MediaPreview
              src={coverUrl}
              alt={`${project.title} preview`}
              className="fresh-item-media"
              videoClassName="fresh-item-media"
              loading={eager ? "eager" : "lazy"}
              onNaturalSize={(size) => onSize(project.id, size)}
            />
          ) : null}
          <span className="ui-tilt-sheen" aria-hidden="true" />
        </div>
        <div className="fresh-item-caption">
          <div className="fresh-item-head">
            <h2 className="fresh-item-title">{fixWidows(project.title)}</h2>
            {dateLabel ? (
              <time className="fresh-item-date tabular-nums" dateTime={latestIso}>
                {dateLabel}
              </time>
            ) : null}
          </div>
          {discipline ? (
            <span className="fresh-item-discipline">{fixWidows(discipline)}</span>
          ) : null}
        </div>
      </Link>
    </div>
  );
}

function FreshSkeleton() {
  return (
    <div className="fresh-feed" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="fresh-slot">
          <div className="fresh-item-frame">
            <div className="skel-block skel-fresh-frame" />
          </div>
          <div className="fresh-item-caption">
            <div className="fresh-item-head">
              <div className="skel-block skel-caption-title" />
              <div className="skel-block skel-caption-date" />
            </div>
            <div className="skel-block skel-caption-sub" />
          </div>
        </div>
      ))}
    </div>
  );
}

function FreshContent() {
  const { t, lang } = useLang();
  const { projects, loaded } = useProjects();
  const [cardSizes, setCardSizes] = useState<Record<number, NaturalSize>>({});

  const feed = useMemo(() => buildFreshFeed(projects), [projects]);

  const handleSize = useCallback((projectId: number, size: NaturalSize) => {
    setCardSizes((prev) => {
      if (prev[projectId]?.width === size.width && prev[projectId]?.height === size.height) {
        return prev;
      }
      return { ...prev, [projectId]: size };
    });
  }, []);

  return (
    <>
      <Hud />
      <main className="editorial-main fresh-page" id="content" aria-busy={!loaded}>
        <div className="container">
          <header className="fresh-header" data-reveal="fade-up">
            <div className="fresh-header-main">
              <h1 className="fresh-title">{t("fresh")}</h1>
              <p className="fresh-subtitle">{t("fresh_subtitle")}</p>
            </div>
            {loaded ? (
              <div className="fresh-count">
                <span className="fresh-count-num tabular-nums">{feed.length}</span>
                <span>{t("fresh_items")}</span>
              </div>
            ) : null}
          </header>
        </div>

        <hr className="rail-seam" />

        <section className="fresh-section">
          <div className="container">
            {!loaded ? (
              <FreshSkeleton />
            ) : feed.length > 0 ? (
              <div className="fresh-feed">
                {feed.map((entry, i) => {
                  const ns = cardSizes[entry.project.id];
                  const isWide = Boolean(
                    ns && ns.height > 0 && ns.width / ns.height >= WIDE_COVER_RATIO,
                  );

                  return (
                    <div
                      key={entry.project.id}
                      className={`fresh-slot${isWide ? " fresh-slot--wide" : ""}`}
                      data-reveal="fade-up"
                      style={revealStyle((i % 3) * 60)}
                    >
                      <CardErrorBoundary
                        fallback={<div className="fresh-item-error" aria-hidden="true" />}
                      >
                        <FreshCard
                          entry={entry}
                          lang={lang}
                          discipline={resolveDisciplines(entry.project, t)}
                          eager={i < 6}
                          onSize={handleSize}
                        />
                      </CardErrorBoundary>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="fresh-empty" data-reveal="fade-up">
                <p className="fresh-empty-text">{t("fresh_empty")}</p>
                <Link
                  href="/#archive"
                  className="editorial-back ui-press ui-press--on-dark ui-focus"
                >
                  <svg
                    className="editorial-arrow editorial-arrow--left"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M10.5 3.5L5.5 8L10.5 12.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="square"
                      strokeLinejoin="miter"
                    />
                    <path
                      d="M6 8H13.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="square"
                    />
                  </svg>
                  <span>{t("project_back_short")}</span>
                </Link>
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  );
}

export default function FreshPage() {
  return (
    <ProjectsProvider>
      <FreshContent />
    </ProjectsProvider>
  );
}
