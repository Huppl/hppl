"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AdminAuthGate } from "@/components/admin/AdminAuthGate";
import {
  AlertIcon,
  ChartIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  ExternalIcon,
  LogOutIcon,
  ShieldIcon,
} from "@/components/admin/AdminIcons";
import { AdminToast, type ToastMessage, type ToastTone } from "@/components/admin/AdminToast";
import { AboutDisciplinesTab } from "@/components/admin/AboutDisciplinesTab";
import { AnalyticsTab } from "@/components/admin/AnalyticsTab";
import { CollaborationTab } from "@/components/admin/CollaborationTab";
import { ProjectsWorkspace } from "@/components/admin/ProjectsWorkspace";
import { SecurityTab } from "@/components/admin/SecurityTab";
import { useLang } from "@/lib/i18n";
import { useProjects } from "@/lib/projects-store";
import { randomHexId } from "@/lib/security";
import { useSiteContent } from "@/lib/site-store";
import {
  sbGetAccessToken,
  sbGetAuthenticatedUser,
  sbOnAuthStateChange,
  sbSignOut,
} from "@/lib/supabase";
import type { AdminUserInfo } from "@/lib/types";

type AdminTab = "projects" | "about" | "collaboration" | "analytics" | "security";
type AuthState = "checking" | "unauthenticated" | "authenticated";

const IDLE_LOCK_MS = 30 * 60 * 1000;
const ACTIVITY_THROTTLE_MS = 5 * 1000;

