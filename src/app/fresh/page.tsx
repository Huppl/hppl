"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useLang } from "@/lib/i18n";
import { useProjects, ProjectsProvider } from "@/lib/projects-store";
import { MediaPreview } from "@/components/MediaPreview";
import { Hud } from "@/components/Hud";
import { CardErrorBoundary } from "@/components/CardErrorBoundary";
import type { Project } from "@/lib/types";

interface FeedItem {
  url: string;
  uploadedAt: string;
  projectId: number;
  projectTitle: string;
}

function flattenGallery(projects: Project[]): FeedItem[] {
  const items: FeedItem[] = [];
  for (const p of projects) {
    if (!p.gallery?.length) continue;
    for (const g of p.gallery) {
      if (!g.url || !g.url.startsWith("http")) continue;
      items.push({
        url: g.url,
        uploadedAt: g.uploadedAt,
        projectId: p.id,
        projectTitle: p.title,
      });
    }
  }
  return items.sort(
    (a, b) => new Date(b.uploadedAt || "0").getTime() - new Date(a.uploadedAt || "0").getTime(),
  );
}

const PAGE_SIZE = 24;

function FreshContent() {
  const { t, lang } = useLang();
  const { projects, loaded } = useProjects();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const feed = flattenGallery(projects);
  const date = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric" });

  return (
    <>
      <Hud />
      <main className="wrap fresh-page">
        <h1>
          {t("fresh")}
          <sup>{loaded && feed.length}</sup>
        </h1>
        <div className="fresh-feed" aria-busy={!loaded}>
          {!loaded && [1, 2, 3].map((i) => <div className="loading-tile" key={i} />)}
          {feed.slice(0, limit).map(({ url, projectId, projectTitle, uploadedAt }, i) => (
            <CardErrorBoundary key={i} fallback={<p>{t("unavailable")}</p>}>
              <Link href={`/project/${projectId}`} className="work-card" prefetch={false}>
                <div className="cover">
                  <MediaPreview src={url} alt="" />
                  <span className="open-project">
                    <Icon name="diagonal" size={26} />
                  </span>
                </div>
                <div className="caption">
                  <h2>{projectTitle || t("untitled")}</h2>
                  {Number.isFinite(Date.parse(uploadedAt)) && (
                    <p>{date.format(new Date(uploadedAt))}</p>
                  )}
                </div>
                <Icon name="diagonal" />
              </Link>
            </CardErrorBoundary>
          ))}
        </div>
        {loaded && !feed.length && <p className="empty">{t("fresh_empty")}</p>}
        {limit < feed.length && (
          <button className="pill more" onClick={() => setLimit(limit + PAGE_SIZE)}>
            {t("more")} <Icon name="down" />
          </button>
        )}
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
