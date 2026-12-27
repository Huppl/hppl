"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  ExternalIcon,
  GripIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/admin/AdminIcons";
import type { ToastTone } from "@/components/admin/AdminToast";
import { MediaDropzone } from "@/components/admin/MediaDropzone";
import { MediaPreview } from "@/components/MediaPreview";
import { CATEGORIES } from "@/data/site";
import { useLang } from "@/lib/i18n";
import { randomHexId, sanitizeExternalUrl, sanitizeMediaUrl } from "@/lib/security";
import { sbUpdateProject, sbUploadImage } from "@/lib/supabase";
import type {
  CategoryValue,
  GalleryItem,
  Project,
  ProjectSpanOverride,
} from "@/lib/types";

type UploadStatus = "pending" | "uploading" | "done" | "error";

interface PendingFile {
  id: string;
  file: File;
  preview: string;
  isVideo: boolean;
  status: UploadStatus;
  error?: string;
}

interface DraftGalleryItem {
  key: string;
  url: string;
  uploadedAt: string;
}

interface ProjectDraft {
  title: string;
  meta: string;
  tags: CategoryValue[];
  externalUrl: string;
  description: string;
  image: string;
  gallery: DraftGalleryItem[];
  span: ProjectSpanOverride;
}

function buildDraft(
  project: Project,
  span: ProjectSpanOverride,
): ProjectDraft {
  const initialTags: CategoryValue[] =
    project.tags && project.tags.length > 0 ? [...project.tags] : [project.category];
  const initialGallery: DraftGalleryItem[] = (project.gallery ?? [])
    .filter((g) => Boolean(g?.url))
    .map((g, idx) => ({
      key: `${project.id}-${idx}-${g.url}`,
      url: g.url,
      uploadedAt: g.uploadedAt || "",
    }));

  return {
    title: project.title ?? "",
    meta: project.meta ?? "",
    tags: initialTags,
    externalUrl: project.external_url ?? "",
    description: project.description ?? "",
    image: project.image ?? "",
    gallery: initialGallery,
    span,
  };
}

function draftsEqual(a: ProjectDraft, b: ProjectDraft): boolean {
  if (
    a.title !== b.title ||
    a.meta !== b.meta ||
    a.externalUrl !== b.externalUrl ||
    a.description !== b.description ||
    a.image !== b.image ||
    a.span !== b.span
  ) {
    return false;
  }
  if (a.tags.length !== b.tags.length) return false;
  for (let i = 0; i < a.tags.length; i += 1) {
    if (a.tags[i] !== b.tags[i]) return false;
  }
  if (a.gallery.length !== b.gallery.length) return false;
  for (let i = 0; i < a.gallery.length; i += 1) {
    if (a.gallery[i].url !== b.gallery[i].url) return false;
  }
  return true;
}

function SortableGalleryFrame({
  item,
  index,
  total,
  onMove,
  onRemove,
  onPreview,
}: {
  item: DraftGalleryItem;
  index: number;
  total: number;
  onMove: (from: number, to: number) => void;
  onRemove: (key: string) => void;
  onPreview: (url: string) => void;
}) {
  const { t } = useLang();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.key });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const stopDrag = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-draggable="true"
      className={`studio-gal-item${isDragging ? " is-dragging" : ""}`}
      title={t("admin_drag_card_hint")}
      {...attributes}
      {...listeners}
    >
      <button
        type="button"
        className="studio-gal-thumb ui-focus"
        onClick={() => onPreview(item.url)}
        aria-label={`${t("gallery_title")} ${index + 1}`}
      >
        <MediaPreview
          src={item.url}
          alt={`${t("gallery_title")} ${index + 1}`}
          className="studio-media-contain"
          videoClassName="studio-media-contain"
          loading="lazy"
        />
      </button>

      <div className="studio-gal-bar">
        <span className="studio-gal-idx tabular-nums">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div
          className="studio-gal-actions"
          onPointerDown={stopDrag}
          onMouseDown={stopDrag}
          onTouchStart={stopDrag}
        >
          <span className="studio-drag-badge" aria-hidden="true">
            <GripIcon />
          </span>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={index === 0}
            title={t("admin_move_left")}
            aria-label={t("admin_move_left")}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowLeftIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={index === total - 1}
            title={t("admin_move_right")}
            aria-label={t("admin_move_right")}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowRightIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm studio-icon-btn--danger ui-press ui-press--on-dark ui-focus"
            title={t("admin_remove_image")}
            aria-label={t("admin_remove_image")}
            onClick={() => onRemove(item.key)}
          >
            <CloseIcon />
          </button>
        </div>
      </div>
    </div>
  );
}

