"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { sanitizeExternalUrl } from "@/lib/security";
import { pickLocalized } from "@/lib/site-content";
import { useSiteContent } from "@/lib/site-store";
import { fixWidows } from "@/lib/typograf";

function stripMailto(url: string): string {
  return url.replace(/^mailto:/i, "").trim();
}

function formatDisplayHandle(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || trimmed === "#") return "";
  if (/^mailto:/i.test(trimmed)) return stripMailto(trimmed);
  if (/^tel:/i.test(trimmed)) return trimmed.replace(/^tel:/i, "").trim();
  return trimmed
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/\/$/, "");
}

export function Contact() {
  const { lang, t } = useLang();
  const { siteContent, contacts } = useSiteContent();
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const title = fixWidows(
    pickLocalized(siteContent.collaboration.title, lang, t("contact_title")),
  );
  const description = fixWidows(
    pickLocalized(
      siteContent.collaboration.description,
      lang,
      t("contact_desc"),
    ),
  );
  const availText = siteContent.collaboration.availabilityEnabled
    ? pickLocalized(siteContent.collaboration.availabilityText, lang, "")
    : "";

  const handleCopy = async (id: number, email: string) => {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = email;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
      } catch {
        // Ignore clipboard errors in restricted contexts.
      }
      document.body.removeChild(textarea);
    }

    setCopiedId(id);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <>
      <hr className="rail-seam" />
      <section id="contact" className="contact-section">
        <div className="container">
          <div className="contact-header" data-reveal="fade-up">
            <h2 className="section-heading">{title}</h2>
            <p className="contact-desc">{description}</p>
            {availText ? (
              <p className="contact-availability">
                <span className="status-dot" aria-hidden="true" />
                <span>{fixWidows(availText)}</span>
              </p>
            ) : null}
          </div>

          <div
            className="contact-list"
            data-reveal="fade-up"
            style={{ "--reveal-delay": "80ms" } as React.CSSProperties}
          >
            {contacts.map((c) => {
              const safeUrl = sanitizeExternalUrl(c.url, {
                allowMailto: true,
                allowTel: true,
              });
              if (!safeUrl) return null;
              const isMailto = /^mailto:/i.test(safeUrl);
              const external = /^https?:\/\//i.test(safeUrl);
              const handle = formatDisplayHandle(safeUrl);
              const label = (c.label || "").trim() || t("contact_fallback");
              const showRightHandle =
                handle && handle.toLowerCase() !== label.toLowerCase();
              const isCopied = copiedId === c.id;

              return (
                <div key={c.id} className="contact-row">
                  <a
                    className="contact-row-link ui-press ui-press--on-dark ui-press--surface ui-focus"
                    href={safeUrl}
                    target={external ? "_blank" : undefined}
                    rel={external ? "noopener noreferrer" : undefined}
                    onClick={() =>
                      trackAnalyticsEvent({
                        eventType: "contact_click",
                        targetLabel: label,
                        targetUrl: safeUrl,
                      })
                    }
                  >
                    <span className="contact-row-label">{fixWidows(label)}</span>
                    <span className="contact-row-right">
                      {showRightHandle ? <span>{handle}</span> : null}
                      <svg
                        className="icon-svg ui-icon-nudge"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M4.5 11.5L11.5 4.5M6 4.5H11.5V10"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="square"
                        />
                      </svg>
                    </span>
                  </a>

                  {isMailto ? (
                    <button
                      type="button"
                      className="contact-copy-btn ui-press ui-press--on-dark ui-focus"
                      data-copied={isCopied ? "true" : undefined}
                      aria-live="polite"
                      onClick={() => {
                        trackAnalyticsEvent({
                          eventType: "email_copy",
                          targetLabel: label,
                          targetUrl: safeUrl,
                        });
                        void handleCopy(c.id, stripMailto(safeUrl));
                      }}
                    >
                      <span
                        className="ui-swap"
                        data-swapped={isCopied ? "" : undefined}
                        aria-hidden="true"
                      >
                        <svg
                          className="icon-svg"
                          viewBox="0 0 16 16"
                          fill="none"
                        >
                          <rect
                            x="5.5"
                            y="5.5"
                            width="7"
                            height="7"
                            stroke="currentColor"
                            strokeWidth="1.25"
                          />
                          <path
                            d="M10.5 5.5V3.5H3.5V10.5H5.5"
                            stroke="currentColor"
                            strokeWidth="1.25"
                          />
                        </svg>
                        <svg
                          className="icon-svg"
                          viewBox="0 0 16 16"
                          fill="none"
                        >
                          <path
                            d="M3 8.5L6.5 12L13 4.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="square"
                          />
                        </svg>
                      </span>
                      <span>{isCopied ? t("copied") : t("copy_email")}</span>
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          <footer
            className="site-footer"
            data-reveal="fade-up"
            style={{ "--reveal-delay": "120ms" } as React.CSSProperties}
          >
            <div className="footer-identity">
              <span className="tabular-nums">© 2026 HPL</span>
              <span>{t("hero_name")}</span>
            </div>

            <nav className="footer-nav" aria-label="Footer">
              <a href="/#works" className="footer-link ui-link ui-focus">
                {t("works")}
              </a>
              <Link href="/fresh" className="footer-link ui-link ui-focus">
                {t("fresh")}
              </Link>
              <a href="/#about" className="footer-link ui-link ui-focus">
                {t("laboratory")}
              </a>
            </nav>
          </footer>
        </div>
      </section>
    </>
  );
}