export function AdminPanel() {
  const { t } = useLang();
  const { projects, reload: reloadProjects } = useProjects();
  const {
    connected: dbConnected,
    loaded: dbLoaded,
    reloadSiteContent,
  } = useSiteContent();

  const [authState, setAuthState] = useState<AuthState>("checking");
  const [user, setUser] = useState<AdminUserInfo | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("projects");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportCode, setExportCode] = useState("");
  const [copiedExport, setCopiedExport] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const manualSignOutRef = useRef(false);
  const idleTimerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(0);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const tabsRef = useRef<HTMLDivElement>(null);
  const tabBtnRefs = useRef<Partial<Record<AdminTab, HTMLButtonElement | null>>>({});
  const exportDialogRef = useRef<HTMLDialogElement>(null);

  const pushToast = useCallback((tone: ToastTone, message: string) => {
    const id = `${Date.now()}-${randomHexId(4)}`;
    setToasts((prev) => [...prev.slice(-4), { id, tone, message }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const performSignOut = useCallback(
    async (notifyExpired: boolean) => {
      manualSignOutRef.current = !notifyExpired;
      const token = await sbGetAccessToken();
      try {
        await fetch("/api/admin/logout", {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
      } catch {
        // Always complete local sign-out even if network call fails.
      }
      await sbSignOut("local");
      setUser(null);
      setAuthState("unauthenticated");
      setExportModalOpen(false);
      if (notifyExpired) {
        pushToast("info", tRef.current("admin_session_expired"));
      }
    },
    [pushToast],
  );

  // Initial verified auth check + auth state subscription.
  useEffect(() => {
    let active = true;

    sbGetAuthenticatedUser().then((authedUser) => {
      if (!active) return;
      if (authedUser) {
        setUser(authedUser);
        setAuthState("authenticated");
      } else {
        setUser(null);
        setAuthState("unauthenticated");
      }
    });

    const unsubscribe = sbOnAuthStateChange((event, signedIn) => {
      if (!active) return;
      if (event === "SIGNED_OUT" || (!signedIn && event === "TOKEN_REFRESHED")) {
        setUser(null);
        setAuthState("unauthenticated");
        setExportModalOpen(false);
        if (!manualSignOutRef.current) {
          pushToast("info", tRef.current("admin_session_expired"));
        }
        manualSignOutRef.current = false;
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [pushToast]);

  // 30-minute inactivity auto-lock (throttled activity listeners).
  useEffect(() => {
    if (authState !== "authenticated") return;

    const scheduleLock = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        void performSignOut(true);
      }, IDLE_LOCK_MS);
    };

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivityRef.current < ACTIVITY_THROTTLE_MS) return;
      lastActivityRef.current = now;
      scheduleLock();
    };

    lastActivityRef.current = Date.now();
    scheduleLock();

    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const evt of events) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      for (const evt of events) {
        window.removeEventListener(evt, handleActivity);
      }
    };
  }, [authState, performSignOut]);

  // Measure 4-tab sliding indicator.
  useEffect(() => {
    if (authState !== "authenticated") return;
    const container = tabsRef.current;
    const activeBtn = tabBtnRefs.current[activeTab];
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
  }, [activeTab, authState, projects.length]);

  // Sync Export Code native <dialog>.
  useEffect(() => {
    const dialog = exportDialogRef.current;
    if (!dialog) return;
    if (exportModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [exportModalOpen]);

  function handleOpenExport() {
    const code = `export const PROJECTS_DEFAULT = ${JSON.stringify(projects, null, 2)};`;
    setExportCode(code);
    setCopiedExport(false);
    setExportModalOpen(true);
  }

  async function handleCopyExport() {
    try {
      await navigator.clipboard.writeText(exportCode);
      setCopiedExport(true);
      pushToast("success", t("admin_export_copied"));
      window.setTimeout(() => setCopiedExport(false), 1800);
    } catch {
      pushToast("error", t("admin_error_save"));
    }
  }

  async function handleLogoutClick() {
    if (loggingOut) return;
    setLoggingOut(true);
    await performSignOut(false);
    setLoggingOut(false);
  }

  if (authState === "checking") {
    return (
      <div className="studio-checking" aria-busy="true">
        <div className="studio-checking-card">
          <span className="ui-spinner" aria-hidden="true" />
          <span className="studio-label">{t("admin_status_checking")}</span>
        </div>
        <AdminToast toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  if (authState !== "authenticated" || !user) {
    return (
      <>
        <AdminAuthGate
          onAuthenticated={(authedUser) => {
            manualSignOutRef.current = false;
            setUser(authedUser);
            setAuthState("authenticated");
            void reloadProjects();
            void reloadSiteContent();
          }}
        />
        <AdminToast toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const tabs: { key: AdminTab; label: string; count?: number; icon?: React.ReactNode }[] = [
    { key: "projects", label: t("admin_projects"), count: projects.length },
    { key: "about", label: t("admin_laboratory") },
    { key: "collaboration", label: t("admin_contact") },
    { key: "analytics", label: t("admin_analytics"), icon: <ChartIcon /> },
    { key: "security", label: t("admin_security"), icon: <ShieldIcon /> },
  ];

  return (
    <div className="studio-shell">
      {/* Sticky Studio Header Bar under fixed <Hud /> */}
      <div className="studio-topbar">
        <div className="studio-topbar-inner">
          <div className="studio-topbar-left">
            <h1 className="studio-title">{t("admin_title")}</h1>
            <span
              className={`studio-db-badge${
                !dbLoaded ? "" : dbConnected ? " is-connected" : " is-offline"
              }`}
            >
              <span className="status-dot" aria-hidden="true" />
              {!dbLoaded ? (
                <span>{t("admin_status_checking")}</span>
              ) : dbConnected ? (
                <>
                  <CheckIcon />
                  <span>{t("admin_status_connected")}</span>
                  <span className="tabular-nums">({projects.length})</span>
                </>
              ) : (
                <>
                  <AlertIcon />
                  <span>{t("admin_status_offline")}</span>
                </>
              )}
            </span>
          </div>

          <div className="studio-topbar-right">
            <span className="studio-user-email" title={user.email}>
              {user.email}
            </span>
            <Link
              href="/"
              className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            >
              <span>{t("admin_to_site")}</span>
              <ExternalIcon />
            </Link>
            <button
              type="button"
              className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
              disabled={loggingOut}
              onClick={() => void handleLogoutClick()}
            >
              <LogOutIcon />
              <span>{t("admin_sign_out")}</span>
            </button>
          </div>
        </div>

        {/* 4-Tab Segmented Navigation */}
        <div className="studio-nav-strip">
          <div
            ref={tabsRef}
            className="ui-segmented studio-tabs fx-scroll-fade"
            role="tablist"
            aria-label={t("admin_title")}
          >
            <span className="ui-segmented__indicator" aria-hidden="true" />
            {tabs.map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabBtnRefs.current[tab.key] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="studio-tab-btn ui-focus"
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" ? (
                    <span className="studio-tab-count tabular-nums">{tab.count}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Workspace Tab */}
      <div className="studio-content" role="tabpanel">
        {activeTab === "projects" ? (
          <ProjectsWorkspace
            onToast={pushToast}
            onOpenExport={handleOpenExport}
          />
        ) : activeTab === "about" ? (
          <AboutDisciplinesTab onToast={pushToast} />
        ) : activeTab === "collaboration" ? (
          <CollaborationTab onToast={pushToast} />
        ) : activeTab === "analytics" ? (
          <AnalyticsTab onToast={pushToast} />
        ) : (
          <SecurityTab
            user={user}
            onSignedOut={() => {
              manualSignOutRef.current = true;
              setUser(null);
              setAuthState("unauthenticated");
            }}
            onToast={pushToast}
          />
        )}
      </div>

      {/* Accessible Export Code Modal */}
      <dialog
        ref={exportDialogRef}
        className="studio-dialog studio-export-dialog"
        aria-modal="true"
        aria-labelledby="studio-export-heading"
        onCancel={() => setExportModalOpen(false)}
        onClick={(e) => {
          if (e.target === exportDialogRef.current) setExportModalOpen(false);
        }}
      >
        <div className="studio-dialog-head">
          <h2 id="studio-export-heading" className="studio-card-title">
            {t("admin_export_title")}
          </h2>
          <button
            type="button"
            className="studio-icon-btn ui-press ui-press--on-dark ui-focus"
            aria-label={t("lightbox_close")}
            onClick={() => setExportModalOpen(false)}
          >
            <CloseIcon />
          </button>
        </div>

        <p className="studio-muted">{t("admin_export_placeholder")}</p>

        <textarea
          className="studio-export-textarea ui-field"
          readOnly
          value={exportCode}
          aria-label={t("admin_export_title")}
          onFocus={(e) => e.currentTarget.select()}
        />

        <div className="studio-dialog-foot">
          <button
            type="button"
            className="studio-btn studio-btn--primary ui-press ui-focus"
            onClick={() => void handleCopyExport()}
          >
            <span className="ui-swap" data-swapped={copiedExport ? "true" : undefined}>
              <CopyIcon />
              <CheckIcon />
            </span>
            <span>
              {copiedExport ? t("admin_export_copied") : t("admin_export_copy")}
            </span>
          </button>
          <button
            type="button"
            className="studio-btn studio-btn--ghost ui-press ui-press--on-dark ui-focus"
            onClick={() => setExportModalOpen(false)}
          >
            {t("lightbox_close")}
          </button>
        </div>
      </dialog>

      <AdminToast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
