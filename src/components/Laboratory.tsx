"use client";

import { useLang } from "@/lib/i18n";
import { pickLocalized } from "@/lib/site-content";
import { useSiteContent } from "@/lib/site-store";
import { fixWidows } from "@/lib/typograf";
import type { CategoryValue } from "@/lib/types";

export function Laboratory() {
  const { lang, t } = useLang();
  const { siteContent } = useSiteContent();

  const heading = fixWidows(
    pickLocalized(siteContent.about.title, lang, t("laboratory_title")),
  );

  const facts = siteContent.about.facts
    .map((fact) => ({
      id: fact.id,
      label: pickLocalized(fact.label, lang, ""),
      value: pickLocalized(fact.value, lang, ""),
    }))
    .filter((fact) => Boolean(fact.label || fact.value));

  const paragraphs = pickLocalized(
    siteContent.about.bio,
    lang,
    t("laboratory_studying"),
  )
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const disciplinesHeading = fixWidows(
    pickLocalized(
      siteContent.disciplinesHeading,
      lang,
      t("about_disciplines"),
    ),
  );

  const visibleDisciplines = siteContent.disciplines
    .filter((d) => d.visible)
    .map((d) => ({
      id: d.id,
      filterCategory: d.filterCategory,
      label: pickLocalized(d.label, lang, d.filterCategory || ""),
    }))
    .filter((d) => Boolean(d.label));

  const handleSelectDiscipline = (cat: CategoryValue | "") => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("hpl:filter", { detail: cat || "all" }),
      );
    }
  };

  return (
    <>
      <hr className="rail-seam" />
      <section id="about" className="about-section">
        <div className="container">
          <div className="about-grid">
            <div className="about-left" data-reveal="fade-up">
              <h2 className="section-heading">{heading}</h2>

              {facts.length > 0 ? (
                <dl className="about-facts">
                  {facts.map((fact) => (
                    <div key={fact.id} className="about-fact-row">
                      <dt>{fixWidows(fact.label)}</dt>
                      <dd>{fixWidows(fact.value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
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

              {visibleDisciplines.length > 0 ? (
                <div className="about-disciplines">
                  <span className="about-disciplines-label">
                    {disciplinesHeading}
                  </span>
                  <div className="about-discipline-list fx-dim-siblings">
                    {visibleDisciplines.map((d) => (
                      <a
                        key={d.id}
                        href="#archive"
                        className="about-discipline-link ui-press ui-press--on-dark ui-focus"
                        onClick={() => handleSelectDiscipline(d.filterCategory)}
                      >
                        <span>{fixWidows(d.label)}</span>
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
