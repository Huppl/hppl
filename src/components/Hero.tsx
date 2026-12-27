"use client";

import { useEffect, useRef } from "react";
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
  const heroRef = useRef<HTMLElement>(null);
  const offsetRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;

    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fineMq = window.matchMedia("(hover: hover) and (pointer: fine)");
    let rafId: number | null = null;
    let lastClientX = 0;
    let lastClientY = 0;

    const resetOptical = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      hero.style.setProperty("--ch-y", "0px");
      hero.style.setProperty("--ch-rot", "0deg");
      hero.removeAttribute("data-ch-active");
      if (offsetRef.current) {
        offsetRef.current.textContent = "Δ+0.00";
      }
    };

    const applyOptical = () => {
      rafId = null;
      if (reducedMq.matches || !fineMq.matches) return;
      const rect = hero.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(
        -1,
        Math.min(1, ((lastClientX - rect.left) / rect.width - 0.5) * 2),
      );
      const ny = Math.max(
        -1,
        Math.min(1, ((lastClientY - rect.top) / rect.height - 0.5) * 2),
      );
      hero.style.setProperty("--ch-y", `${(ny * 14).toFixed(1)}px`);
      hero.style.setProperty("--ch-rot", `${(nx * 20).toFixed(1)}deg`);
      hero.setAttribute("data-ch-active", "true");
      if (offsetRef.current) {
        const delta = ny * 0.25;
        const sign = delta >= 0 ? "+" : "";
        offsetRef.current.textContent = `Δ${sign}${delta.toFixed(2)}`;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMq.matches || !fineMq.matches || e.pointerType !== "mouse") {
        return;
      }
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyOptical);
      }
    };

    const onMotionChange = () => {
      if (reducedMq.matches) resetOptical();
    };

    hero.addEventListener("pointermove", onPointerMove, { passive: true });
    hero.addEventListener("pointerleave", resetOptical, { passive: true });
    window.addEventListener("blur", resetOptical);
    reducedMq.addEventListener("change", onMotionChange);

    return () => {
      hero.removeEventListener("pointermove", onPointerMove);
      hero.removeEventListener("pointerleave", resetOptical);
      window.removeEventListener("blur", resetOptical);
      reducedMq.removeEventListener("change", onMotionChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section ref={heroRef} className="hero-section" id="top">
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
        <span
          ref={offsetRef}
          className="hero-optical-delta tabular-nums"
          aria-hidden="true"
        >
          Δ+0.00
        </span>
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
            <a
              href="#works"
              className="btn-primary ui-press ui-magnetic ui-focus"
              data-magnetic="5"
            >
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
