"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { loadProjects } from "@/lib/projects-store";
import type { Project } from "@/lib/types";
import { Hud } from "./Hud";
import { Icon } from "./Icon";
import { MediaPreview, isVideoUrl } from "./MediaPreview";

function Lightbox({
  images,
  initial,
  title,
  onClose,
}: {
  images: string[];
  initial: number;
  title: string;
  onClose: () => void;
}) {
  const { t } = useLang();
  const [index, setIndex] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<number | null>(null);
  const [ready, setReady] = useState("");
  const [failed, setFailed] = useState("");
  const source = images[index];
  const step = (delta: number) => setIndex((i) => (i + delta + images.length) % images.length);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog
      className="lightbox"
      ref={dialog}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLVideoElement) return;
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }}
      onTouchStart={(e) => {
        touch.current = e.touches.length === 1 ? e.touches[0].clientX : null;
      }}
      onTouchEnd={(e) => {
        if (touch.current === null || e.target instanceof HTMLVideoElement) return;
        const distance = touch.current - e.changedTouches[0].clientX;
        if (Math.abs(distance) > 55) step(Math.sign(distance));
        touch.current = null;
      }}
    >
      <button className="circle dismiss" onClick={onClose} aria-label={t("close")}>
        <Icon name="close" />
      </button>
      {ready !== source && failed !== source && (
        <span role="status" className="spinner" aria-label={t("project_title")} />
      )}
      {failed === source ? (
        <p role="alert">{t("unavailable")}</p>
      ) : isVideoUrl(source) ? (
        <video
          onLoadedData={() => setReady(source)}
          key={source}
          src={source}
          controls
          autoPlay
          loop
          muted
          playsInline
          onError={() => setFailed(source)}
        />
      ) : (
        <img
          onLoad={() => setReady(source)}
          key={source}
          src={source}
          alt={`${title} ${index + 1}`}
          onError={() => setFailed(source)}
        />
      )}
      <div className="lightbox-tools">
        {images.length > 1 && (
          <button className="circle prev" onClick={() => step(-1)} aria-label={t("previous")}>
            <Icon name="arrow" />
          </button>
        )}
        <span className="counter" aria-live="polite">
          {index + 1} / {images.length}
        </span>
        {images.length > 1 && (
          <button className="circle" onClick={() => step(1)} aria-label={t("next")}>
            <Icon name="arrow" />
          </button>
        )}
      </div>
    </dialog>
  );
}

export function ProjectDetail({ id }: { id: number }) {
  const { t } = useLang();
  const [catalog, setCatalog] = useState<Project[] | null>(null);
  const [stacked, setStacked] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    loadProjects().then((list) => {
      if (current) setCatalog(list);
    });
    return () => {
      current = false;
    };
  }, []);
  const index = catalog?.findIndex((p) => p.id === id) ?? -1;
  const project = catalog?.[index];
  const next = catalog && catalog.length > 1 ? catalog[(index + 1) % catalog.length] : null;
  const gallery = [
    ...new Set([
      ...(project?.image ? [project.image] : []),
      ...(project?.gallery ?? []).map((g) => g.url),
    ]),
  ];
  const title = project?.title || t("untitled");
  const tile = (url: string, i: number) => (
    <button
      className={`tile${i === 0 ? " lead" : ""}`}
      key={url}
      aria-label={`${t("open")} · ${title} ${i + 1}`}
      onClick={() => setSelected(i)}
    >
      <MediaPreview src={url} alt={`${title} ${i + 1}`} loading={i === 0 ? "eager" : "lazy"} />
      <span className="expand">
        <Icon name="expand" />
      </span>
    </button>
  );

  return (
    <>
      <Hud />
      <main className="wrap detail">
        <Link className="back prev" href="/#works">
          <Icon name="arrow" /> {t("works")}
        </Link>
        {!catalog ? (
          <p role="status" className="empty">
            {t("project_title")}
          </p>
        ) : !project ? (
          <div className="project-missing">
            <h1>{t("project_not_found")}</h1>
            <p>{t("project_not_found_desc")}</p>
          </div>
        ) : (
          <>
            <div className="project-intro">
              <div>
                <p className="eyebrow">
                  <span className="dot" />
                  {(project.tags?.length ? project.tags : [project.category])
                    .map((tag) => t(`filter_${tag}`))
                    .join(" / ")}
                </p>
                <h1 className="project-title">{title}</h1>
                <p className="meta">
                  {project.meta
                    ?.replace(/^\s*\/\//, "")
                    .split("//")
                    .map((s) => s.trim())
                    .join(" · ")}
                </p>
                {project.description && (
                  <div className="text-paragraphs">
                    {project.description
                      .split(/\n{2,}/)
                      .filter(Boolean)
                      .map((p, i) => (
                        <p key={i}>{p}</p>
                      ))}
                  </div>
                )}
                {project.external_url && /^https?:\/\//.test(project.external_url) && (
                  <a href={project.external_url} className="pill primary">
                    {t("visit")} <Icon name="diagonal" />
                  </a>
                )}
              </div>
              {gallery.length > 0 && tile(gallery[0], 0)}
            </div>
            {gallery.length > 1 && (
              <section className="section gallery">
                <div className="section-heading">
                  <h2>
                    {t("gallery_title")}
                    <sup>{gallery.length - 1}</sup>
                  </h2>
                  <div className="modes">
                    <button
                      aria-label={t("gallery_grid")}
                      aria-pressed={!stacked}
                      onClick={() => setStacked(false)}
                    >
                      <Icon name="grid" />
                    </button>
                    <button
                      aria-label={t("gallery_scroll")}
                      aria-pressed={stacked}
                      onClick={() => setStacked(true)}
                    >
                      <Icon name="list" />
                    </button>
                  </div>
                </div>
                <div className={stacked ? "stack" : "tiles"}>
                  {gallery.slice(1).map((img, i) => tile(img, i + 1))}
                </div>
              </section>
            )}
            {selected !== null && (
              <Lightbox
                images={gallery}
                initial={selected}
                title={title}
                onClose={() => setSelected(null)}
              />
            )}
            {next && (
              <Link className="next-project section" href={`/project/${next.id}`}>
                <span className="kicker">
                  {t("next_project")} <Icon name="arrow" />
                </span>
                <strong>{next.title || t("untitled")}</strong>
              </Link>
            )}
          </>
        )}
      </main>
    </>
  );
}
