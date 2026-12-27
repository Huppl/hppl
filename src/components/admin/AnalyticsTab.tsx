"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertIcon,
  ChartIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/admin/AdminIcons";
import type { ToastTone } from "@/components/admin/AdminToast";
import { useLang } from "@/lib/i18n";
import { useProjects } from "@/lib/projects-store";
import { sbGetAccessToken } from "@/lib/supabase";
import type {
  AnalyticsDailyPoint,
  AnalyticsEventType,
  AnalyticsRange,
  AnalyticsReport,
} from "@/lib/types";

const RANGES: { value: AnalyticsRange; labelKey: string }[] = [
  { value: "7d", labelKey: "admin_stats_7d" },
  { value: "30d", labelKey: "admin_stats_30d" },
  { value: "90d", labelKey: "admin_stats_90d" },
  { value: "all", labelKey: "admin_stats_all" },
];

function formatShortDate(isoDay: string, lang: "ru" | "en"): string {
  try {
    const d = new Date(`${isoDay}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return isoDay;
    return d.toLocaleDateString(lang === "en" ? "en-US" : "ru-RU", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  } catch {
    return isoDay;
  }
}

function formatEventTime(iso: string, lang: "ru" | "en"): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(lang === "en" ? "en-US" : "ru-RU", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function DailyTrafficChart({
  series,
  lang,
  t,
}: {
  series: AnalyticsDailyPoint[];
  lang: "ru" | "en";
  t: (k: string) => string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 210;
  const padTop = 18;
  const padRight = 14;
  const padBottom = 30;
  const padLeft = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = useMemo(() => {
    let peak = 0;
    for (const p of series) {
      if (p.pageviews > peak) peak = p.pageviews;
      if (p.uniqueVisitors > peak) peak = p.uniqueVisitors;
    }
    return Math.max(peak, 4);
  }, [series]);

  const count = Math.max(series.length, 1);
  const slotW = plotW / count;
  const barW = Math.max(3, Math.min(20, slotW * 0.56));

  const yPos = (val: number) => padTop + plotH - (val / maxVal) * plotH;
  const xCenter = (idx: number) => padLeft + idx * slotW + slotW / 2;

  const uniqueLinePath = useMemo(() => {
    if (series.length === 0) return "";
    return series
      .map((pt, i) => `${i === 0 ? "M" : "L"}${xCenter(i).toFixed(1)},${yPos(pt.uniqueVisitors).toFixed(1)}`)
      .join(" ");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, maxVal]);

  const yTicks = [0, Math.round(maxVal / 2), maxVal];
  const xTickIndices = useMemo(() => {
    if (series.length <= 7) return series.map((_, i) => i);
    const step = Math.max(1, Math.floor((series.length - 1) / 5));
    const indices: number[] = [];
    for (let i = 0; i < series.length; i += step) indices.push(i);
    if (indices[indices.length - 1] !== series.length - 1) {
      indices.push(series.length - 1);
    }
    return indices;
  }, [series]);

  const activePoint = hoverIdx !== null ? series[hoverIdx] ?? null : null;

  return (
    <div className="studio-chart-wrap">
      <div className="studio-chart-meta">
        <div className="studio-chart-legend">
          <span className="studio-legend-item">
            <span className="studio-legend-swatch studio-legend-swatch--views" aria-hidden="true" />
            <span>{t("admin_stats_pageviews")}</span>
          </span>
          <span className="studio-legend-item">
            <span className="studio-legend-swatch studio-legend-swatch--uniques" aria-hidden="true" />
            <span>{t("admin_stats_uniques")}</span>
          </span>
        </div>

        <div className="studio-chart-readout tabular-nums" aria-live="polite">
          {activePoint ? (
            <>
              <span className="studio-chart-readout-date">
                {formatShortDate(activePoint.date, lang)}
              </span>
              <span>
                {t("admin_stats_pageviews")}: <strong>{activePoint.pageviews}</strong>
              </span>
              <span>
                {t("admin_stats_uniques")}: <strong>{activePoint.uniqueVisitors}</strong>
              </span>
              <span>
                {t("admin_stats_clicks")}: <strong>{activePoint.clicks}</strong>
              </span>
            </>
          ) : (
            <span className="studio-muted">{t("admin_stats_admin_excluded")}</span>
          )}
        </div>
      </div>

      <svg
        className="studio-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t("admin_stats_chart_title")}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal hairlines + Y labels */}
        {yTicks.map((tick, idx) => {
          const y = yPos(tick);
          return (
            <g key={`y-${idx}-${tick}`}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="studio-chart-gridline"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="studio-chart-axis tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Bars (pageviews) + interactive hit columns */}
        {series.map((pt, i) => {
          const cx = xCenter(i);
          const barH = Math.max(pt.pageviews > 0 ? 2 : 0, (pt.pageviews / maxVal) * plotH);
          const barY = padTop + plotH - barH;
          const isActive = hoverIdx === i;

          return (
            <g
              key={pt.date}
              onMouseEnter={() => setHoverIdx(i)}
              onFocus={() => setHoverIdx(i)}
              onBlur={() => setHoverIdx(null)}
              tabIndex={0}
              className="studio-chart-col"
            >
              <rect
                x={padLeft + i * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                className={`studio-chart-hit${isActive ? " is-active" : ""}`}
              />
              {barH > 0 ? (
                <rect
                  x={cx - barW / 2}
                  y={barY}
                  width={barW}
                  height={barH}
                  className={`studio-chart-bar${isActive ? " is-active" : ""}`}
                />
              ) : null}
            </g>
          );
        })}

        {/* Line (unique visitors) */}
        {uniqueLinePath ? (
          <path d={uniqueLinePath} className="studio-chart-line" />
        ) : null}

        {/* Active hover dot */}
        {activePoint && hoverIdx !== null ? (
          <circle
            cx={xCenter(hoverIdx)}
            cy={yPos(activePoint.uniqueVisitors)}
            r={3.5}
            className="studio-chart-dot"
          />
        ) : null}

        {/* X axis labels */}
        {xTickIndices.map((idx) => {
          const pt = series[idx];
          if (!pt) return null;
          return (
            <text
              key={`x-${pt.date}`}
              x={xCenter(idx)}
              y={height - 8}
              textAnchor="middle"
              className="studio-chart-axis tabular-nums"
            >
              {formatShortDate(pt.date, lang)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function AnalyticsTab({
  onToast,
}: {
  onToast: (tone: ToastTone, message: string) => void;
}) {
  const { lang, t } = useLang();
  const { projects } = useProjects();
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const rangeSegRef = useRef<HTMLDivElement>(null);
  const rangeBtnRefs = useRef<Partial<Record<AnalyticsRange, HTMLButtonElement | null>>>({});

  const projectTitles = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of projects) map.set(p.id, p.title || `#${p.id}`);
    return map;
  }, [projects]);

  useEffect(() => {
    const container = rangeSegRef.current;
    const activeBtn = rangeBtnRefs.current[range];
    if (!container || !activeBtn) return;

    const measure = () => {
      container.style.setProperty("--ui-seg-x", `${activeBtn.offsetLeft}px`);
      container.style.setProperty("--ui-seg-w", `${activeBtn.offsetWidth}px`);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(activeBtn);
    return () => ro.disconnect();
  }, [range]);

  const loadAnalytics = useCallback(async (targetRange: AnalyticsRange) => {
    setLoading(true);
    setError(null);
    const token = await sbGetAccessToken();

    try {
      const res = await fetch(`/api/admin/analytics?range=${targetRange}`, {
        method: "GET",
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        let msg = `${tRef.current("admin_stats_error")} (HTTP ${res.status})`;
        try {
          const body = (await res.json()) as { error?: string };
          if (body.error) msg = body.error;
        } catch {
          // keep fallback
        }
        setError(msg);
        return;
      }

      const data = (await res.json()) as AnalyticsReport;
      setReport(data);
    } catch {
      setError(tRef.current("admin_stats_error"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(range);
  }, [range, loadAnalytics]);

  async function handleResetStats() {
    if (resetting) return;
    setResetting(true);
    const token = await sbGetAccessToken();

    try {
      const res = await fetch("/api/admin/analytics", {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        onToast("error", t("admin_stats_error"));
      } else {
        setConfirmReset(false);
        onToast("success", t("admin_stats_reset_done"));
        await loadAnalytics(range);
      }
    } catch {
      onToast("error", t("admin_stats_error"));
    } finally {
      setResetting(false);
    }
  }

  function eventLabel(type: AnalyticsEventType): string {
    return t(`admin_evt_${type}`);
  }

  function formatSource(source: string): string {
    if (source === "direct") return t("admin_stats_direct");
    if (source.startsWith("utm:")) return `UTM · ${source.slice(4)}`;
    return source;
  }

  const summary = report?.summary ?? {
    pageviews: 0,
    uniqueVisitors: 0,
    projectViews: 0,
    linkClicks: 0,
    emailCopies: 0,
    clickThroughRate: 0,
  };

  const devices = report?.devices ?? { desktop: 0, mobile: 0, tablet: 0 };
  const totalDevices = devices.desktop + devices.mobile + devices.tablet;
  const deviceRows = [
    { key: "desktop" as const, label: t("admin_stats_desktop"), count: devices.desktop },
    { key: "mobile" as const, label: t("admin_stats_mobile"), count: devices.mobile },
    { key: "tablet" as const, label: t("admin_stats_tablet"), count: devices.tablet },
  ];

  const hasData =
    summary.pageviews > 0 || summary.projectViews > 0 || summary.linkClicks > 0;

  return (
    <div className="studio-section-stack">
      {/* Header & Period Switcher */}
      <div className="studio-section-head studio-section-head--wrap">
        <div className="studio-inline-flex">
          <ChartIcon />
          <h2 className="studio-card-title">{t("admin_analytics")}</h2>
        </div>

        <div className="studio-stats-controls">
          <div
            ref={rangeSegRef}
            className="ui-segmented"
            role="group"
            aria-label={t("admin_analytics")}
          >
            <span className="ui-segmented__indicator" aria-hidden="true" />
            {RANGES.map((opt) => (
              <button
                key={opt.value}
                ref={(el) => {
                  rangeBtnRefs.current[opt.value] = el;
                }}
                type="button"
                className="studio-seg-btn ui-focus"
                aria-pressed={range === opt.value}
                onClick={() => setRange(opt.value)}
              >
                {t(opt.labelKey)}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={loading}
            onClick={() => void loadAnalytics(range)}
          >
            <RefreshIcon />
            <span>{t("admin_stats_refresh")}</span>
          </button>

          {confirmReset ? (
            <div className="studio-confirm-inline">
              <button
                type="button"
                className="studio-btn studio-btn--danger-solid studio-btn--xs ui-press ui-focus"
                disabled={resetting}
                onClick={() => void handleResetStats()}
              >
                {t("admin_confirm_delete")}
              </button>
              <button
                type="button"
                className="studio-btn studio-btn--ghost studio-btn--xs ui-press ui-press--on-dark ui-focus"
                onClick={() => setConfirmReset(false)}
              >
                {t("admin_cancel")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="studio-icon-btn studio-icon-btn--sm studio-icon-btn--danger ui-press ui-press--on-dark ui-focus"
              aria-label={t("admin_stats_reset")}
              title={t("admin_stats_reset")}
              onClick={() => setConfirmReset(true)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="studio-alert studio-alert--error" role="alert">
          <AlertIcon />
          <span>{error}</span>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--xs ui-press ui-press--on-dark ui-focus"
            onClick={() => void loadAnalytics(range)}
          >
            {t("admin_stats_refresh")}
          </button>
        </div>
      ) : null}

      {/* KPI Strip — hairline separated, zero bloat */}
      <section className="studio-kpi-strip" aria-busy={loading && !report}>
        <div className="studio-kpi-cell">
          <span className="studio-label">{t("admin_stats_pageviews")}</span>
          <span className="studio-kpi-value tabular-nums">{summary.pageviews}</span>
        </div>
        <div className="studio-kpi-cell">
          <span className="studio-label">{t("admin_stats_uniques")}</span>
          <span className="studio-kpi-value tabular-nums">{summary.uniqueVisitors}</span>
        </div>
        <div className="studio-kpi-cell">
          <span className="studio-label">{t("admin_stats_project_views")}</span>
          <span className="studio-kpi-value tabular-nums">{summary.projectViews}</span>
        </div>
        <div className="studio-kpi-cell">
          <span className="studio-label">{t("admin_stats_clicks")}</span>
          <div className="studio-kpi-val-row">
            <span className="studio-kpi-value studio-kpi-value--accent tabular-nums">
              {summary.linkClicks}
            </span>
            <span className="studio-kpi-sub tabular-nums">
              {summary.clickThroughRate}% {t("admin_stats_ctr")}
            </span>
          </div>
          {summary.emailCopies > 0 ? (
            <span className="studio-muted tabular-nums">
              {summary.emailCopies} {t("admin_stats_email_copies")}
            </span>
          ) : null}
        </div>
      </section>

      {/* Daily Traffic Chart */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h3 className="studio-section-label">{t("admin_stats_chart_title")}</h3>
        </div>
        {loading && !report ? (
          <div className="studio-skeleton-list" aria-busy="true">
            <div className="studio-skeleton-line" />
            <div className="studio-skeleton-line" />
            <div className="studio-skeleton-line" />
          </div>
        ) : (
          <DailyTrafficChart series={report?.dailySeries ?? []} lang={lang} t={t} />
        )}
      </section>

      {!loading && !hasData ? (
        <div className="studio-card studio-stats-empty-box">
          <p className="studio-stats-empty-title">{t("admin_stats_empty")}</p>
          <p className="studio-muted">{t("admin_stats_empty_hint")}</p>
        </div>
      ) : null}

      {/* Two-Column Breakdown: Sources + Link Clicks */}
      <div className="studio-stats-grid">
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-section-label">{t("admin_stats_sources")}</h3>
          </div>
          {report && report.sources.length > 0 ? (
            <ul className="studio-bar-list">
              {report.sources.map((src) => (
                <li key={src.source} className="studio-bar-row">
                  <div className="studio-bar-row-head">
                    <span className="studio-bar-label">{formatSource(src.source)}</span>
                    <span className="studio-bar-nums tabular-nums">
                      <strong>{src.visits}</strong>
                      <span className="studio-muted">{src.share}%</span>
                    </span>
                  </div>
                  <div className="studio-bar-track" aria-hidden="true">
                    <div
                      className="studio-bar-fill"
                      style={{ width: `${Math.max(src.share, 2)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="studio-muted">{t("admin_stats_empty")}</p>
          )}
        </section>

        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-section-label">{t("admin_stats_clicks_title")}</h3>
          </div>
          {report && report.linkClicks.length > 0 ? (
            <ul className="studio-bar-list">
              {report.linkClicks.map((item) => {
                const maxClicks = report.linkClicks[0]?.clicks || 1;
                const pct = Math.round((item.clicks / maxClicks) * 100);
                return (
                  <li
                    key={`${item.eventType}-${item.label}-${item.url}`}
                    className="studio-bar-row"
                  >
                    <div className="studio-bar-row-head">
                      <div className="studio-click-label-group">
                        <span className="studio-tag-static">
                          {eventLabel(item.eventType)}
                        </span>
                        <span className="studio-bar-label">{item.label}</span>
                      </div>
                      <span className="studio-bar-nums tabular-nums">
                        <strong>{item.clicks}</strong>
                      </span>
                    </div>
                    {item.url ? (
                      <span className="studio-click-url studio-mono">{item.url}</span>
                    ) : null}
                    <div className="studio-bar-track" aria-hidden="true">
                      <div
                        className="studio-bar-fill studio-bar-fill--accent"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="studio-muted">{t("admin_stats_empty")}</p>
          )}
        </section>
      </div>

      {/* Two-Column Breakdown: Top Projects + Top Pages & Devices */}
      <div className="studio-stats-grid">
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-section-label">{t("admin_stats_top_projects")}</h3>
          </div>
          {report && report.topProjects.length > 0 ? (
            <ul className="studio-bar-list">
              {report.topProjects.map((proj) => {
                const maxViews = Math.max(report.topProjects[0]?.views || 1, 1);
                const pct = Math.round((proj.views / maxViews) * 100);
                const title = projectTitles.get(proj.projectId) ?? `#${proj.projectId}`;
                return (
                  <li key={proj.projectId} className="studio-bar-row">
                    <div className="studio-bar-row-head">
                      <span className="studio-bar-label">{title}</span>
                      <span className="studio-bar-nums tabular-nums">
                        <strong>{proj.views}</strong>
                        {proj.externalClicks > 0 ? (
                          <span className="studio-bar-click-pill">
                            ↗ {proj.externalClicks}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="studio-bar-track" aria-hidden="true">
                      <div
                        className="studio-bar-fill"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="studio-muted">{t("admin_stats_empty")}</p>
          )}
        </section>

        <div className="studio-section-stack studio-section-stack--tight">
          <section className="studio-card">
            <div className="studio-card-head">
              <h3 className="studio-section-label">{t("admin_stats_devices")}</h3>
            </div>
            {totalDevices > 0 ? (
              <>
                <div className="studio-device-bar" aria-hidden="true">
                  {deviceRows.map((d) =>
                    d.count > 0 ? (
                      <span
                        key={d.key}
                        className={`studio-device-seg studio-device-seg--${d.key}`}
                        style={{ width: `${(d.count / totalDevices) * 100}%` }}
                      />
                    ) : null,
                  )}
                </div>
                <div className="studio-device-legend">
                  {deviceRows.map((d) => {
                    const pct = Math.round((d.count / totalDevices) * 100);
                    return (
                      <div key={d.key} className="studio-device-item">
                        <span
                          className={`studio-legend-swatch studio-device-seg--${d.key}`}
                          aria-hidden="true"
                        />
                        <span>{d.label}</span>
                        <span className="tabular-nums">
                          <strong>{d.count}</strong> ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="studio-muted">{t("admin_stats_empty")}</p>
            )}
          </section>

          <section className="studio-card">
            <div className="studio-card-head">
              <h3 className="studio-section-label">{t("admin_stats_top_pages")}</h3>
            </div>
            {report && report.topPages.length > 0 ? (
              <ul className="studio-bar-list">
                {report.topPages.slice(0, 6).map((pg) => (
                  <li key={pg.path} className="studio-bar-row">
                    <div className="studio-bar-row-head">
                      <span className="studio-mono studio-bar-label">{pg.path}</span>
                      <span className="studio-bar-nums tabular-nums">
                        <strong>{pg.views}</strong>
                        <span className="studio-muted">({pg.uniqueVisitors})</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="studio-muted">{t("admin_stats_empty")}</p>
            )}
          </section>
        </div>
      </div>

      {/* Recent Activity Log */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h3 className="studio-section-label">{t("admin_stats_recent")}</h3>
        </div>
        {report && report.recentEvents.length > 0 ? (
          <div className="studio-table-wrap">
            <table className="studio-table studio-events-table">
              <tbody>
                {report.recentEvents.map((ev) => {
                  const target =
                    ev.targetLabel ||
                    (ev.projectId ? projectTitles.get(ev.projectId) ?? ev.path : ev.path);
                  const src = ev.utmSource
                    ? `UTM · ${ev.utmSource}`
                    : formatSource(ev.referrerHost);
                  return (
                    <tr key={ev.id}>
                      <td className="studio-mono tabular-nums studio-event-time">
                        {formatEventTime(ev.createdAt, lang)}
                      </td>
                      <td>
                        <span
                          className={`studio-tag-static${
                            ev.eventType === "contact_click" ||
                            ev.eventType === "project_external_click" ||
                            ev.eventType === "email_copy"
                              ? " studio-tag-static--accent"
                              : ""
                          }`}
                        >
                          {eventLabel(ev.eventType)}
                        </span>
                      </td>
                      <td className="studio-event-target">{target}</td>
                      <td className="studio-muted">{src}</td>
                      <td className="studio-muted">{t(`admin_stats_${ev.deviceType}`)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="studio-muted">{t("admin_stats_empty")}</p>
        )}
      </section>
    </div>
  );
}
