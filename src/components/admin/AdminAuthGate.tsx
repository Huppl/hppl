"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertIcon,
  ArrowLeftIcon,
  EyeIcon,
  EyeOffIcon,
  ShieldIcon,
} from "@/components/admin/AdminIcons";
import { useLang } from "@/lib/i18n";
import { sbSetSessionTokens } from "@/lib/supabase";
import type { AdminUserInfo } from "@/lib/types";

interface LoginApiResponse {
  access_token?: string;
  refresh_token?: string;
  user?: AdminUserInfo;
  error?: string;
  retryAfterSeconds?: number;
}

export function AdminAuthGate({
  onAuthenticated,
}: {
  onAuthenticated: (user: AdminUserInfo) => void;
}) {
  const { t } = useLang();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSeconds]);

  const rateLimited = lockSeconds > 0;
  const formattedMin = String(Math.floor(lockSeconds / 60)).padStart(2, "0");
  const formattedSec = String(lockSeconds % 60).padStart(2, "0");
  const rateLimitMessage = t("admin_auth_rate_limited")
    .replace("{m}", formattedMin)
    .replace("{s}", formattedSec);

  function triggerError(msg: string) {
    setError(msg);
    setShakeSeq((n) => n + 1);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || rateLimited) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      triggerError(t("admin_auth_error"));
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      let data: LoginApiResponse = {};
      try {
        data = (await response.json()) as LoginApiResponse;
      } catch {
        data = {};
      }

      if (response.status === 429) {
        const headerRetry = Number(response.headers.get("Retry-After") ?? "0");
        const seconds = Math.max(
          1,
          Math.ceil(data.retryAfterSeconds ?? (headerRetry > 0 ? headerRetry : 60)),
        );
        setLockSeconds(seconds);
        setShakeSeq((n) => n + 1);
        return;
      }

      if (!response.ok || !data.access_token || !data.refresh_token) {
        triggerError(data.error || t("admin_auth_error"));
        return;
      }

      const sessionRes = await sbSetSessionTokens(
        data.access_token,
        data.refresh_token,
      );

      if (!sessionRes.ok || !sessionRes.data) {
        triggerError(sessionRes.error || t("admin_auth_error"));
        return;
      }

      setPassword("");
      setError(null);
      onAuthenticated(data.user ?? sessionRes.data);
    } catch {
      triggerError(t("admin_auth_error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="studio-auth-shell">
      <div
        key={shakeSeq > 0 ? `shake-${shakeSeq}` : "idle"}
        className={`studio-auth-card${shakeSeq > 0 ? " ui-shake" : ""}`}
      >
        <span className="studio-vf-tick studio-vf-tick--tl" aria-hidden="true" />
        <span className="studio-vf-tick studio-vf-tick--tr" aria-hidden="true" />
        <span className="studio-vf-tick studio-vf-tick--bl" aria-hidden="true" />
        <span className="studio-vf-tick studio-vf-tick--br" aria-hidden="true" />

        <div className="studio-auth-head">
          <div className="studio-auth-mark">
            <ShieldIcon />
            <span className="status-dot" aria-hidden="true" />
          </div>
          <h1 className="studio-auth-title">{t("admin_auth_title")}</h1>
        </div>

        <form className="studio-auth-form" onSubmit={handleSubmit} noValidate>
          <div className="studio-field-group">
            <label htmlFor="studio-login-email" className="studio-label">
              {t("admin_auth_email")}
            </label>
            <input
              id="studio-login-email"
              className="studio-input ui-field"
              type="email"
              name="email"
              autoComplete="username"
              placeholder={t("admin_auth_email_placeholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy || rateLimited}
              required
            />
          </div>

          <div className="studio-field-group">
            <label htmlFor="studio-login-password" className="studio-label">
              {t("admin_auth_prompt")}
            </label>
            <div className="studio-password-wrap">
              <input
                id="studio-login-password"
                className="studio-input studio-input--pw ui-field"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder={t("admin_auth_password_placeholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy || rateLimited}
                required
              />
              <button
                type="button"
                className="studio-pw-toggle ui-press ui-press--on-dark ui-focus"
                aria-label={
                  showPassword ? t("admin_auth_hide_pw") : t("admin_auth_show_pw")
                }
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={busy}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </div>

          {rateLimited ? (
            <div className="studio-alert studio-alert--error" role="alert">
              <AlertIcon />
              <span className="tabular-nums">{rateLimitMessage}</span>
            </div>
          ) : error ? (
            <div className="studio-alert studio-alert--error" role="alert">
              <AlertIcon />
              <span>{error}</span>
            </div>
          ) : null}

          <button
            type="submit"
            className="studio-btn studio-btn--primary studio-auth-submit ui-press ui-focus ui-btn-state"
            data-state={busy ? "pending" : "idle"}
            disabled={busy || rateLimited}
          >
            <span className="ui-state-label">{t("admin_auth_btn")}</span>
            <span className="ui-state-pending studio-inline-flex">
              <span className="ui-spinner" aria-hidden="true" />
              <span>{t("admin_auth_signing_in")}</span>
            </span>
          </button>
        </form>

        <div className="studio-auth-footer">
          <Link href="/" className="studio-back-link ui-link ui-focus">
            <ArrowLeftIcon />
            <span>{t("admin_auth_back")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
