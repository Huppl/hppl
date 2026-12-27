"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  GripIcon,
  LinkIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/admin/AdminIcons";
import type { ToastTone } from "@/components/admin/AdminToast";
import { useLang } from "@/lib/i18n";
import { sanitizeExternalUrl } from "@/lib/security";
import { useSiteContent } from "@/lib/site-store";
import {
  sbBatchUpdateContactOrders,
  sbDeleteContact,
  sbInsertContact,
  sbUpdateContact,
} from "@/lib/supabase";
import type { Lang } from "@/lib/translations";
import type { CollaborationSettings, Contact } from "@/lib/types";

interface ContactDraft {
  label: string;
  url: string;
  dirty: boolean;
  saving: boolean;
}

function cloneCollab(c: CollaborationSettings): CollaborationSettings {
  return {
    title: { ...c.title },
    description: { ...c.description },
    availabilityEnabled: Boolean(c.availabilityEnabled),
    availabilityText: { ...c.availabilityText },
  };
}

function SortableContactRow({
  contact,
  draft,
  index,
  total,
  confirmDelete,
  onChange,
  onSave,
  onMove,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  contact: Contact;
  draft: ContactDraft;
  index: number;
  total: number;
  confirmDelete: boolean;
  onChange: (id: number, field: "label" | "url", value: string) => void;
  onSave: (id: number) => void;
  onMove: (from: number, to: number) => void;
  onRequestDelete: (id: number) => void;
  onConfirmDelete: (id: number) => void;
  onCancelDelete: () => void;
}) {
  const { t } = useLang();
  const idPrefix = useId();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: contact.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const trimmedUrl = draft.url.trim();
  const urlInvalid =
    trimmedUrl.length > 0 &&
    sanitizeExternalUrl(trimmedUrl, { allowMailto: true, allowTel: true }) === null;

  const stopDrag = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-draggable="true"
      className={`studio-item-row studio-item-row--contact${isDragging ? " is-dragging" : ""}`}
      title={t("admin_drag_card_hint")}
      {...attributes}
      {...listeners}
    >
      <div className="studio-item-controls">
        <span className="studio-drag-badge" aria-hidden="true">
          <GripIcon />
        </span>
        <span className="studio-proj-idx tabular-nums">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>

      <div
        className="studio-item-fields studio-item-fields--contact"
        onPointerDown={stopDrag}
        onMouseDown={stopDrag}
        onTouchStart={stopDrag}
      >
        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-lbl`} className="studio-label">
            {t("admin_contact_name")}
          </label>
          <input
            id={`${idPrefix}-lbl`}
            className="studio-input ui-field"
            type="text"
            value={draft.label}
            onChange={(e) => onChange(contact.id, "label", e.target.value)}
          />
        </div>
        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-url`} className="studio-label">
            {t("admin_contact_url")}
          </label>
          <input
            id={`${idPrefix}-url`}
            className={`studio-input ui-field${urlInvalid ? " is-invalid" : ""}`}
            type="text"
            placeholder="https://, mailto:, tel:"
            value={draft.url}
            onChange={(e) => onChange(contact.id, "url", e.target.value)}
            aria-invalid={urlInvalid}
          />
          {urlInvalid ? (
            <span className="studio-field-error" role="alert">
              <AlertIcon />
              <span>{t("admin_contact_url_invalid")}</span>
            </span>
          ) : null}
        </div>
      </div>

      <div
        className="studio-contact-actions"
        onPointerDown={stopDrag}
        onMouseDown={stopDrag}
        onTouchStart={stopDrag}
      >
        <button
          type="button"
          className={`studio-btn studio-btn--sm ui-press ui-focus${
            draft.dirty ? " studio-btn--primary" : " studio-btn--ghost ui-press--on-dark"
          }`}
          disabled={draft.saving || urlInvalid}
          onClick={() => onSave(contact.id)}
        >
          <CheckIcon />
          <span>{draft.saving ? t("admin_saving") : t("admin_contact_save")}</span>
        </button>

        <div className="studio-item-actions">
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={index === 0}
            aria-label={t("admin_move_up")}
            title={t("admin_move_up")}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={index === total - 1}
            aria-label={t("admin_move_down")}
            title={t("admin_move_down")}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDownIcon />
          </button>

          {confirmDelete ? (
            <div className="studio-confirm-inline">
              <button
                type="button"
                className="studio-btn studio-btn--danger-solid studio-btn--xs ui-press ui-focus"
                onClick={() => onConfirmDelete(contact.id)}
              >
                {t("admin_confirm_delete")}
              </button>
              <button
                type="button"
                className="studio-btn studio-btn--ghost studio-btn--xs ui-press ui-press--on-dark ui-focus"
                onClick={onCancelDelete}
              >
                {t("admin_cancel")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="studio-icon-btn studio-icon-btn--sm studio-icon-btn--danger ui-press ui-press--on-dark ui-focus"
              aria-label={t("admin_delete_title")}
              title={t("admin_delete_title")}
              onClick={() => onRequestDelete(contact.id)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function CollaborationTab({
  onToast,
}: {
  onToast: (tone: ToastTone, message: string) => void;
}) {
  const { lang, t } = useLang();
  const {
    siteContent,
    contacts,
    setContacts,
    loaded,
    loadError,
    contactsError,
    reloadSiteContent,
    reloadContacts,
    saveSiteContent,
  } = useSiteContent();

  const [editLang, setEditLang] = useState<Lang>("ru");
  const [collabDraft, setCollabDraft] = useState<CollaborationSettings>(() =>
    cloneCollab(siteContent.collaboration),
  );
  const [collabSaveState, setCollabSaveState] = useState<"idle" | "pending" | "done">("idle");
  const [collabError, setCollabError] = useState<string | null>(null);

  const [contactDrafts, setContactDrafts] = useState<Record<number, ContactDraft>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [creatingContact, setCreatingContact] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const hydratedRef = useRef(false);
  const langSegRef = useRef<HTMLDivElement>(null);
  const langRuRef = useRef<HTMLButtonElement>(null);
  const langEnRef = useRef<HTMLButtonElement>(null);
  const saveTimerRef = useRef<number | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Sync collaboration block once loaded.
  useEffect(() => {
    if (!loaded || hydratedRef.current) return;
    hydratedRef.current = true;
    setCollabDraft(cloneCollab(siteContent.collaboration));
  }, [loaded, siteContent.collaboration]);

  // Keep per-contact draft entries initialized without overwriting dirty rows.
  useEffect(() => {
    setContactDrafts((prev) => {
      const next: Record<number, ContactDraft> = {};
      for (const c of contacts) {
        const existing = prev[c.id];
        if (existing && (existing.dirty || existing.saving)) {
          next[c.id] = existing;
        } else {
          next[c.id] = {
            label: c.label ?? "",
            url: c.url ?? "",
            dirty: false,
            saving: false,
          };
        }
      }
      return next;
    });
  }, [contacts]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Measure RU/EN segmented indicator.
  useEffect(() => {
    const container = langSegRef.current;
    const activeBtn = editLang === "ru" ? langRuRef.current : langEnRef.current;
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
  }, [editLang]);

  const collabDirty = useMemo(() => {
    return (
      JSON.stringify(collabDraft) !==
      JSON.stringify(cloneCollab(siteContent.collaboration))
    );
  }, [collabDraft, siteContent.collaboration]);

  async function handleRetry() {
    setRetrying(true);
    hydratedRef.current = false;
    await reloadSiteContent();
    setRetrying(false);
  }

  async function handleSaveCollab() {
    if (collabSaveState === "pending") return;
    setCollabSaveState("pending");
    setCollabError(null);

    const res = await saveSiteContent({
      ...siteContent,
      collaboration: collabDraft,
    });

    if (!res.ok) {
      setCollabSaveState("idle");
      const msg = res.error || t("admin_error_save");
      setCollabError(msg);
      onToast("error", msg);
      return;
    }

    setCollabSaveState("done");
    onToast("success", t("admin_saved"));

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setCollabSaveState("idle");
    }, 1800);
  }

  function handleContactChange(id: number, field: "label" | "url", value: string) {
    setContactDrafts((prev) => {
      const current = prev[id] ?? { label: "", url: "", dirty: false, saving: false };
      return {
        ...prev,
        [id]: { ...current, [field]: value, dirty: true },
      };
    });
  }

  async function handleSaveContact(id: number) {
    const draft = contactDrafts[id];
    if (!draft || draft.saving) return;

    const trimmedUrl = draft.url.trim();
    if (
      trimmedUrl &&
      sanitizeExternalUrl(trimmedUrl, { allowMailto: true, allowTel: true }) === null
    ) {
      onToast("error", t("admin_contact_url_invalid"));
      return;
    }

    setContactDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], saving: true },
    }));

    const res = await sbUpdateContact(id, {
      label: draft.label.trim(),
      url: trimmedUrl,
    });

    if (!res.ok) {
      setContactDrafts((prev) => ({
        ...prev,
        [id]: { ...prev[id], saving: false },
      }));
      onToast("error", res.error || t("admin_error_save"));
      return;
    }

    setContacts((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, label: draft.label.trim(), url: trimmedUrl } : c,
      ),
    );
    setContactDrafts((prev) => ({
      ...prev,
      [id]: { label: draft.label.trim(), url: trimmedUrl, dirty: false, saving: false },
    }));
    onToast("success", t("admin_saved"));
  }

  async function commitContactOrder(nextList: Contact[]) {
    const normalized = nextList.map((c, idx) => ({ ...c, sort_order: idx }));
    setContacts(normalized);
    const res = await sbBatchUpdateContactOrders(
      normalized.map((c) => ({ id: c.id, sort_order: c.sort_order ?? 0 })),
    );
    if (!res.ok) {
      onToast("error", res.error || t("admin_error_save"));
      await reloadContacts();
      return;
    }
    onToast("success", t("admin_saved"));
  }

  function handleContactDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = contacts.findIndex((c) => c.id === active.id);
    const newIdx = contacts.findIndex((c) => c.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    void commitContactOrder(arrayMove(contacts, oldIdx, newIdx));
  }

  function handleMoveContact(from: number, to: number) {
    if (to < 0 || to >= contacts.length || from === to) return;
    void commitContactOrder(arrayMove(contacts, from, to));
  }

  async function handleAddContact() {
    if (creatingContact) return;
    setCreatingContact(true);
    const nextOrder = contacts.reduce(
      (max, c) => Math.max(max, c.sort_order ?? -1),
      -1,
    ) + 1;

    const res = await sbInsertContact({
      label: t("admin_new_contact"),
      url: "",
      sort_order: nextOrder,
    });
    setCreatingContact(false);

    if (!res.ok || !res.data) {
      onToast("error", res.error || t("admin_error_create_contact"));
      return;
    }
    const created = res.data;
    setContacts((prev) => [...prev, created]);
    onToast("success", t("admin_saved"));
  }

  async function handleDeleteContact(id: number) {
    const res = await sbDeleteContact(id);
    setConfirmDeleteId(null);
    if (!res.ok) {
      onToast("error", res.error || t("admin_error_delete_contact"));
      return;
    }
    const remaining = contacts
      .filter((c) => c.id !== id)
      .map((c, idx) => ({ ...c, sort_order: idx }));
    setContacts(remaining);
    await sbBatchUpdateContactOrders(
      remaining.map((c) => ({ id: c.id, sort_order: c.sort_order ?? 0 })),
    );
    onToast("success", t("admin_saved"));
  }

  return (
    <div className="studio-tab-container">
      {loadError || contactsError ? (
        <div className="studio-banner-error" role="alert">
          <div className="studio-inline-flex">
            <AlertIcon />
            <span>{loadError || contactsError}</span>
          </div>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={retrying}
            onClick={handleRetry}
          >
            <RefreshIcon />
            <span>{t("admin_reset")}</span>
          </button>
        </div>
      ) : null}

      <div className="studio-section-bar">
        <div className="studio-section-bar-left">
          <p className="studio-muted">{t("admin_contact_note")}</p>
          {collabDirty ? (
            <span className="studio-dirty-badge">
              <span className="status-dot" aria-hidden="true" />
              <span>{t("admin_unsaved")}</span>
            </span>
          ) : null}
        </div>
        <div className="studio-section-bar-right">
          <div
            ref={langSegRef}
            className="ui-segmented"
            role="group"
            aria-label={lang === "ru" ? "Язык контента" : "Content language"}
          >
            <span className="ui-segmented__indicator" aria-hidden="true" />
            <button
              ref={langRuRef}
              type="button"
              className="studio-seg-inline ui-focus"
              aria-pressed={editLang === "ru"}
              onClick={() => setEditLang("ru")}
            >
              {t("admin_lang_ru")}
            </button>
            <button
              ref={langEnRef}
              type="button"
              className="studio-seg-inline ui-focus"
              aria-pressed={editLang === "en"}
              onClick={() => setEditLang("en")}
            >
              {t("admin_lang_en")}
            </button>
          </div>
        </div>
      </div>

      {editLang === "en" ? (
        <p className="studio-hint-line">{t("admin_lang_en_hint")}</p>
      ) : null}

      {/* Block 1: Collaboration Copy */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h2 className="studio-card-title">{t("admin_collab_heading")}</h2>
        </div>

        <div className="studio-field-group">
          <label htmlFor="collab-title-field" className="studio-label">
            {t("admin_collab_title_label")} ({editLang.toUpperCase()})
          </label>
          <input
            id="collab-title-field"
            className="studio-input ui-field"
            type="text"
            value={collabDraft.title[editLang]}
            onChange={(e) =>
              setCollabDraft((prev) => ({
                ...prev,
                title: { ...prev.title, [editLang]: e.target.value },
              }))
            }
          />
        </div>

        <div className="studio-field-group">
          <label htmlFor="collab-desc-field" className="studio-label">
            {t("admin_collab_desc_label")} ({editLang.toUpperCase()})
          </label>
          <textarea
            id="collab-desc-field"
            className="studio-textarea ui-field"
            rows={3}
            value={collabDraft.description[editLang]}
            onChange={(e) =>
              setCollabDraft((prev) => ({
                ...prev,
                description: { ...prev.description, [editLang]: e.target.value },
              }))
            }
          />
        </div>

        <div className="studio-avail-row">
          <div className="studio-avail-switch">
            <span id="collab-avail-lbl" className="studio-label">
              {t("admin_collab_avail_toggle")}
            </span>
            <button
              type="button"
              role="switch"
              aria-labelledby="collab-avail-lbl"
              aria-checked={collabDraft.availabilityEnabled}
              className="ui-switch ui-focus"
              onClick={() =>
                setCollabDraft((prev) => ({
                  ...prev,
                  availabilityEnabled: !prev.availabilityEnabled,
                }))
              }
            />
          </div>

          <div className="studio-field-group studio-avail-input">
            <label htmlFor="collab-avail-text" className="sr-only">
              {t("admin_collab_avail_toggle")}
            </label>
            <input
              id="collab-avail-text"
              className="studio-input ui-field"
              type="text"
              placeholder={t("admin_collab_avail_placeholder")}
              value={collabDraft.availabilityText[editLang]}
              onChange={(e) =>
                setCollabDraft((prev) => ({
                  ...prev,
                  availabilityText: {
                    ...prev.availabilityText,
                    [editLang]: e.target.value,
                  },
                }))
              }
            />
          </div>
        </div>

        {collabError ? (
          <div className="studio-alert studio-alert--error" role="alert">
            <AlertIcon />
            <span>{collabError}</span>
          </div>
        ) : null}

        <div className="studio-action-bar">
          <button
            type="button"
            className="studio-btn studio-btn--primary ui-press ui-focus ui-btn-state"
            data-state={collabSaveState}
            disabled={collabSaveState === "pending"}
            onClick={handleSaveCollab}
          >
            <span className="ui-state-label">{t("admin_collab_save")}</span>
            <span className="ui-state-pending studio-inline-flex">
              <span className="ui-spinner" aria-hidden="true" />
              <span>{t("admin_saving")}</span>
            </span>
            <span className="ui-state-done studio-inline-flex">
              <CheckIcon />
              <span>{t("admin_saved")}</span>
            </span>
          </button>
        </div>
      </section>

      {/* Block 2: Contacts */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h2 className="studio-card-title studio-inline-flex">
            <LinkIcon />
            <span>{t("admin_contacts_heading")}</span>
            <span className="studio-count tabular-nums">{contacts.length}</span>
          </h2>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={creatingContact}
            onClick={handleAddContact}
          >
            <PlusIcon />
            <span>{t("admin_contact_add")}</span>
          </button>
        </div>

        {contacts.length === 0 ? (
          <p className="studio-empty-box">{t("admin_contact_empty")}</p>
        ) : (
          <DndContext
            id="contacts-dnd"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleContactDragEnd}
          >
            <SortableContext
              items={contacts.map((c) => c.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="studio-item-list">
                {contacts.map((contact, idx) => (
                  <SortableContactRow
                    key={contact.id}
                    contact={contact}
                    draft={
                      contactDrafts[contact.id] ?? {
                        label: contact.label,
                        url: contact.url,
                        dirty: false,
                        saving: false,
                      }
                    }
                    index={idx}
                    total={contacts.length}
                    confirmDelete={confirmDeleteId === contact.id}
                    onChange={handleContactChange}
                    onSave={handleSaveContact}
                    onMove={handleMoveContact}
                    onRequestDelete={(id) => setConfirmDeleteId(id)}
                    onConfirmDelete={handleDeleteContact}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </section>
    </div>
  );
}
