"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const REVEAL_SELECTOR = "[data-reveal], .rail-seam";

export function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const revealAll = () => {
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        el.setAttribute("data-revealed", "true");
      });
    };

    if (reduced || typeof IntersectionObserver === "undefined") {
      revealAll();
      return;
    }

    const syncVisibility = () => {
      const vh = window.innerHeight || 0;
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        const rect = el.getBoundingClientRect();
        const inView = rect.top < vh * 0.98 && rect.bottom > 16;
        const farOut = rect.top > vh + 80 || rect.bottom < -80;

        if (inView) {
          el.setAttribute("data-revealed", "true");
        } else if (farOut) {
          el.removeAttribute("data-revealed");
        }
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const vh = window.innerHeight || 0;
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.setAttribute("data-revealed", "true");
          } else {
            const rect = entry.boundingClientRect;
            if (rect.top > vh + 40 || rect.bottom < -40) {
              el.removeAttribute("data-revealed");
            }
          }
        }
      },
      {
        threshold: 0.02,
        rootMargin: "40px 0px -12px 0px",
      },
    );

    const observed = new WeakSet<Element>();
    const scan = () => {
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        if (!observed.has(el)) {
          observed.add(el);
          observer.observe(el);
        }
      });
      syncVisibility();
    };

    scan();

    let rafId = 0;
    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncVisibility();
      });
    };

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    const mo = new MutationObserver(() => {
      scan();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  return null;
}
