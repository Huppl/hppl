"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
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
  PlusIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/admin/AdminIcons";
import type { ToastTone } from "@/components/admin/AdminToast";
import { CATEGORIES } from "@/data/site";
import { useLang } from "@/lib/i18n";
import { randomHexId } from "@/lib/security";
import { useSiteContent } from "@/lib/site-store";
import type { Lang } from "@/lib/translations";
import type {
  AboutFact,
  AboutSettings,
  CategoryValue,
  DisciplineItem,
  LocalizedText,
} from "@/lib/types";

interface AboutDraft {
  about: AboutSettings;
  disciplinesHeading: LocalizedText;
  disciplines: DisciplineItem[];
}

function cloneAboutDraft(
  about: AboutSettings,
  disciplinesHeading: LocalizedText,
  disciplines: DisciplineItem[],
): AboutDraft {
  return {
    about: {
      title: { ...about.title },
      bio: { ...about.bio },
      facts: about.facts.map((f) => ({
        id: f.id,
        label: { ...f.label },
        value: { ...f.value },
      })),
    },
    disciplinesHeading: { ...disciplinesHeading },
    disciplines: disciplines.map((d) => ({
      id: d.id,
      label: { ...d.label },
      filterCategory: d.filterCategory,
      visible: d.visible,
    })),
  };
}

