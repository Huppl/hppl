"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertIcon, UploadIcon } from "@/components/admin/AdminIcons";
import { useLang } from "@/lib/i18n";
import { UPLOAD_ACCEPT_ATTR, validateUploadFile } from "@/lib/security";

interface MediaDropzoneProps {
  multiple?: boolean;
  uploading?: boolean;
  disabled?: boolean;
  onFilesAccepted: (files: File[]) => void;
  label?: string;
}

export function MediaDropzone({
  multiple = false,
  uploading = false,
  disabled = false,
  onFilesAccepted,
  label,
}: MediaDropzoneProps) {
  const { t } = useLang();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  const [dragActive, setDragActive] = useState(false);
  const [rejectedMessages, setRejectedMessages] = useState<string[]>([]);

  // Global guard: prevent browser from navigating away if a file is dropped outside the dropzone.
  useEffect(() => {
    const prevent = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
      }
    };
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  const isBusy = uploading || disabled;

  function processFiles(fileList: FileList | File[]) {
    if (isBusy) return;
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;

    const candidates = multiple ? rawFiles : [rawFiles[0]];
    const accepted: File[] = [];
    const errors: string[] = [];

    for (const file of candidates) {
      const check = validateUploadFile(file);
      if (check.ok) {
        accepted.push(file);
      } else {
        errors.push(`${file.name}: ${check.error}`);
      }
    }

    setRejectedMessages(errors);

    if (accepted.length > 0) {
      onFilesAccepted(accepted);
    }
  }

  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (isBusy) return;
    dragCounterRef.current += 1;
    setDragActive(true);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (!isBusy && e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setDragActive(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setDragActive(false);
    if (isBusy) return;
    processFiles(e.dataTransfer.files);
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) {
      processFiles(e.target.files);
    }
    e.target.value = "";
  }

  const stateClass = rejectedMessages.length > 0 && !dragActive
    ? " is-error"
    : dragActive
      ? " is-drag-over"
      : uploading
        ? " is-uploading"
        : "";

  return (
    <div className="studio-dropzone-wrap">
      <div
        className={`studio-dropzone${stateClass}`}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          className="sr-only"
          accept={UPLOAD_ACCEPT_ATTR}
          multiple={multiple}
          disabled={isBusy}
          onChange={handleInputChange}
        />

        <div className="studio-dropzone-content">
          <span className="studio-dropzone-icon" aria-hidden="true">
            {uploading ? (
              <span className="ui-spinner" />
            ) : (
              <UploadIcon />
            )}
          </span>
          <div className="studio-dropzone-copy">
            <span className="studio-dropzone-title">
              {uploading
                ? t("admin_uploading")
                : dragActive
                  ? t("admin_dropzone_active")
                  : label ?? t("admin_pending_dropzone")}
            </span>
            <span className="studio-dropzone-hint">{t("admin_dropzone_hint")}</span>
          </div>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-dropzone-btn ui-press ui-press--on-dark ui-focus"
            disabled={isBusy}
            onClick={() => inputRef.current?.click()}
          >
            {multiple ? t("admin_dropzone_choose_multi") : t("admin_dropzone_choose")}
          </button>
        </div>
      </div>

      {rejectedMessages.length > 0 ? (
        <div className="studio-alert studio-alert--error studio-dropzone-errors" role="alert">
          <AlertIcon />
          <div className="studio-dropzone-error-list">
            {rejectedMessages.map((msg, idx) => (
              <div key={`${msg}-${idx}`}>{msg}</div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
