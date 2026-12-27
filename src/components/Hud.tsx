"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/lib/i18n";
import { PENDING_HASH_KEY, SCROLL_TO_EVENT } from "@/components/HashScrollManager";

const NAV_ITEMS = [
  { key: "works", href: "/#works", sectionId: "works" },
  { key: "fresh", href: "/fresh", route: "/fresh" },
  { key: "laboratory", href: "/#about", sectionId: "about" },
  { key: "contact", href: "/#contact", sectionId: "contact" },
] as const;

function formatCity(tz: string, lang: "ru" | "en"): string {
  if (/moscow/i.test(tz)) {
    return lang === "ru" ? "Москва" : "Moscow";
  }
  const raw = (tz.split("/")[1] ?? tz).replace(/_/g, " ").trim();
  if (!raw) return lang === "ru" ? "Москва" : "Moscow";
  return raw
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function Hud() {
  const { lang, setLang, t } = useLang();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const [time, setTime] = useState("--:--:--");
  const [tz, setTz] = useState<string>("Europe/Moscow");
  const [scrolled, setScrolled] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);

  const toggleRef = useRef<HTMLButtonElement>(null);
  const gaugeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setMounted(true);
    let resolvedTz = "Europe/Moscow";
    try {
      resolvedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || resolvedTz;
    } catch {
      resolvedTz = "Europe/Moscow";
    }
    setTz(resolvedTz);

    const tick = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString("ru-RU", { hour12: false }));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // 1px crimson scroll registration gauge along the bottom edge of .site-header.
  useEffect(() => {
    const gauge = gaugeRef.current;
    if (!gauge) return;
    if (pathname?.startsWith("/admin")) {
      gauge.style.setProperty("--scroll-progress", "0");
      return;
    }

    let rafId: number | null = null;
    const measure = () => {
      rafId = null;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress =
        maxScroll > 0
          ? Math.min(1, Math.max(0, window.scrollY / maxScroll))
          : 0;
      gauge.style.setProperty("--scroll-progress", progress.toFixed(4));
    };

    const schedule = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(measure);
      }
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(schedule);
      ro.observe(document.documentElement);
    }

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      ro?.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  // Track visible section on home route for active nav hairline indicator.
  useEffect(() => {
    if (pathname !== "/") {
      setActiveSection(null);
      return;
    }

    const targets = ["works", "archive", "about", "contact"]
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (!targets.length || typeof IntersectionObserver === "undefined") return;

    const visible = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        if (visible.has("contact")) setActiveSection("contact");
        else if (visible.has("about")) setActiveSection("about");
        else if (visible.has("works") || visible.has("archive")) setActiveSection("works");
        else setActiveSection(null);
      },
      { rootMargin: "-40% 0px -45% 0px", threshold: 0 },
    );

    for (const el of targets) io.observe(el);
    return () => io.disconnect();
  }, [pathname]);

  // Close mobile drawer on Escape or resize past mobile breakpoint.
  useEffect(() => {
    if (!navOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNavOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onResize = () => {
      if (window.innerWidth > 768) setNavOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [navOpen]);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  const cityLabel = mounted ? formatCity(tz, lang) : "MOSCOW";

  const isItemActive = (item: (typeof NAV_ITEMS)[number]) => {
    if ("route" in item) {
      return pathname === item.route;
    }
    return pathname === "/" && activeSection === item.sectionId;
  };

  const handleSectionLinkClick = (
    e: MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    setNavOpen(false);
    // Let browser handle modified clicks (new tab / window).
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    if (pathname === "/") {
      e.preventDefault();
      const nextHash = `#${sectionId}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, "", `/${nextHash}`);
      }
      window.dispatchEvent(
        new CustomEvent(SCROLL_TO_EVENT, {
          detail: { id: sectionId, smooth: true },
        }),
      );
      return;
    }
    try {
      window.sessionStorage.setItem(PENDING_HASH_KEY, sectionId);
    } catch {
      // Ignore storage errors; URL hash still carries the target.
    }
  };

  const renderLangSwitch = () => (
    <div
      className="lang-switch"
      role="group"
      aria-label={lang === "ru" ? "Язык" : "Language"}
    >
      <button
        type="button"
        className="lang-switch-btn ui-press ui-press--on-dark ui-focus"
        aria-pressed={lang === "ru"}
        onClick={() => setLang("ru")}
      >
        РУ
      </button>
      <button
        type="button"
        className="lang-switch-btn ui-press ui-press--on-dark ui-focus"
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
      >
        EN
      </button>
    </div>
  );

  return (
    <>
      <a href="#main-content" className="skip-link">
        {t("skip_to_content")}
      </a>

      <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
        <div className="site-header-inner">
          <div className="header-left">
            <Link href="/" className="brand-lockup ui-dim ui-focus">
              <span className="brand-wordmark">HPL</span>
              <span className="status-dot" aria-hidden="true" />
              <span className="brand-divider" aria-hidden="true" />
              <span className="brand-sub">{t("brand_sub")}</span>
            </Link>

            <div className="header-clock" aria-live="off">
              <span>{cityLabel}</span>
              <span className="header-clock-time tabular-nums">{time}</span>
            </div>
          </div>

          <div className="header-right">
            <nav
              className="site-nav fx-dim-siblings"
              aria-label={lang === "ru" ? "Основная навигация" : "Primary"}
            >
              {NAV_ITEMS.map((item) => {
                const active = isItemActive(item);
                const isRoute = "route" in item;
                const sharedClass = `site-nav-link ui-dim ui-focus${
                  active ? " is-active" : ""
                }`;
                const content = (
                  <>
                    <span>{t(item.key)}</span>
                    {active ? (
                      <span className="site-nav-indicator" aria-hidden="true" />
                    ) : null}
                  </>
                );

                return isRoute ? (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={sharedClass}
                    aria-current={active ? "page" : undefined}
                  >
                    {content}
                  </Link>
                ) : (
                  <Link
                    key={item.key}
                    href={item.href}
                    scroll={false}
                    className={sharedClass}
                    aria-current={active ? "location" : undefined}
                    onClick={(e) => handleSectionLinkClick(e, item.sectionId)}
                  >
                    {content}
                  </Link>
                );
              })}
            </nav>

            {renderLangSwitch()}

            <button
              ref={toggleRef}
              type="button"
              className="menu-toggle ui-press ui-press--on-dark ui-focus"
              aria-expanded={navOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={navOpen ? t("menu_close") : t("menu_open")}
              onClick={() => setNavOpen((v) => !v)}
            >
              {navOpen ? (
                <svg
                  className="icon-svg"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="square"
                  />
                </svg>
              ) : (
                <svg
                  className="icon-svg"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 4.5H14M2 8H14M2 11.5H14"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="square"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>
        <span className="hud-scroll-gauge" aria-hidden="true" ref={gaugeRef} />
      </header>

      {navOpen ? (
        <>
          <div
            className="mobile-drawer-backdrop"
            aria-hidden="true"
            onClick={() => setNavOpen(false)}
          />
          <div
            id="mobile-nav-drawer"
            className="mobile-drawer"
            role="dialog"
            aria-modal="false"
            aria-label={lang === "ru" ? "Меню навигации" : "Navigation menu"}
          >
            <nav className="mobile-nav-list">
              {NAV_ITEMS.map((item) => {
                const active = isItemActive(item);
                const isRoute = "route" in item;
                return isRoute ? (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="mobile-nav-link ui-dim ui-focus"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setNavOpen(false)}
                  >
                    <span>{t(item.key)}</span>
                  </Link>
                ) : (
                  <Link
                    key={item.key}
                    href={item.href}
                    scroll={false}
                    className="mobile-nav-link ui-dim ui-focus"
                    onClick={(e) => handleSectionLinkClick(e, item.sectionId)}
                  >
                    <span>{t(item.key)}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mobile-drawer-footer">
              {renderLangSwitch()}
              <span className="mobile-drawer-clock">
                <span>{cityLabel}</span>
                <span className="tabular-nums">{time}</span>
              </span>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