function SortableFactRow({
  fact,
  index,
  total,
  editLang,
  onChange,
  onMove,
  onRemove,
}: {
  fact: AboutFact;
  index: number;
  total: number;
  editLang: Lang;
  onChange: (id: string, field: "label" | "value", nextVal: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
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
  } = useSortable({ id: fact.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`studio-item-row${isDragging ? " is-dragging" : ""}`}
    >
      <div className="studio-item-controls">
        <button
          type="button"
          className="studio-icon-btn studio-icon-btn--sm studio-drag-handle ui-focus"
          aria-label={t("admin_drag")}
          title={t("admin_drag")}
          {...attributes}
          {...listeners}
        >
          <GripIcon />
        </button>
        <span className="studio-proj-idx tabular-nums">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>

      <div className="studio-item-fields studio-item-fields--2col">
        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-lbl`} className="studio-label">
            {t("admin_fact_label")} ({editLang.toUpperCase()})
          </label>
          <input
            id={`${idPrefix}-lbl`}
            className="studio-input ui-field"
            type="text"
            value={fact.label[editLang]}
            onChange={(e) => onChange(fact.id, "label", e.target.value)}
          />
        </div>
        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-val`} className="studio-label">
            {t("admin_fact_value")} ({editLang.toUpperCase()})
          </label>
          <input
            id={`${idPrefix}-val`}
            className="studio-input ui-field"
            type="text"
            value={fact.value[editLang]}
            onChange={(e) => onChange(fact.id, "value", e.target.value)}
          />
        </div>
      </div>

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
        <button
          type="button"
          className="studio-icon-btn studio-icon-btn--sm studio-icon-btn--danger ui-press ui-press--on-dark ui-focus"
          aria-label={t("admin_delete_title")}
          title={t("admin_delete_title")}
          onClick={() => onRemove(fact.id)}
        >
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}

function SortableDisciplineRow({
  item,
  index,
  total,
  editLang,
  onLabelChange,
  onFilterChange,
  onToggleVisible,
  onMove,
  onRemove,
}: {
  item: DisciplineItem;
  index: number;
  total: number;
  editLang: Lang;
  onLabelChange: (id: string, nextVal: string) => void;
  onFilterChange: (id: string, nextFilter: CategoryValue | "") => void;
  onToggleVisible: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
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
  } = useSortable({ id: item.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`studio-item-row${isDragging ? " is-dragging" : ""}`}
    >
      <div className="studio-item-controls">
        <button
          type="button"
          className="studio-icon-btn studio-icon-btn--sm studio-drag-handle ui-focus"
          aria-label={t("admin_drag")}
          title={t("admin_drag")}
          {...attributes}
          {...listeners}
        >
          <GripIcon />
        </button>
        <span className="studio-proj-idx tabular-nums">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>

      <div className="studio-item-fields studio-item-fields--disc">
        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-name`} className="studio-label">
            {t("admin_discipline_name")} ({editLang.toUpperCase()})
          </label>
          <input
            id={`${idPrefix}-name`}
            className="studio-input ui-field"
            type="text"
            value={item.label[editLang]}
            onChange={(e) => onLabelChange(item.id, e.target.value)}
          />
        </div>

        <div className="studio-field-group">
          <label htmlFor={`${idPrefix}-filter`} className="studio-label">
            {t("admin_discipline_filter")}
          </label>
          <select
            id={`${idPrefix}-filter`}
            className="studio-select ui-field"
            value={item.filterCategory}
            onChange={(e) =>
              onFilterChange(item.id, e.target.value as CategoryValue | "")
            }
          >
            <option value="">{t("admin_discipline_no_filter")}</option>
            {CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {t(cat.i18nKey)}
              </option>
            ))}
          </select>
        </div>

        <div className="studio-field-group studio-field-group--switch">
          <span id={`${idPrefix}-vis`} className="studio-label">
            {t("admin_discipline_visible")}
          </span>
          <button
            type="button"
            role="switch"
            aria-labelledby={`${idPrefix}-vis`}
            aria-checked={item.visible}
            className="ui-switch ui-focus"
            onClick={() => onToggleVisible(item.id)}
          />
        </div>
      </div>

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
        <button
          type="button"
          className="studio-icon-btn studio-icon-btn--sm studio-icon-btn--danger ui-press ui-press--on-dark ui-focus"
          aria-label={t("admin_delete_title")}
          title={t("admin_delete_title")}
          onClick={() => onRemove(item.id)}
        >
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}

export function AboutDisciplinesTab({
  onToast,
}: {
  onToast: (tone: ToastTone, message: string) => void;
}) {
  const { lang, t } = useLang();
  const { siteContent, loaded, loadError, reloadSiteContent, saveSiteContent } =
    useSiteContent();

  const [editLang, setEditLang] = useState<Lang>("ru");
  const [draft, setDraft] = useState<AboutDraft>(() =>
    cloneAboutDraft(
      siteContent.about,
      siteContent.disciplinesHeading,
      siteContent.disciplines,
    ),
  );
  const [saveState, setSaveState] = useState<"idle" | "pending" | "done">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const hydratedRef = useRef(false);
  const langSegRef = useRef<HTMLDivElement>(null);
  const langRuRef = useRef<HTMLButtonElement>(null);
  const langEnRef = useRef<HTMLButtonElement>(null);
  const saveTimerRef = useRef<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Sync draft once siteContent loads from Supabase.
  useEffect(() => {
    if (!loaded || hydratedRef.current) return;
    hydratedRef.current = true;
    setDraft(
      cloneAboutDraft(
        siteContent.about,
        siteContent.disciplinesHeading,
        siteContent.disciplines,
      ),
    );
  }, [loaded, siteContent]);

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

  const isDirty = useMemo(() => {
    const currentBaseline = cloneAboutDraft(
      siteContent.about,
      siteContent.disciplinesHeading,
      siteContent.disciplines,
    );
    return JSON.stringify(draft) !== JSON.stringify(currentBaseline);
  }, [draft, siteContent]);

  async function handleRetryLoad() {
    setRetrying(true);
    hydratedRef.current = false;
    await reloadSiteContent();
    setRetrying(false);
  }

  function handleAddFact() {
    setDraft((prev) => ({
      ...prev,
      about: {
        ...prev.about,
        facts: [
          ...prev.about.facts,
          {
            id: `fact-${randomHexId(4)}`,
            label: { ru: "", en: "" },
            value: { ru: "", en: "" },
          },
        ],
      },
    }));
  }

  function handleFactDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setDraft((prev) => {
      const oldIdx = prev.about.facts.findIndex((f) => f.id === active.id);
      const newIdx = prev.about.facts.findIndex((f) => f.id === over.id);
      if (oldIdx === -1 || newIdx === -1) return prev;
      return {
        ...prev,
        about: {
          ...prev.about,
          facts: arrayMove(prev.about.facts, oldIdx, newIdx),
        },
      };
    });
  }

  function handleAddDiscipline() {
    setDraft((prev) => ({
      ...prev,
      disciplines: [
        ...prev.disciplines,
        {
          id: `disc-${randomHexId(4)}`,
          label: { ru: "", en: "" },
          filterCategory: "",
          visible: true,
        },
      ],
    }));
  }

  function handleDisciplineDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setDraft((prev) => {
      const oldIdx = prev.disciplines.findIndex((d) => d.id === active.id);
      const newIdx = prev.disciplines.findIndex((d) => d.id === over.id);
      if (oldIdx === -1 || newIdx === -1) return prev;
      return {
        ...prev,
        disciplines: arrayMove(prev.disciplines, oldIdx, newIdx),
      };
    });
  }

  async function handleSave() {
    if (saveState === "pending") return;
    setSaveState("pending");
    setSaveError(null);

    const nextConfig = {
      ...siteContent,
      about: draft.about,
      disciplinesHeading: draft.disciplinesHeading,
      disciplines: draft.disciplines,
    };

    const res = await saveSiteContent(nextConfig);
    if (!res.ok) {
      setSaveState("idle");
      const msg = res.error || t("admin_error_save");
      setSaveError(msg);
      onToast("error", msg);
      return;
    }

    setSaveState("done");
    onToast("success", t("admin_saved"));

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setSaveState("idle");
    }, 1800);
  }

  function handleDiscard() {
    setDraft(
      cloneAboutDraft(
        siteContent.about,
        siteContent.disciplinesHeading,
        siteContent.disciplines,
      ),
    );
    setSaveError(null);
  }

  return (
    <div className="studio-tab-container">
      {loadError ? (
        <div className="studio-banner-error" role="alert">
          <div className="studio-inline-flex">
            <AlertIcon />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={retrying}
            onClick={handleRetryLoad}
          >
            <RefreshIcon />
            <span>{t("admin_reset")}</span>
          </button>
        </div>
      ) : null}

      <div className="studio-section-bar">
        <div className="studio-section-bar-left">
          <p className="studio-muted">{t("admin_laboratory_note")}</p>
          {isDirty ? (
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

      {/* Block 1: About Me */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h2 className="studio-card-title">{t("admin_about_heading")}</h2>
        </div>

        <div className="studio-field-group">
          <label htmlFor="about-title-field" className="studio-label">
            {t("admin_about_title_label")} ({editLang.toUpperCase()})
          </label>
          <input
            id="about-title-field"
            className="studio-input ui-field"
            type="text"
            value={draft.about.title[editLang]}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                about: {
                  ...prev.about,
                  title: { ...prev.about.title, [editLang]: e.target.value },
                },
              }))
            }
          />
        </div>

        <div className="studio-field-group">
          <label htmlFor="about-bio-field" className="studio-label">
            {t("admin_about_bio_label")} ({editLang.toUpperCase()})
          </label>
          <textarea
            id="about-bio-field"
            className="studio-textarea ui-field"
            rows={5}
            placeholder={t("admin_lab_placeholder")}
            value={draft.about.bio[editLang]}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                about: {
                  ...prev.about,
                  bio: { ...prev.about.bio, [editLang]: e.target.value },
                },
              }))
            }
          />
        </div>

        <div className="studio-subblock">
          <div className="studio-card-head">
            <h3 className="studio-section-label">{t("admin_facts_heading")}</h3>
            <button
              type="button"
              className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
              onClick={handleAddFact}
            >
              <PlusIcon />
              <span>{t("admin_fact_add")}</span>
            </button>
          </div>

          {draft.about.facts.length === 0 ? (
            <p className="studio-empty-box">{t("fresh_empty")}</p>
          ) : (
            <DndContext
              id="facts-dnd"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleFactDragEnd}
            >
              <SortableContext
                items={draft.about.facts.map((f) => f.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="studio-item-list">
                  {draft.about.facts.map((fact, idx) => (
                    <SortableFactRow
                      key={fact.id}
                      fact={fact}
                      index={idx}
                      total={draft.about.facts.length}
                      editLang={editLang}
                      onChange={(id, field, nextVal) =>
                        setDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            facts: prev.about.facts.map((f) =>
                              f.id === id
                                ? { ...f, [field]: { ...f[field], [editLang]: nextVal } }
                                : f,
                            ),
                          },
                        }))
                      }
                      onMove={(from, to) => {
                        if (to < 0 || to >= draft.about.facts.length) return;
                        setDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            facts: arrayMove(prev.about.facts, from, to),
                          },
                        }));
                      }}
                      onRemove={(id) =>
                        setDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            facts: prev.about.facts.filter((f) => f.id !== id),
                          },
                        }))
                      }
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </section>

      {/* Block 2: Disciplines */}
      <section className="studio-card">
        <div className="studio-card-head">
          <h2 className="studio-card-title">{t("admin_disciplines_heading")}</h2>
          <button
            type="button"
            className="studio-btn studio-btn--ghost studio-btn--sm ui-press ui-press--on-dark ui-focus"
            onClick={handleAddDiscipline}
          >
            <PlusIcon />
            <span>{t("admin_discipline_add")}</span>
          </button>
        </div>

        <div className="studio-field-group">
          <label htmlFor="disciplines-title-field" className="studio-label">
            {t("admin_disciplines_title_label")} ({editLang.toUpperCase()})
          </label>
          <input
            id="disciplines-title-field"
            className="studio-input ui-field"
            type="text"
            value={draft.disciplinesHeading[editLang]}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                disciplinesHeading: {
                  ...prev.disciplinesHeading,
                  [editLang]: e.target.value,
                },
              }))
            }
          />
        </div>

        {draft.disciplines.length === 0 ? (
          <p className="studio-empty-box">{t("fresh_empty")}</p>
        ) : (
          <DndContext
            id="disciplines-dnd"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDisciplineDragEnd}
          >
            <SortableContext
              items={draft.disciplines.map((d) => d.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="studio-item-list">
                {draft.disciplines.map((item, idx) => (
                  <SortableDisciplineRow
                    key={item.id}
                    item={item}
                    index={idx}
                    total={draft.disciplines.length}
                    editLang={editLang}
                    onLabelChange={(id, nextVal) =>
                      setDraft((prev) => ({
                        ...prev,
                        disciplines: prev.disciplines.map((d) =>
                          d.id === id
                            ? { ...d, label: { ...d.label, [editLang]: nextVal } }
                            : d,
                        ),
                      }))
                    }
                    onFilterChange={(id, nextFilter) =>
                      setDraft((prev) => ({
                        ...prev,
                        disciplines: prev.disciplines.map((d) =>
                          d.id === id ? { ...d, filterCategory: nextFilter } : d,
                        ),
                      }))
                    }
                    onToggleVisible={(id) =>
                      setDraft((prev) => ({
                        ...prev,
                        disciplines: prev.disciplines.map((d) =>
                          d.id === id ? { ...d, visible: !d.visible } : d,
                        ),
                      }))
                    }
                    onMove={(from, to) => {
                      if (to < 0 || to >= draft.disciplines.length) return;
                      setDraft((prev) => ({
                        ...prev,
                        disciplines: arrayMove(prev.disciplines, from, to),
                      }));
                    }}
                    onRemove={(id) =>
                      setDraft((prev) => ({
                        ...prev,
                        disciplines: prev.disciplines.filter((d) => d.id !== id),
                      }))
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </section>

      {saveError ? (
        <div className="studio-alert studio-alert--error" role="alert">
          <AlertIcon />
          <span>{saveError}</span>
        </div>
      ) : null}

      <div className="studio-action-bar">
        <button
          type="button"
          className="studio-btn studio-btn--primary ui-press ui-focus ui-btn-state"
          data-state={saveState}
          disabled={saveState === "pending"}
          onClick={handleSave}
        >
          <span className="ui-state-label">{t("admin_lab_save")}</span>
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
    </div>
  );
}
