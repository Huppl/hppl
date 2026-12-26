"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { fixWidows } from "@/lib/typograf";
import { sbFetchLaboratory } from "@/lib/supabase";
import { CATEGORIES, DEFAULT_LABORATORY } from "@/data/site";
import type { CategoryValue } from "@/lib/types";

export function Laboratory() {
  const { t } = useLang();
  const [content, setContent] = useState<string>(DEFAULT_LABORATORY);

  useEffect(() => {
    sbFetchLaboratory()
      .then((lab) => {
        if (lab.content) setContent(lab.content);
      })
      .catch((e) => console.error("Laboratory load failed:", e));
  }, []);

  const paragraphs = (content || t("laboratory_studying"))
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleSelectDiscipline = (cat: CategoryValue) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("hpl:filter", { detail: cat }));
    }
  };

  return (
    <>
      <hr className="rail-seam" />
      <section id="about" className="about-section">
        <div className="container">
          <div className="about-grid">
            <div className="about-left" data-reveal="fade-up">
              <h2 className="section-heading">{t("laboratory_title")}</h2>

              <dl className="about-facts">
                <div className="about-fact-row">
                  <dt>{t("about_practice_label")}</dt>
                  <dd>{t("about_practice_value")}</dd>
                </div>
                <div className="about-fact-row">
                  <dt>{t("about_location_label")}</dt>
                  <dd>{t("about_location_value")}</dd>
                </div>
                <div className="about-fact-row">
                  <dt>{t("about_base_label")}</dt>
                  <dd>{t("about_base_value")}</dd>
                </div>
              </dl>
            </div>

            <div
              className="about-right"
              data-reveal="fade-up"
              style={{ "--reveal-delay": "90ms" } as React.CSSProperties}
            >
              <div className="about-bio">
                {paragraphs.map((para, i) => (
                  <p key={i}>{fixWidows(para)}</p>
                ))}
              </div>

              <div className="about-disciplines">
                <span className="about-disciplines-label">
                  {t("about_disciplines")}
                </span>
                <div className="about-discipline-list fx-dim-siblings">
                  {CATEGORIES.map((cat) => (
                    <a
                      key={cat.value}
                      href="#archive"
                      className="about-discipline-link ui-press ui-press--on-dark ui-focus"
                      onClick={() => handleSelectDiscipline(cat.value)}
                    >
                      <span>{t(cat.i18nKey)}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
