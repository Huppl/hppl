"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { useProjects } from "@/lib/projects-store";

function CrosshairIcon({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="9" cy="9" r="4.5" stroke="currentColor" strokeWidth="1" />
      <path
        d="M9 0V18M0 9H18"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}

export function Hero() {
  const { t } = useLang();
  const { projects, loaded } = useProjects();

  return (
    <section className="hero-section" id="top">
      <video
        className="hero-video"
        src="/videos/hero-bg.mp4"
        poster="/images/hero-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        aria-hidden="true"
      />

      <div className="hero-scrim" aria-hidden="true" />

      <div className="hero-guide" aria-hidden="true">
        <CrosshairIcon className="hero-crosshair hero-crosshair--upper" />
        <CrosshairIcon className="hero-crosshair hero-crosshair--lower" />
      </div>

      <div className="hero-meta-bar">
        <span className="tabular-nums">{t("hero_coords")}</span>
        {loaded && projects.length > 0 ? (
          <span className="hero-count tabular-nums">
            {projects.length} {t("projects_count")}
          </span>
        ) : null}
      </div>

      <h1 className="hero-poster-title">
        <span className="hero-line-mask">
          <span className="hero-poster-line hero-poster-line--1">
            {t("hero_line_1")}
          </span>
        </span>
        <span className="hero-line-mask">
          <span className="hero-poster-line hero-poster-line--2">
            {t("hero_line_2")}
          </span>
        </span>
      </h1>

      <div className="hero-footer">
        <p className="hero-name">{t("hero_subtitle")}</p>

        <div className="hero-bottom-row">
          <p className="hero-role">{t("hero_role")}</p>

          <div className="hero-actions">
            <a href="#works" className="btn-primary ui-press ui-focus">
              <span>{t("hero_cta")}</span>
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
            </a>

            <Link
              href="/fresh"
              className="btn-ghost ui-press ui-press--on-dark ui-focus"
            >
              <span>{t("fresh")}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
