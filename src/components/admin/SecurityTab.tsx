"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  LogOutIcon,
  RefreshIcon,
  ShieldIcon,
} from "@/components/admin/AdminIcons";
import type { ToastTone } from "@/components/admin/AdminToast";
import { useLang } from "@/lib/i18n";
import {
  sbGetAccessToken,
  sbListMfaFactors,
  sbSignOut,
} from "@/lib/supabase";
import type { AdminUserInfo, SecurityCheckReport } from "@/lib/types";

const INSPECTED_HEADERS = [
  "strict-transport-security",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "content-security-policy",
  "x-robots-tag",
  "x-powered-by",
] as const;

const RLS_SQL_SNIPPET = `-- Replace REPLACE_WITH_ADMIN_EMAIL before running in Supabase SQL Editor.
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laboratory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

-- Public read access
CREATE POLICY "public_read_projects" ON public.projects FOR SELECT USING (true);
CREATE POLICY "public_read_laboratory" ON public.laboratory FOR SELECT USING (true);
CREATE POLICY "public_read_contacts" ON public.contacts FOR SELECT USING (true);

-- Admin-only writes (repeat INSERT/UPDATE/DELETE for laboratory & contacts)
CREATE POLICY "admin_write_projects" ON public.projects
  FOR ALL TO authenticated
  USING (auth.jwt() ->> 'email' = 'REPLACE_WITH_ADMIN_EMAIL')
  WITH CHECK (auth.jwt() ->> 'email' = 'REPLACE_WITH_ADMIN_EMAIL');`;

const K8S_SECRET_SNIPPET = `kubectl create secret generic hppl-admin-secrets -n hppl \\
  --from-literal=ADMIN_ALLOWED_EMAIL=REPLACE_WITH_ADMIN_EMAIL \\
  --from-literal=ADMIN_COOKIE_SECRET="$(openssl rand -hex 32)" \\
  --dry-run=client -o yaml | kubectl apply -f -
kubectl rollout restart deploy/hppl -n hppl`;

interface HeaderRow {
  name: string;
  value: string | null;
}

function StatusBadge({
  status,
  t,
}: {
  status: "pass" | "warn" | "fail";
  t: (k: string) => string;
}) {
  const Icon =
    status === "pass" ? CheckIcon : status === "warn" ? AlertIcon : CloseIcon;
  const label =
    status === "pass"
      ? t("admin_sec_pass")
      : status === "warn"
        ? t("admin_sec_warn")
        : t("admin_sec_fail");

  return (
    <span className={`studio-status-tag studio-status-tag--${status}`}>
      <Icon />
      <span>{label}</span>
    </span>
  );
}

