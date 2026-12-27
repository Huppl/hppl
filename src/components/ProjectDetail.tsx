"use client";

import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  type CSSProperties,
} from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { fixWidows } from "@/lib/typograf";
import { loadProjects } from "@/lib/projects-store";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { sanitizeExternalUrl, sanitizeMediaUrl } from "@/lib/security";
import { CATEGORIES } from "@/data/site";
import { Hud } from "@/components/Hud";
import type { Project } from "@/lib/types";
import { MediaPreview, isVideoUrl, type NaturalSize } from "@/components/MediaPreview";

type ViewMode = "grid" | "scroll";

const HERO_WIDE_RATIO = 1.28;

function sortProjects(list: Project[]): Project[] {
  return [...list].sort((a, b) => {
    if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) {
      return a.is_pinned ? -1 : 1;
    }
    const orderDiff = (a.order_index ?? 0) - (b.order_index ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.id - b.id;
  });
}

function resolveTags(project: Project | null, t: (k: string) => string): string[] {
  if (!project) return [];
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
  return out;
}

function formatIndex(n: number): string {
  return String(n).padStart(2, "0");
}

function IconArrowLeft() {
  return (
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
  );
}

function IconArrowRight() {
  return (
    <svg
      className="editorial-arrow editorial-arrow--right"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5.5 3.5L10.5 8L5.5 12.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M2.5 8H10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  );
}

function IconExternal() {
  return (
    <svg
      className="editorial-arrow editorial-arrow--ext"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4.5 2.5H11.5V9.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
      <path
        d="M11 3L2.5 11.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
    </svg>
  );
}

function IconChevronLeft() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M11.5 4L6.5 9L11.5 14"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

function IconChevronRight() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M6.5 4L11.5 9L6.5 14"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

function revealStyle(delayMs: number): CSSProperties {
  return { "--reveal-delay": `${delayMs}ms` } as CSSProperties;
}

