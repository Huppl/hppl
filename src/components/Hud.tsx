"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { Icon, Star } from "./Icon";

export function Hud() {
  const { lang, setLang, t } = useLang();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState("");
  const menu = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    if (path !== "/") return;
    const targets = ["works", "about", "contact"].map((id) => document.getElementById(id));
    const update = () => {
      const active = targets.filter(
        (el) => el && el.getBoundingClientRect().top < innerHeight * 0.35,
      );
      setSection(
        scrollY + innerHeight >= document.documentElement.scrollHeight - 2
          ? "contact"
          : (active.at(-1)?.id ?? ""),
      );
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        menu.current?.focus();
      }
    }
    function dismiss(e: Event) {
      if (!header.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  const active = path === "/fresh" ? "fresh" : path.startsWith("/project") ? "works" : section;
  return (
    <header className="masthead" ref={header}>
      <div className="wrap bar">
        <Link className="brand" href="/#top" onClick={() => setOpen(false)} aria-label={t("index")}>
          HPL
          <Star />
        </Link>
        <button
          className="menu-button circle"
          aria-controls="menu"
          aria-expanded={open}
          aria-label={t(open ? "close" : "menu")}
          ref={menu}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? "close" : "menu"} />
        </button>
        <nav id="menu" className={open ? "open" : ""} aria-label={t("menu")}>
          {["works", "fresh", "about", "contact"].map((key) => (
            <Link
              href={key === "fresh" ? "/fresh" : `/#${key}`}
              key={key}
              aria-current={active === key ? "location" : undefined}
              onClick={() => setOpen(false)}
            >
              {t(key === "about" ? "laboratory" : key)}
            </Link>
          ))}
        </nav>
        <div className="languages">
          {(["ru", "en"] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} lang={l} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <Link href="/#contact" className="contact-cta pill" onClick={() => setOpen(false)}>
          {t("contact")} <Icon name="diagonal" size={16} />
        </Link>
      </div>
    </header>
  );
}