export function SecurityTab({
  user,
  onSignedOut,
  onToast,
}: {
  user: AdminUserInfo;
  onSignedOut: () => void;
  onToast: (tone: ToastTone, message: string) => void;
}) {
  const { lang, t } = useLang();
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<SecurityCheckReport | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [mfa, setMfa] = useState<{ totpCount: number; supported: boolean } | null>(null);
  const [httpsActive, setHttpsActive] = useState<boolean | null>(null);
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [sqlOpen, setSqlOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [signingOut, setSigningOut] = useState<"local" | "global" | null>(null);

  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    setReportError(null);

    if (typeof window !== "undefined") {
      setHttpsActive(window.location.protocol === "https:");
    }

    const [token, mfaRes, headersRes] = await Promise.all([
      sbGetAccessToken(),
      sbListMfaFactors(),
      typeof window !== "undefined"
        ? fetch(`${window.location.origin}/admin`, {
            method: "HEAD",
            cache: "no-store",
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    setMfa(mfaRes);

    if (headersRes && headersRes.ok) {
      setHeaders(
        INSPECTED_HEADERS.map((name) => ({
          name,
          value: headersRes.headers.get(name),
        })),
      );
    } else {
      setHeaders(INSPECTED_HEADERS.map((name) => ({ name, value: null })));
    }

    try {
      const apiRes = await fetch("/api/admin/security-check", {
        method: "GET",
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!apiRes.ok) {
        let errText = `${tRef.current("admin_sec_error")} (HTTP ${apiRes.status})`;
        try {
          const body = (await apiRes.json()) as { error?: string };
          if (body.error) errText = body.error;
        } catch {
          // keep fallback
        }
        setReport(null);
        setReportError(errText);
      } else {
        const data = (await apiRes.json()) as SecurityCheckReport;
        setReport(data);
        setReportError(null);
      }
    } catch {
      setReport(null);
      setReportError(tRef.current("admin_sec_error"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  async function handleSignOut(scope: "local" | "global") {
    if (signingOut) return;
    setSigningOut(scope);
    const token = await sbGetAccessToken();
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {
      // proceed with local/global Supabase sign-out
    }
    await sbSignOut(scope);
    setSigningOut(null);
    onSignedOut();
  }

  async function handleCopySql() {
    try {
      await navigator.clipboard.writeText(RLS_SQL_SNIPPET);
      setCopiedSql(true);
      onToast("success", t("admin_export_copied"));
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      onToast("error", t("admin_sec_error"));
    }
  }

  const lastSignInDisplay =
    report?.user.lastSignInAt || user.lastSignInAt
      ? new Date(report?.user.lastSignInAt || user.lastSignInAt || "").toLocaleString()
      : "—";

  return (
    <div className="studio-tab-container">
      <div className="studio-section-bar">
        <div className="studio-section-bar-left">
          <h2 className="studio-card-title studio-inline-flex">
            <ShieldIcon />
            <span>{t("admin_security")}</span>
          </h2>
          {report?.checkedAt ? (
            <span className="studio-muted tabular-nums">
              {new Date(report.checkedAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>
        <div className="studio-section-bar-right">
          <button
            type="button"
            className="studio-btn studio-btn--ghost ui-press ui-press--on-dark ui-focus"
            disabled={loading}
            onClick={() => void runDiagnostics()}
          >
            <RefreshIcon />
            <span>{t("admin_sec_refresh")}</span>
          </button>
        </div>
      </div>

      {reportError ? (
        <div className="studio-banner-error" role="alert">
          <div className="studio-inline-flex">
            <AlertIcon />
            <span>{reportError}</span>
          </div>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            onClick={() => void runDiagnostics()}
          >
            {t("admin_sec_refresh")}
          </button>
        </div>
      ) : null}

      <div className="studio-sec-grid">
        {/* Session Card */}
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-section-label">{t("admin_sec_session")}</h3>
            <StatusBadge status={httpsActive ? "pass" : "warn"} t={t} />
          </div>

          <dl className="studio-dl">
            <div className="studio-dl-row">
              <dt>{t("admin_sec_email")}</dt>
              <dd>{report?.user.email || user.email}</dd>
            </div>
            <div className="studio-dl-row">
              <dt>{t("admin_sec_last_login")}</dt>
              <dd className="tabular-nums">{lastSignInDisplay}</dd>
            </div>
            <div className="studio-dl-row">
              <dt>{t("admin_sec_storage")}</dt>
              <dd>{t("admin_sec_storage_val")}</dd>
            </div>
            <div className="studio-dl-row">
              <dt>{t("admin_sec_autolock")}</dt>
              <dd>{t("admin_sec_autolock_val")}</dd>
            </div>
            <div className="studio-dl-row">
              <dt>{t("admin_sec_mfa")}</dt>
              <dd>
                {mfa && mfa.totpCount > 0 ? (
                  <span className="studio-inline-flex">
                    <StatusBadge status="pass" t={t} />
                    <span>
                      {t("admin_sec_mfa_on").replace("{n}", String(mfa.totpCount))}
                    </span>
                  </span>
                ) : (
                  <span className="studio-inline-flex">
                    <StatusBadge status="warn" t={t} />
                    <span>{t("admin_sec_mfa_off")}</span>
                  </span>
                )}
              </dd>
            </div>
          </dl>

          <div className="studio-action-bar">
            <button
              type="button"
              className="studio-btn studio-btn--ghost ui-press ui-press--on-dark ui-focus"
              disabled={signingOut !== null}
              onClick={() => void handleSignOut("local")}
            >
              <LogOutIcon />
              <span>{t("admin_sign_out")}</span>
            </button>
            <button
              type="button"
              className="studio-btn studio-btn--danger ui-press ui-press--on-dark ui-focus"
              disabled={signingOut !== null}
              onClick={() => void handleSignOut("global")}
            >
              <LogOutIcon />
              <span>{t("admin_sign_out_all")}</span>
            </button>
          </div>
        </section>

        {/* Supabase Connection Card */}
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-section-label">{t("admin_sec_supabase")}</h3>
            {report ? (
              <StatusBadge
                status={report.supabase.connected ? "pass" : "fail"}
                t={t}
              />
            ) : loading ? (
              <span className="studio-muted">{t("admin_status_checking")}</span>
            ) : (
              <StatusBadge status="fail" t={t} />
            )}
          </div>

          <dl className="studio-dl">
            <div className="studio-dl-row">
              <dt>{t("admin_sec_projects_count")}</dt>
              <dd className="tabular-nums">
                {report?.supabase.projectsCount ?? "—"}
              </dd>
            </div>
            <div className="studio-dl-row">
              <dt>{t("admin_sec_lab_row")}</dt>
              <dd>
                {report ? (
                  <StatusBadge
                    status={report.supabase.laboratoryRowPresent ? "pass" : "warn"}
                    t={t}
                  />
                ) : (
                  "—"
                )}
                {report ? (
                  <span className="studio-dl-sub">
                    {report.supabase.laboratoryRowPresent
                      ? t("admin_sec_present")
                      : t("admin_sec_missing")}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="studio-dl-row">
              <dt>{t("admin_sec_contacts_count")}</dt>
              <dd className="tabular-nums">
                {report?.supabase.contactsCount ?? "—"}
              </dd>
            </div>
            <div className="studio-dl-row">
              <dt>{lang === "ru" ? "Список ADMIN_EMAIL" : "ADMIN_EMAIL allowlist"}</dt>
              <dd>
                {report ? (
                  <StatusBadge
                    status={
                      report.server.adminEmailAllowlistConfigured ? "pass" : "warn"
                    }
                    t={t}
                  />
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Security Checks List */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h3 className="studio-section-label">{t("admin_sec_checks")}</h3>
        </div>

        {loading && !report ? (
          <div className="studio-skeleton-list" aria-busy="true">
            <div className="studio-skeleton-line" />
            <div className="studio-skeleton-line" />
            <div className="studio-skeleton-line" />
          </div>
        ) : report?.checks && report.checks.length > 0 ? (
          <>
            <ul className="studio-check-list">
              {report.checks.map((chk) => (
                <li key={chk.id} className="studio-check-row">
                  <StatusBadge status={chk.status} t={t} />
                  <div className="studio-check-copy">
                    <span className="studio-check-label">{chk.label}</span>
                    <span className="studio-check-detail">{chk.detail}</span>
                  </div>
                </li>
              ))}
            </ul>
            {!report.server.adminEmailAllowlistConfigured ? (
              <div className="studio-k8s-hint">
                <p className="studio-check-label">{t("admin_sec_k8s_title")}</p>
                <p className="studio-muted">{t("admin_sec_k8s_hint")}</p>
                <pre className="studio-sql-code">
                  <code>{K8S_SECRET_SNIPPET}</code>
                </pre>
              </div>
            ) : null}
          </>
        ) : (
          <p className="studio-muted">{reportError || t("admin_sec_error")}</p>
        )}
      </section>

      {/* Live HTTP Headers */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h3 className="studio-section-label">{t("admin_sec_headers")}</h3>
        </div>

        <div className="studio-table-wrap">
          <table className="studio-table">
            <tbody>
              {headers.map((row) => {
                const isPoweredBy = row.name === "x-powered-by";
                const status: "pass" | "warn" = isPoweredBy
                  ? row.value
                    ? "warn"
                    : "pass"
                  : row.value
                    ? "pass"
                    : "warn";

                return (
                  <tr key={row.name}>
                    <td className="studio-mono">{row.name}</td>
                    <td>
                      <StatusBadge status={status} t={t} />
                    </td>
                    <td className="studio-mono studio-header-val">
                      {row.value || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collapsible Supabase RLS Checklist & SQL */}
      <section className="studio-display-panel">
        <button
          type="button"
          className="studio-display-trigger ui-press ui-press--on-dark ui-focus"
          aria-expanded={sqlOpen}
          onClick={() => setSqlOpen((prev) => !prev)}
        >
          <span>{t("admin_sec_rls_title")}</span>
          <span className={`studio-chevron${sqlOpen ? " is-open" : ""}`} aria-hidden="true">
            +
          </span>
        </button>

        <div className={`studio-accordion${sqlOpen ? " is-open" : ""}`}>
          <div className="studio-accordion-inner">
            <div className="studio-sql-wrap">
              <div className="studio-sql-head">
                <p className="studio-muted">{t("admin_sec_rls_hint")}</p>
                <button
                  type="button"
                  className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
                  onClick={() => void handleCopySql()}
                >
                  <span className="ui-swap" data-swapped={copiedSql ? "true" : undefined}>
                    <CopyIcon />
                    <CheckIcon />
                  </span>
                  <span>
                    {copiedSql ? t("admin_export_copied") : t("admin_sec_rls_copy")}
                  </span>
                </button>
              </div>
              <pre className="studio-sql-code">
                <code>{RLS_SQL_SNIPPET}</code>
              </pre>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