export function ProjectDetail({ id }: { id: number }) {
  const { t } = useLang();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [heroSize, setHeroSize] = useState<NaturalSize | null>(null);

  const openerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLightboxIndex(null);
    setHeroSize(null);

    loadProjects()
      .then((list) => {
        if (!cancelled) {
          setProjects(sortProjects(list));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const currentIndex = useMemo(
    () => projects.findIndex((p) => p.id === id),
    [projects, id],
  );
  const project = currentIndex !== -1 ? projects[currentIndex] : null;

  const prevProject = useMemo(() => {
    if (projects.length <= 1 || currentIndex === -1) return null;
    return projects[(currentIndex - 1 + projects.length) % projects.length];
  }, [projects, currentIndex]);

  const nextProject = useMemo(() => {
    if (projects.length <= 1 || currentIndex === -1) return null;
    return projects[(currentIndex + 1) % projects.length];
  }, [projects, currentIndex]);

  const galleryImages = useMemo(() => {
    const urls: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (raw: string | null | undefined) => {
      const safe = sanitizeMediaUrl(raw);
      if (!safe || seen.has(safe)) return;
      seen.add(safe);
      urls.push(safe);
    };

    pushUnique(project?.image);
    for (const g of project?.gallery ?? []) {
      pushUnique(typeof g === "string" ? g : g?.url);
    }
    return urls;
  }, [project]);

  const tags = useMemo(() => resolveTags(project, t), [project, t]);

  const description = project?.description;
  const paragraphs = useMemo(() => {
    if (!description) return [];
    return description
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [description]);

  const openLightbox = useCallback((index: number, trigger: HTMLElement | null) => {
    openerRef.current = trigger;
    setLightboxIndex(index);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const nextImage = useCallback(() => {
    setLightboxIndex((i) =>
      i === null || galleryImages.length <= 1 ? i : (i + 1) % galleryImages.length,
    );
  }, [galleryImages.length]);

  const prevImage = useCallback(() => {
    setLightboxIndex((i) =>
      i === null || galleryImages.length <= 1
        ? i
        : (i - 1 + galleryImages.length) % galleryImages.length,
    );
  }, [galleryImages.length]);

  // Body scroll lock, focus entry/return, and keyboard navigation for Lightbox
  useEffect(() => {
    const isOpen = lightboxIndex !== null;

    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        openerRef.current?.focus();
      }
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeLightbox();
      } else if (e.key === "ArrowRight") {
        nextImage();
      } else if (e.key === "ArrowLeft") {
        prevImage();
      } else if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), video[controls], [href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxIndex, closeLightbox, nextImage, prevImage]);

  const handleHeroSize = useCallback((size: NaturalSize) => {
    setHeroSize((prev) =>
      prev?.width === size.width && prev?.height === size.height ? prev : size,
    );
  }, []);

  if (loading) {
    return (
      <>
        <Hud />
        <main className="editorial-main" id="content" aria-busy="true">
          <section className="project-page">
            <div className="container">
              <div className="project-topbar">
                <div className="skel-block skel-back" aria-hidden="true" />
              </div>
              <div className="project-hero-spread" aria-hidden="true">
                <div className="project-spread-copy">
                  <div className="project-tags">
                    <div className="skel-block skel-tag" />
                    <div className="skel-block skel-tag" />
                  </div>
                  <div className="skel-block skel-title" />
                  <div className="skel-block skel-meta" />
                  <div className="project-spread-body" style={{ width: "min(48ch, 100%)" }}>
                    <div className="skel-block skel-line" />
                    <div className="skel-block skel-line" />
                    <div className="skel-block skel-line skel-line--short" />
                  </div>
                </div>
                <div className="project-spread-media">
                  <div className="skel-block skel-cover" />
                </div>
              </div>
            </div>
          </section>
        </main>
      </>
    );
  }

  if (!project) {
    return (
      <>
        <Hud />
        <main className="editorial-main" id="content">
          <div className="project-missing">
            <h1 className="project-missing-title">{t("project_not_found")}</h1>
            <p className="project-missing-desc">
              {t("project_not_found_desc")}{" "}
              <Link href="/" className="ui-link ui-focus">
                {t("project_missing_link")}
              </Link>
            </p>
            <Link
              href="/#archive"
              className="editorial-back ui-press ui-press--on-dark ui-focus"
            >
              <IconArrowLeft />
              <span>{t("project_back_short")}</span>
            </Link>
          </div>
        </main>
      </>
    );
  }

  const heroSrc = sanitizeMediaUrl(project.image);
  const safeExternalUrl = sanitizeExternalUrl(project.external_url);
  const isExternalHttp = Boolean(
    safeExternalUrl && /^https?:\/\//i.test(safeExternalUrl),
  );
  const heroIsWide = Boolean(
    heroSize && heroSize.height > 0 && heroSize.width / heroSize.height >= HERO_WIDE_RATIO,
  );

  return (
    <>
      <Hud />
      <main className="editorial-main" id="content">
        <article className="project-page" id="top">
          <div className="container">
            <div className="project-topbar">
              <Link
                href="/#archive"
                className="editorial-back ui-press ui-press--on-dark ui-focus fx-nudge"
              >
                <IconArrowLeft />
                <span>{t("project_back_short")}</span>
              </Link>
            </div>

            {heroSrc && !heroIsWide ? (
              <div className="project-hero-spread">
                <header className="project-spread-copy" data-reveal="fade-up">
                  {tags.length > 0 ? (
                    <div className="project-tags">
                      {tags.map((tag) => (
                        <span key={tag} className="project-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <h1 className="project-title">{fixWidows(project.title)}</h1>
                  {project.meta ? (
                    <p className="project-meta">{fixWidows(project.meta)}</p>
                  ) : null}

                  {paragraphs.length > 0 || safeExternalUrl ? (
                    <div className="project-spread-body">
                      {paragraphs.length > 0 ? (
                        <div className="project-description text-paragraphs">
                          {paragraphs.map((para, i) => (
                            <p key={i}>{fixWidows(para)}</p>
                          ))}
                        </div>
                      ) : null}
                      {safeExternalUrl ? (
                        <a
                          href={safeExternalUrl}
                          target={isExternalHttp ? "_blank" : undefined}
                          rel={isExternalHttp ? "noopener noreferrer" : undefined}
                          className="project-external ui-press ui-press--on-dark ui-focus"
                          onClick={() =>
                            trackAnalyticsEvent({
                              eventType: "project_external_click",
                              projectId: project.id,
                              targetLabel: project.title,
                              targetUrl: safeExternalUrl,
                            })
                          }
                        >
                          <span>{t("project_open_external")}</span>
                          <IconExternal />
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </header>

                <div
                  className="project-spread-media"
                  data-reveal="fade-up"
                  style={revealStyle(80)}
                >
                  <div className="ui-tilt case-hero-tilt" data-tilt="4">
                    <button
                      type="button"
                      className="case-hero-trigger ui-press ui-press--on-dark ui-press--surface ui-focus"
                      onClick={(e) => openLightbox(0, e.currentTarget)}
                      aria-label={`${project.title}, ${formatIndex(1)} / ${formatIndex(galleryImages.length)}`}
                    >
                      <MediaPreview
                        src={heroSrc}
                        alt={`${project.title} preview`}
                        className="case-hero-media"
                        videoClassName="case-hero-media"
                        loading="eager"
                        onNaturalSize={handleHeroSize}
                      />
                      <span className="ui-tilt-sheen" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <header className="project-page-header" data-reveal="fade-up">
                  <div className="project-summary">
                    {tags.length > 0 ? (
                      <div className="project-tags">
                        {tags.map((tag) => (
                          <span key={tag} className="project-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <h1 className="project-title">{fixWidows(project.title)}</h1>
                    {project.meta ? (
                      <p className="project-meta">{fixWidows(project.meta)}</p>
                    ) : null}
                  </div>

                  {paragraphs.length > 0 || safeExternalUrl ? (
                    <div className="project-aside">
                      {paragraphs.length > 0 ? (
                        <div className="project-description text-paragraphs">
                          {paragraphs.map((para, i) => (
                            <p key={i}>{fixWidows(para)}</p>
                          ))}
                        </div>
                      ) : null}
                      {safeExternalUrl ? (
                        <a
                          href={safeExternalUrl}
                          target={isExternalHttp ? "_blank" : undefined}
                          rel={isExternalHttp ? "noopener noreferrer" : undefined}
                          className="project-external ui-press ui-press--on-dark ui-focus"
                          onClick={() =>
                            trackAnalyticsEvent({
                              eventType: "project_external_click",
                              projectId: project.id,
                              targetLabel: project.title,
                              targetUrl: safeExternalUrl,
                            })
                          }
                        >
                          <span>{t("project_open_external")}</span>
                          <IconExternal />
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </header>

                {heroSrc ? (
                  <div
                    className="case-hero-wrap--wide"
                    data-reveal="fade-up"
                    style={revealStyle(80)}
                  >
                    <div
                      className="ui-tilt case-hero-tilt case-hero-tilt--wide"
                      data-tilt="4"
                    >
                      <button
                        type="button"
                        className="case-hero-trigger case-hero-trigger--wide ui-press ui-press--on-dark ui-press--surface ui-focus"
                        onClick={(e) => openLightbox(0, e.currentTarget)}
                        aria-label={`${project.title}, ${formatIndex(1)} / ${formatIndex(galleryImages.length)}`}
                      >
                        <MediaPreview
                          src={heroSrc}
                          alt={`${project.title} preview`}
                          className="case-hero-media case-hero-media--wide"
                          videoClassName="case-hero-media case-hero-media--wide"
                          loading="eager"
                          onNaturalSize={handleHeroSize}
                        />
                        <span className="ui-tilt-sheen" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </article>

        {galleryImages.length > 0 ? (
          <>
            <hr className="rail-seam" />
            <section className="project-gallery-section" aria-label={t("gallery_title")}>
              <div className="container">
                <div className="gallery-toolbar" data-reveal="fade-up">
                  <div className="gallery-count">
                    <span className="gallery-count-label">{t("project_media_count")}</span>
                    <span className="gallery-count-num tabular-nums">
                      {galleryImages.length}
                    </span>
                  </div>

                  <div
                    className="gallery-mode-group"
                    role="group"
                    aria-label={t("gallery_title")}
                  >
                    <button
                      type="button"
                      className="gallery-mode-btn ui-press ui-press--on-dark ui-focus"
                      aria-pressed={viewMode === "grid"}
                      onClick={() => setViewMode("grid")}
                    >
                      {t("gallery_grid")}
                    </button>
                    <button
                      type="button"
                      className="gallery-mode-btn ui-press ui-press--on-dark ui-focus"
                      aria-pressed={viewMode === "scroll"}
                      onClick={() => setViewMode("scroll")}
                    >
                      {t("gallery_scroll")}
                    </button>
                  </div>
                </div>

                {viewMode === "grid" ? (
                  <div className="gallery-grid-color">
                    {galleryImages.map((img, i) => {
                      const indexLabel = formatIndex(i + 1);

                      return (
                        <div
                          key={`${img}-${i}`}
                          className="gallery-slot"
                          data-reveal="fade-up"
                          style={revealStyle((i % 6) * 28)}
                        >
                          <div className="ui-tilt" data-tilt="6">
                            <button
                              type="button"
                              className="gallery-cell ui-press ui-press--on-dark ui-press--surface ui-focus"
                              onClick={(e) => openLightbox(i, e.currentTarget)}
                              aria-label={`${project.title}, ${indexLabel} / ${formatIndex(galleryImages.length)}`}
                            >
                              <MediaPreview
                                src={img}
                                alt={`${project.title} ${i + 1}`}
                                className="gallery-cell-media"
                                videoClassName="gallery-cell-media"
                                loading={i < 12 ? "eager" : "lazy"}
                              />
                              <span className="ui-tilt-sheen" aria-hidden="true" />
                              <span className="gallery-cell-index tabular-nums" aria-hidden="true">
                                {indexLabel}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="gallery-scroll">
                    {galleryImages.map((img, i) => {
                      const indexLabel = formatIndex(i + 1);
                      return (
                        <div
                          key={`${img}-${i}`}
                          className="gallery-scroll-slot"
                          data-reveal="fade-up"
                        >
                          <button
                            type="button"
                            className="gallery-scroll-item ui-press ui-press--on-dark ui-press--surface ui-focus"
                            onClick={(e) => openLightbox(i, e.currentTarget)}
                            aria-label={`${project.title}, ${indexLabel} / ${formatIndex(galleryImages.length)}`}
                          >
                            <MediaPreview
                              src={img}
                              alt={`${project.title} ${i + 1}`}
                              className="gallery-scroll-media"
                              videoClassName="gallery-scroll-media"
                              loading={i < 2 ? "eager" : "lazy"}
                            />
                            <span className="gallery-cell-index tabular-nums" aria-hidden="true">
                              {indexLabel}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </>
        ) : null}

        {prevProject || nextProject ? (
          <>
            <hr className="rail-seam" />
            <nav
              className="case-nav-section"
              aria-label={`${t("project_prev")} / ${t("project_next")}`}
            >
              <div className="container">
                <div className="case-nav-grid" data-reveal="fade-up">
                  {prevProject ? (
                    <Link
                      href={`/project/${prevProject.id}`}
                      className="case-nav-link case-nav-link--prev ui-press ui-press--on-dark ui-press--surface ui-focus"
                    >
                      <span className="case-nav-kicker">
                        <IconArrowLeft />
                        <span>{t("project_prev")}</span>
                      </span>
                      <span className="case-nav-title">{fixWidows(prevProject.title)}</span>
                      {prevProject.meta ? (
                        <span className="case-nav-meta">{fixWidows(prevProject.meta)}</span>
                      ) : null}
                    </Link>
                  ) : null}

                  {nextProject ? (
                    <Link
                      href={`/project/${nextProject.id}`}
                      className="case-nav-link case-nav-link--next ui-press ui-press--on-dark ui-press--surface ui-focus"
                    >
                      <span className="case-nav-kicker">
                        <span>{t("project_next")}</span>
                        <IconArrowRight />
                      </span>
                      <span className="case-nav-title">{fixWidows(nextProject.title)}</span>
                      {nextProject.meta ? (
                        <span className="case-nav-meta">{fixWidows(nextProject.meta)}</span>
                      ) : null}
                    </Link>
                  ) : null}
                </div>
              </div>
            </nav>
          </>
        ) : null}
      </main>

      {lightboxIndex !== null && galleryImages[lightboxIndex] ? (
        <div
          ref={dialogRef}
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={project.title}
          onClick={closeLightbox}
        >
          <div className="lightbox-chrome" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-meta">
              <span className="lightbox-title">{fixWidows(project.title)}</span>
              <span className="lightbox-counter tabular-nums">
                {formatIndex(lightboxIndex + 1)} / {formatIndex(galleryImages.length)}
              </span>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              className="lightbox-btn lightbox-close ui-press ui-press--on-dark ui-focus"
              onClick={closeLightbox}
              aria-label={t("lightbox_close")}
            >
              <IconClose />
            </button>
          </div>

          <div className="lightbox-stage" onClick={closeLightbox}>
            {galleryImages.length > 1 ? (
              <button
                type="button"
                className="lightbox-btn lightbox-arrow lightbox-arrow--desktop lightbox-prev ui-press ui-press--on-dark ui-magnetic ui-focus"
                data-magnetic="4"
                onClick={(e) => {
                  e.stopPropagation();
                  prevImage();
                }}
                aria-label={t("lightbox_prev")}
              >
                <IconChevronLeft />
              </button>
            ) : null}

            {isVideoUrl(galleryImages[lightboxIndex]) ? (
              <video
                key={galleryImages[lightboxIndex]}
                className="lightbox-media"
                src={galleryImages[lightboxIndex]}
                onClick={(e) => e.stopPropagation()}
                controls
                autoPlay
                loop
                muted
                playsInline
              />
            ) : (
              <img
                key={galleryImages[lightboxIndex]}
                className="lightbox-media"
                src={galleryImages[lightboxIndex]}
                alt={`${project.title} ${lightboxIndex + 1}`}
                onClick={(e) => e.stopPropagation()}
              />
            )}

            {galleryImages.length > 1 ? (
              <button
                type="button"
                className="lightbox-btn lightbox-arrow lightbox-arrow--desktop lightbox-next ui-press ui-press--on-dark ui-magnetic ui-focus"
                data-magnetic="4"
                onClick={(e) => {
                  e.stopPropagation();
                  nextImage();
                }}
                aria-label={t("lightbox_next")}
              >
                <IconChevronRight />
              </button>
            ) : null}
          </div>

          {galleryImages.length > 1 ? (
            <div className="lightbox-mobile-nav" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="lightbox-btn ui-press ui-press--on-dark ui-focus"
                onClick={prevImage}
                aria-label={t("lightbox_prev")}
              >
                <IconChevronLeft />
              </button>
              <span className="lightbox-counter tabular-nums">
                {formatIndex(lightboxIndex + 1)} / {formatIndex(galleryImages.length)}
              </span>
              <button
                type="button"
                className="lightbox-btn ui-press ui-press--on-dark ui-focus"
                onClick={nextImage}
                aria-label={t("lightbox_next")}
              >
                <IconChevronRight />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