interface ProjectInspectorProps {
  project: Project;
  displayIndex: number;
  spanOverride: ProjectSpanOverride;
  onSaveSuccess: (updated: Project) => void;
  onSaveSpan: (projectId: number, span: ProjectSpanOverride) => Promise<boolean>;
  onDelete: (projectId: number) => Promise<boolean>;
  onClose: () => void;
  onToast: (tone: ToastTone, message: string) => void;
}

export function ProjectInspector({
  project,
  displayIndex,
  spanOverride,
  onSaveSuccess,
  onSaveSpan,
  onDelete,
  onClose,
  onToast,
}: ProjectInspectorProps) {
  const { t } = useLang();
  const idPrefix = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const baseline = useMemo(
    () => buildDraft(project, spanOverride),
    [project, spanOverride],
  );

  const [draft, setDraft] = useState<ProjectDraft>(baseline);
  const [saveState, setSaveState] = useState<"idle" | "pending" | "done">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [uploadingQueue, setUploadingQueue] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const saveDoneTimerRef = useRef<number | null>(null);

  const gallerySensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Sync draft when switching to a different project.
  const syncedIdRef = useRef<number>(project.id);
  useEffect(() => {
    if (syncedIdRef.current !== project.id) {
      syncedIdRef.current = project.id;
      for (const url of blobUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      blobUrlsRef.current.clear();
      setDraft(buildDraft(project, spanOverride));
      setPendingFiles([]);
      setSaveState("idle");
      setSaveError(null);
      setCoverError(null);
      setConfirmDelete(false);
      setDeleting(false);
      setLightboxUrl(null);
    }
  }, [project, spanOverride]);

  // Keep span in sync when toggled from the project card/list outside the inspector.
  const prevSpanRef = useRef<ProjectSpanOverride>(spanOverride);
  useEffect(() => {
    if (prevSpanRef.current !== spanOverride) {
      prevSpanRef.current = spanOverride;
      setDraft((prev) => (prev.span === spanOverride ? prev : { ...prev, span: spanOverride }));
    }
  }, [spanOverride]);

  // Revoke remaining blob previews and clear timer on unmount.
  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
      if (saveDoneTimerRef.current !== null) {
        window.clearTimeout(saveDoneTimerRef.current);
      }
    };
  }, []);

  // Control native <dialog> lightbox cleanly.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lightboxUrl) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [lightboxUrl]);

  const isDirty = useMemo(() => !draftsEqual(draft, baseline), [draft, baseline]);

  const trimmedExtUrl = draft.externalUrl.trim();
  const externalUrlInvalid =
    trimmedExtUrl.length > 0 && sanitizeExternalUrl(trimmedExtUrl) === null;

  const trimmedCoverUrl = draft.image.trim();
  const coverUrlInvalid =
    trimmedCoverUrl.length > 0 && sanitizeMediaUrl(trimmedCoverUrl) === null;

  const safeCoverPreview =
    trimmedCoverUrl.length > 0 && !coverUrlInvalid ? trimmedCoverUrl : null;

  const pendingCount = pendingFiles.filter((f) => f.status === "pending").length;
  const failedCount = pendingFiles.filter((f) => f.status === "error").length;
  const doneCount = pendingFiles.filter((f) => f.status === "done").length;

  function toggleTag(category: CategoryValue) {
    setDraft((prev) => {
      const exists = prev.tags.includes(category);
      if (exists && prev.tags.length === 1) return prev;
      const next = exists
        ? prev.tags.filter((tag) => tag !== category)
        : [...prev.tags, category];
      return { ...prev, tags: next };
    });
  }

  async function handleCoverUpload(files: File[]) {
    const file = files[0];
    if (!file) return;
    setCoverUploading(true);
    setCoverError(null);
    const { url, error } = await sbUploadImage(file, "covers");
    setCoverUploading(false);
    if (!url) {
      const msg = error ? `${t("admin_upload_error")}: ${error}` : t("admin_upload_error");
      setCoverError(msg);
      onToast("error", msg);
      return;
    }
    setDraft((prev) => ({ ...prev, image: url }));
    onToast("info", t("admin_unsaved"));
  }

  function handleQueueFiles(files: File[]) {
    const nextItems: PendingFile[] = files.map((file) => {
      const preview = URL.createObjectURL(file);
      blobUrlsRef.current.add(preview);
      return {
        id: `${Date.now()}-${randomHexId(4)}`,
        file,
        preview,
        isVideo: file.type.startsWith("video/"),
        status: "pending",
      };
    });
    setPendingFiles((prev) => [...prev, ...nextItems]);
  }

  function removePending(id: string) {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.preview);
        blobUrlsRef.current.delete(target.preview);
      }
      return prev.filter((item) => item.id !== id);
    });
  }

  function clearQueue() {
    for (const item of pendingFiles) {
      URL.revokeObjectURL(item.preview);
      blobUrlsRef.current.delete(item.preview);
    }
    setPendingFiles([]);
  }

  async function runQueueUpload(targetStatus: "pending" | "error") {
    const targets = pendingFiles.filter((f) => f.status === targetStatus);
    if (targets.length === 0 || uploadingQueue) return;

    setUploadingQueue(true);
    const targetIds = new Set(targets.map((f) => f.id));

    setPendingFiles((prev) =>
      prev.map((f) =>
        targetIds.has(f.id) ? { ...f, status: "uploading", error: undefined } : f,
      ),
    );

    const uploadedUrls: string[] = [];
    let failCount = 0;

    for (const pf of targets) {
      const { url, error } = await sbUploadImage(pf.file, "gallery");
      if (url) {
        uploadedUrls.push(url);
        setPendingFiles((prev) =>
          prev.map((f) =>
            f.id === pf.id ? { ...f, status: "done", error: undefined } : f,
          ),
        );
      } else {
        failCount += 1;
        setPendingFiles((prev) =>
          prev.map((f) =>
            f.id === pf.id
              ? { ...f, status: "error", error: error || t("admin_upload_error") }
              : f,
          ),
        );
      }
    }

    if (uploadedUrls.length > 0) {
      const uploadedAt = new Date().toISOString();
      setDraft((prev) => {
        const existingUrls = new Set(prev.gallery.map((g) => g.url));
        const additions: DraftGalleryItem[] = [];
        for (const url of uploadedUrls) {
          if (!existingUrls.has(url)) {
            existingUrls.add(url);
            additions.push({
              key: `${project.id}-new-${randomHexId(4)}`,
              url,
              uploadedAt,
            });
          }
        }
        return additions.length > 0
          ? { ...prev, gallery: [...prev.gallery, ...additions] }
          : prev;
      });
    }

    setUploadingQueue(false);

    if (failCount > 0) {
      onToast(
        "error",
        `${uploadedUrls.length} ${t("admin_pending_done")}, ${failCount} ${t("admin_pending_error")}`,
      );
    } else if (uploadedUrls.length > 0) {
      onToast("success", `${uploadedUrls.length} ${t("admin_pending_done")}`);
    }
  }

  function handleGalleryDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setDraft((prev) => {
      const oldIdx = prev.gallery.findIndex((g) => g.key === active.id);
      const newIdx = prev.gallery.findIndex((g) => g.key === over.id);
      if (oldIdx === -1 || newIdx === -1) return prev;
      return { ...prev, gallery: arrayMove(prev.gallery, oldIdx, newIdx) };
    });
  }

  function moveGalleryItem(from: number, to: number) {
    if (to < 0 || to >= draft.gallery.length || from === to) return;
    setDraft((prev) => ({
      ...prev,
      gallery: arrayMove(prev.gallery, from, to),
    }));
  }

  function removeGalleryItem(key: string) {
    setDraft((prev) => ({
      ...prev,
      gallery: prev.gallery.filter((g) => g.key !== key),
    }));
  }

  function handleDiscard() {
    setDraft(baseline);
    setSaveError(null);
    setCoverError(null);
    setConfirmDelete(false);
  }

  async function handleSave() {
    if (saveState === "pending" || externalUrlInvalid || coverUrlInvalid) return;

    setSaveState("pending");
    setSaveError(null);

    const safeExt = trimmedExtUrl ? sanitizeExternalUrl(trimmedExtUrl) : null;
    const safeCover = trimmedCoverUrl ? sanitizeMediaUrl(trimmedCoverUrl) : "";
    const galleryPayload: GalleryItem[] = draft.gallery.map((g) => ({
      url: g.url,
      uploadedAt: g.uploadedAt,
    }));
    const nextTags: CategoryValue[] =
      draft.tags.length > 0 ? draft.tags : [project.category];

    const res = await sbUpdateProject(project.id, {
      title: draft.title.trim(),
      meta: draft.meta.trim(),
      tags: nextTags,
      category: nextTags[0],
      external_url: safeExt,
      description: draft.description,
      image: safeCover ?? "",
      gallery: galleryPayload,
    });

    if (!res.ok) {
      setSaveState("idle");
      const msg = res.error || t("admin_error_save");
      setSaveError(msg);
      onToast("error", msg);
      return;
    }

    if (draft.span !== spanOverride) {
      const spanOk = await onSaveSpan(project.id, draft.span);
      if (!spanOk) {
        setSaveState("idle");
        return;
      }
    }

    const updatedProject: Project = {
      ...project,
      title: draft.title.trim(),
      meta: draft.meta.trim(),
      tags: nextTags,
      category: nextTags[0],
      external_url: safeExt,
      description: draft.description,
      image: safeCover || null,
      gallery: galleryPayload,
      updated_at: new Date().toISOString(),
    };

    onSaveSuccess(updatedProject);
    setSaveState("done");
    onToast("success", t("admin_saved"));

    if (saveDoneTimerRef.current !== null) {
      window.clearTimeout(saveDoneTimerRef.current);
    }
    saveDoneTimerRef.current = window.setTimeout(() => {
      setSaveState("idle");
    }, 1800);
  }

  async function handleConfirmDelete() {
    if (deleting) return;
    setDeleting(true);
    const ok = await onDelete(project.id);
    if (!ok) {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const indexLabel = String(displayIndex + 1).padStart(2, "0");

  return (
    <aside className="studio-inspector" aria-label={draft.title || project.title}>
      <header className="studio-inspector-head">
        <div className="studio-inspector-title-wrap">
          <span className="studio-inspector-idx tabular-nums">{indexLabel}</span>
          <div className="studio-inspector-heading-group">
            <h2 className="studio-inspector-title">
              {draft.title.trim() || t("admin_new_project")}
            </h2>
            {isDirty ? (
              <span className="studio-dirty-badge">
                <span className="status-dot" aria-hidden="true" />
                <span>{t("admin_unsaved")}</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="studio-inspector-head-actions">
          <Link
            href={`/project/${project.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
          >
            <span>{t("admin_open_case")}</span>
            <ExternalIcon />
          </Link>
          <button
            type="button"
            className="studio-icon-btn ui-press ui-press--on-dark ui-focus"
            onClick={onClose}
            aria-label={t("admin_close_inspector")}
            title={t("admin_close_inspector")}
          >
            <CloseIcon />
          </button>
        </div>
      </header>

      <div className="studio-inspector-body">
        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-title`} className="studio-label">
            {t("admin_field_title")}
          </label>
          <input
            id={`${idPrefix}-title`}
            className="studio-input ui-field"
            type="text"
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
          />
        </div>

        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-meta`} className="studio-label">
            {t("admin_field_desc")}
          </label>
          <input
            id={`${idPrefix}-meta`}
            className="studio-input ui-field"
            type="text"
            placeholder="// Брендинг // 2026"
            value={draft.meta}
            onChange={(e) => setDraft((prev) => ({ ...prev, meta: e.target.value }))}
          />
        </div>

        <div className="studio-field-group">
          <span className="studio-label">{t("admin_field_category")}</span>
          <div className="studio-tags-grid" role="group" aria-label={t("admin_field_category")}>
            {CATEGORIES.map((cat) => {
              const selected = draft.tags.includes(cat.value);
              return (
                <label
                  key={cat.value}
                  className={`studio-tag-chip ui-press ui-press--on-dark${selected ? " is-selected" : ""}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selected}
                    onChange={() => toggleTag(cat.value)}
                  />
                  <span>{t(cat.i18nKey)}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="studio-field-row">
          <div className="studio-field-group">
            <label htmlFor={`${idPrefix}-ext`} className="studio-label">
              {t("admin_field_external_url")}
            </label>
            <input
              id={`${idPrefix}-ext`}
              className={`studio-input ui-field${externalUrlInvalid ? " is-invalid" : ""}`}
              type="url"
              placeholder="https://..."
              value={draft.externalUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, externalUrl: e.target.value }))
              }
              aria-invalid={externalUrlInvalid}
            />
            {externalUrlInvalid ? (
              <span className="studio-field-error" role="alert">
                <AlertIcon />
                <span>{t("admin_url_invalid")}</span>
              </span>
            ) : null}
          </div>

          <div className="studio-field-group studio-field-group--span">
            <span className="studio-label">{t("admin_span_label")}</span>
            <div className="studio-span-row" role="group" aria-label={t("admin_span_label")}>
              {(["auto", "standard", "wide"] as ProjectSpanOverride[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`studio-mini-seg ui-press ui-press--on-dark ui-focus${
                    draft.span === opt ? " is-active" : ""
                  }`}
                  aria-pressed={draft.span === opt}
                  onClick={() => setDraft((prev) => ({ ...prev, span: opt }))}
                >
                  {opt === "auto"
                    ? t("admin_span_auto")
                    : opt === "standard"
                      ? t("admin_span_standard")
                      : t("admin_span_wide")}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-desc`} className="studio-label">
            {t("admin_field_description")}
          </label>
          <textarea
            id={`${idPrefix}-desc`}
            className="studio-textarea ui-field"
            rows={6}
            value={draft.description}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, description: e.target.value }))
            }
          />
        </div>

        {/* Cover section */}
        <section className="studio-section-box" aria-labelledby={`${idPrefix}-cover-h`}>
          <div className="studio-section-box-head">
            <h3 id={`${idPrefix}-cover-h`} className="studio-section-label">
              {t("admin_upload_cover")}
            </h3>
            {safeCoverPreview ? (
              <button
                type="button"
                className="studio-btn studio-btn--ghost studio-btn--xs ui-press ui-press--on-dark ui-focus"
                onClick={() => setDraft((prev) => ({ ...prev, image: "" }))}
              >
                <CloseIcon />
                <span>{t("admin_remove_image")}</span>
              </button>
            ) : null}
          </div>

          <div className="studio-cover-preview">
            {safeCoverPreview ? (
              <MediaPreview
                src={safeCoverPreview}
                alt={draft.title || project.title}
                className="studio-media-contain"
                videoClassName="studio-media-contain"
                loading="eager"
              />
            ) : (
              <span className="studio-cover-empty">—</span>
            )}
          </div>

          <MediaDropzone
            multiple={false}
            uploading={coverUploading}
            onFilesAccepted={handleCoverUpload}
            label={t("admin_pending_dropzone")}
          />

          {coverError ? (
            <div className="studio-alert studio-alert--error" role="alert">
              <AlertIcon />
              <span>{coverError}</span>
            </div>
          ) : null}

          <div className="studio-field-group">
            <label htmlFor={`${idPrefix}-cover-url`} className="studio-label">
              {t("admin_field_image")}
            </label>
            <input
              id={`${idPrefix}-cover-url`}
              className={`studio-input ui-field${coverUrlInvalid ? " is-invalid" : ""}`}
              type="text"
              placeholder="https://..."
              value={draft.image}
              onChange={(e) => setDraft((prev) => ({ ...prev, image: e.target.value }))}
              aria-invalid={coverUrlInvalid}
            />
            {coverUrlInvalid ? (
              <span className="studio-field-error" role="alert">
                <AlertIcon />
                <span>{t("admin_url_invalid")}</span>
              </span>
            ) : null}
          </div>
        </section>

        {/* Gallery section */}
        <section className="studio-section-box" aria-labelledby={`${idPrefix}-gal-h`}>
          <div className="studio-section-box-head">
            <h3 id={`${idPrefix}-gal-h`} className="studio-section-label">
              {t("gallery_title")}{" "}
              <span className="studio-count tabular-nums">{draft.gallery.length}</span>
            </h3>
          </div>

          <MediaDropzone
            multiple={true}
            uploading={uploadingQueue}
            onFilesAccepted={handleQueueFiles}
            label={t("admin_upload_gallery")}
          />

          {pendingFiles.length > 0 ? (
            <div className="studio-queue">
              <div className="studio-queue-head">
                <span className="studio-queue-stats tabular-nums">
                  {t("admin_pending_files").replace("{n}", String(pendingFiles.length))}
                  {doneCount > 0 ? ` · ${doneCount} ${t("admin_pending_done")}` : ""}
                  {failedCount > 0 ? ` · ${failedCount} ${t("admin_pending_error")}` : ""}
                </span>
                <div className="studio-queue-actions">
                  {pendingCount > 0 ? (
                    <button
                      type="button"
                      className="studio-btn studio-btn--primary studio-btn--xs ui-press ui-focus"
                      disabled={uploadingQueue}
                      onClick={() => runQueueUpload("pending")}
                    >
                      {uploadingQueue ? t("admin_uploading") : t("admin_pending_upload")}
                    </button>
                  ) : null}
                  {failedCount > 0 ? (
                    <button
                      type="button"
                      className="studio-btn studio-btn--ghost studio-btn--xs ui-press ui-press--on-dark ui-focus"
                      disabled={uploadingQueue}
                      onClick={() => runQueueUpload("error")}
                    >
                      <RefreshIcon />
                      <span>{t("admin_pending_retry")}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="studio-btn studio-btn--ghost studio-btn--xs ui-press ui-press--on-dark ui-focus"
                    disabled={uploadingQueue}
                    onClick={clearQueue}
                  >
                    {t("admin_pending_cancel")}
                  </button>
                </div>
              </div>

              <div className="studio-queue-grid">
                {pendingFiles.map((pf) => (
                  <div
                    key={pf.id}
                    className={`studio-queue-item studio-queue-item--${pf.status}`}
                  >
                    <div className="studio-queue-media">
                      {pf.isVideo ? (
                        <video src={pf.preview} muted loop playsInline className="studio-media-contain" />
                      ) : (
                        <img src={pf.preview} alt={pf.file.name} className="studio-media-contain" />
                      )}
                      {pf.status === "uploading" ? (
                        <div className="studio-queue-overlay" aria-label={t("admin_uploading")}>
                          <span className="ui-spinner" />
                        </div>
                      ) : null}
                      {pf.status !== "uploading" ? (
                        <button
                          type="button"
                          className="studio-queue-remove ui-press ui-press--on-dark ui-focus"
                          onClick={() => removePending(pf.id)}
                          aria-label={t("admin_remove_image")}
                        >
                          <CloseIcon />
                        </button>
                      ) : null}
                    </div>
                    <div className="studio-queue-meta">
                      <span className="studio-queue-name" title={pf.file.name}>
                        {pf.file.name}
                      </span>
                      <span className={`studio-status-tag studio-status-tag--${pf.status === "done" ? "pass" : pf.status === "error" ? "fail" : "neutral"}`}>
                        {pf.status === "done" ? (
                          <>
                            <CheckIcon />
                            <span>{t("admin_pending_done")}</span>
                          </>
                        ) : pf.status === "error" ? (
                          <>
                            <AlertIcon />
                            <span>{pf.error || t("admin_upload_error")}</span>
                          </>
                        ) : pf.status === "uploading" ? (
                          <span>{t("admin_uploading")}</span>
                        ) : (
                          <span>{t("admin_unsaved")}</span>
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {draft.gallery.length > 0 ? (
            <DndContext
              sensors={gallerySensors}
              collisionDetection={closestCenter}
              onDragEnd={handleGalleryDragEnd}
            >
              <SortableContext
                items={draft.gallery.map((g) => g.key)}
                strategy={rectSortingStrategy}
              >
                <div className="studio-gal-grid">
                  {draft.gallery.map((item, idx) => (
                    <SortableGalleryFrame
                      key={item.key}
                      item={item}
                      index={idx}
                      total={draft.gallery.length}
                      onMove={moveGalleryItem}
                      onRemove={removeGalleryItem}
                      onPreview={(url) => setLightboxUrl(url)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <p className="studio-muted">{t("fresh_empty")}</p>
          )}
        </section>

        {saveError ? (
          <div className="studio-alert studio-alert--error" role="alert">
            <AlertIcon />
            <span>{saveError}</span>
          </div>
        ) : null}
      </div>

      <footer className="studio-inspector-footer">
        <div className="studio-inspector-footer-main">
          <button
            type="button"
            className="studio-btn studio-btn--primary ui-press ui-focus ui-btn-state"
            data-state={saveState}
            disabled={saveState === "pending" || externalUrlInvalid || coverUrlInvalid}
            onClick={handleSave}
          >
            <span className="ui-state-label">{t("admin_save")}</span>
            <span className="ui-state-pending studio-inline-flex">
              <span className="ui-spinner" aria-hidden="true" />
              <span>{t("admin_saving")}</span>
            </span>
            <span className="ui-state-done studio-inline-flex">
              <CheckIcon />
              <span>{t("admin_saved")}</span>
            </span>
          </button>

          <button
            type="button"
            className="studio-btn studio-btn--ghost ui-press ui-press--on-dark ui-focus"
            disabled={!isDirty || saveState === "pending"}
            onClick={handleDiscard}
          >
            {t("admin_discard")}
          </button>
        </div>

        <div className="studio-inspector-footer-danger">
          {confirmDelete ? (
            <div className="studio-confirm-inline">
              <button
                type="button"
                className="studio-btn studio-btn--danger-solid ui-press ui-focus"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                <TrashIcon />
                <span>{deleting ? t("admin_saving") : t("admin_confirm_delete")}</span>
              </button>
              <button
                type="button"
                className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                {t("admin_cancel")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="studio-btn studio-btn--danger ui-press ui-press--on-dark ui-focus"
              onClick={() => setConfirmDelete(true)}
            >
              <TrashIcon />
              <span>{t("admin_delete_title")}</span>
            </button>
          )}
        </div>
      </footer>

      {/* In-app lightbox <dialog> for gallery preview */}
      <dialog
        ref={dialogRef}
        className="studio-dialog studio-lightbox-dialog"
        aria-label={t("gallery_title")}
        onCancel={() => setLightboxUrl(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setLightboxUrl(null);
        }}
      >
        <div className="studio-lightbox-head">
          <span className="studio-label">{t("gallery_title")}</span>
          <button
            type="button"
            className="studio-icon-btn ui-press ui-press--on-dark ui-focus"
            aria-label={t("lightbox_close")}
            onClick={() => setLightboxUrl(null)}
          >
            <CloseIcon />
          </button>
        </div>
        {lightboxUrl ? (
          <div className="studio-lightbox-stage">
            {/\.(mp4|webm|mov|avi)(\?|$)/i.test(lightboxUrl) ? (
              <video
                src={lightboxUrl}
                controls
                playsInline
                className="studio-lightbox-media"
              />
            ) : (
              <img
                src={lightboxUrl}
                alt={draft.title || project.title}
                className="studio-lightbox-media"
              />
            )}
          </div>
        ) : null}
      </dialog>
    </aside>
  );
}
