"use client";

import { useEffect, useRef, useState } from "react";
import { AlertIcon, CheckIcon, CloseIcon, ShieldIcon } from "@/components/admin/AdminIcons";
import { useLang } from "@/lib/i18n";

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  message: string;
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}) {
  const { t } = useLang();
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (toast.tone === "error" || paused) return;
    timerRef.current = window.setTimeout(() => {
      onDismiss(toast.id);
    }, 4000);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [toast.id, toast.tone, paused, onDismiss]);

  const Icon =
    toast.tone === "success"
      ? CheckIcon
      : toast.tone === "error"
        ? AlertIcon
        : ShieldIcon;

  const toneLabel =
    toast.tone === "success"
      ? t("admin_sec_pass")
      : toast.tone === "error"
        ? t("admin_sec_fail")
        : "INFO";

  return (
    <div
      className={`studio-toast studio-toast--${toast.tone}`}
      role={toast.tone === "error" ? "alert" : "status"}
      aria-live={toast.tone === "error" ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="studio-toast-icon" aria-hidden="true">
        <Icon />
      </span>
      <div className="studio-toast-body">
        <span className="sr-only">{toneLabel}: </span>
        <span>{toast.message}</span>
      </div>
      <button
        type="button"
        className="studio-toast-close ui-press ui-press--on-dark ui-focus"
        aria-label={t("lightbox_close")}
        onClick={() => onDismiss(toast.id)}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

export function AdminToast({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  const { lang } = useLang();
  if (toasts.length === 0) return null;

  return (
    <div
      className="studio-toast-stack"
      aria-label={lang === "ru" ? "Уведомления" : "Notifications"}
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
