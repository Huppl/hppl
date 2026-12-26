"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { useProjects } from "@/lib/projects-store";
import { CATEGORIES } from "@/data/site";
import { MediaPreview } from "./MediaPreview";
import { Icon } from "./Icon";
import type { CategoryValue } from "@/lib/types";

export function Works() {
  const { t } = useLang();
  const { projects, loaded } = useProjects();
  const [filter, setFilter] = useState<CategoryValue | "all">("all");
  const [list, setList] = useState(false);
  const works = useRef<HTMLElement>(null);
  useEffect(() => {
    // These deep links start below a grid whose height is unknown until load.
    if (loaded && ["#about", "#contact"].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    }
  }, [loaded]);
  function choose(value: CategoryValue | "all") {
    if (value === filter) return;
    if (works.current && works.current.getBoundingClientRect().top < 0) {
      works.current.scrollIntoView({ behavior: "instant" });
    }
    setFilter(value);
  }
  const results = projects.filter(
    (p) => filter === "all" || (p.tags?.length ? p.tags : [p.category]).includes(filter),
  );
  const filters = [{ value: "all" as const, i18nKey: "filter_all" }, ...CATEGORIES];

  return (
    <section ref={works} id="works" className="section wrap">
      <div className="section-heading">
        <h2>
          {t("works")}
          <sup aria-live="polite">{loaded && results.length}</sup>
        </h2>
        <div className="modes">
          {[false, true].map((mode) => (
            <button
              key={String(mode)}
              aria-label={t(mode ? "list" : "gallery_grid")}
              aria-pressed={list === mode}
              onClick={() => setList(mode)}
            >
              <Icon name={mode ? "list" : "grid"} size={21} />
            </button>
          ))}
        </div>
      </div>
      <div className="filter-bar">
        {filters.map((f) => (
          <button
            className="filter-button"
            key={f.value}
            aria-pressed={filter === f.value}
            onClick={() => choose(f.value)}
          >
            {t(f.i18nKey)}
          </button>
        ))}
      </div>
      <div key={filter} aria-busy={!loaded} className={`work-board${list ? " rows" : ""}`}>
        {!loaded && [1, 2, 3].map((i) => <div className="loading-tile" key={i} />)}
        {results.map((p, i) => (
          <Link key={p.id} href={`/project/${p.id}`} className="work-card" prefetch={false}>
            <div className="cover">
              {p.image ? (
                <MediaPreview src={p.image} alt="" />
              ) : (
                <span className="empty-art">{String(i + 1).padStart(2, "0")}</span>
              )}
              <span className="open-project">
                <Icon name="diagonal" size={26} />
              </span>
              {p.is_pinned && (
                <span className="pin" title={t("pinned")}>
                  <Icon name="pin" size={16} />
                </span>
              )}
            </div>
            <div className="caption">
              <h3>{p.title || t("untitled")}</h3>
              <p>
                {p.meta
                  ?.replace(/^\s*\/\//, "")
                  .split("//")
                  .map((s) => s.trim())
                  .join(" · ")}
              </p>
            </div>
            <Icon name="diagonal" size={23} />
          </Link>
        ))}
      </div>
      {loaded && !results.length && (
        <div className="empty" role="status">
          <p>{t("no_results")}</p>
          <button className="pill" onClick={() => setFilter("all")}>
            {t("see_all")}
          </button>
        </div>
      )}
    </section>
  );
}
