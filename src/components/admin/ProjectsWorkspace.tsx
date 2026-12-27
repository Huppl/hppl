"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  DownloadIcon,
  GridIcon,
  GripIcon,
  ListIcon,
  PinIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
} from "@/components/admin/AdminIcons";
import type { ToastTone } from "@/components/admin/AdminToast";
import { ProjectInspector } from "@/components/admin/ProjectInspector";
import { MediaPreview } from "@/components/MediaPreview";
import { CATEGORIES } from "@/data/site";
import { useLang } from "@/lib/i18n";
import { useProjects } from "@/lib/projects-store";
import { useSiteContent } from "@/lib/site-store";
import {
  sbBatchUpdateProjectOrders,
  sbDeleteProject,
  sbInsertProject,
} from "@/lib/supabase";
import type {
  ArchiveGridDensity,
  CategoryValue,
  Project,
  ProjectSpanOverride,
} from "@/lib/types";

type BoardView = "board" | "list";
type FilterValue = "all" | "pinned" | CategoryValue;

function sortProjectsList(list: Project[]): Project[] {
  return [...list].sort((a, b) => {
    const pinA = Boolean(a.is_pinned);
    const pinB = Boolean(b.is_pinned);
    if (pinA !== pinB) return pinA ? -1 : 1;
    const ordA = a.order_index ?? 0;
    const ordB = b.order_index ?? 0;
    if (ordA !== ordB) return ordA - ordB;
    return a.id - b.id;
  });
}

function ProjectCardOrRow({
  project,
  index,
  total,
  view,
  selected,
  span,
  canReorder,
  isOverlay = false,
  onSelect,
  onTogglePin,
  onMove,
  onSpanChange,
}: {
  project: Project;
  index: number;
  total: number;
  view: BoardView;
  selected: boolean;
  span: ProjectSpanOverride;
  canReorder: boolean;
  isOverlay?: boolean;
  onSelect: (id: number) => void;
  onTogglePin: (project: Project) => void;
  onMove: (project: Project, dir: -1 | 1) => void;
  onSpanChange: (projectId: number, next: ProjectSpanOverride) => void;
}) {
  const { t } = useLang();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: project.id,
    disabled: !canReorder || isOverlay,
  });

  const style: React.CSSProperties = isOverlay
    ? {}
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  const tags =
    project.tags && project.tags.length > 0 ? project.tags : [project.category];
  const mediaCount = (project.image ? 1 : 0) + (project.gallery?.length ?? 0);
  const indexLabel = String(index + 1).padStart(2, "0");

  const stopDragPropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const spanControl = (
    <div
      className="studio-mini-segs"
      role="group"
      aria-label={t("admin_span_label")}
      onClick={stopDragPropagation}
      onPointerDown={stopDragPropagation}
      onMouseDown={stopDragPropagation}
      onTouchStart={stopDragPropagation}
    >
      {(["auto", "standard", "wide"] as ProjectSpanOverride[]).map((opt) => (
        <button
          key={opt}
          type="button"
          className={`studio-mini-seg ui-press ui-press--on-dark ui-focus${
            span === opt ? " is-active" : ""
          }`}
          aria-pressed={span === opt}
          onClick={() => onSpanChange(project.id, opt)}
          title={`${t("admin_span_label")}: ${
            opt === "auto"
              ? t("admin_span_auto")
              : opt === "standard"
                ? t("admin_span_standard")
                : t("admin_span_wide")
          }`}
        >
          {opt === "auto" ? "A" : opt === "standard" ? "1" : "2"}
        </button>
      ))}
    </div>
  );

  const dragProps = canReorder && !isOverlay ? { ...attributes, ...listeners } : {};

  if (view === "list") {
    return (
      <div
        ref={setNodeRef}
        style={style}
        data-draggable={canReorder ? "true" : undefined}
        className={`studio-proj-row ui-press--surface${selected ? " is-selected" : ""}${
          isDragging ? " is-dragging" : ""
        }${isOverlay ? " is-overlay" : ""}`}
        title={canReorder ? t("admin_drag_card_hint") : undefined}
        onClick={() => onSelect(project.id)}
        {...dragProps}
      >
        <div className="studio-proj-row-left">
          <span
            className="studio-drag-badge"
            aria-hidden="true"
            title={canReorder ? t("admin_drag") : undefined}
          >
            <GripIcon />
          </span>
          <span className="studio-proj-idx tabular-nums">{indexLabel}</span>
          <div className="studio-proj-thumb-sm">
            {project.image ? (
              <MediaPreview
                src={project.image}
                alt={project.title}
                className="studio-media-contain"
                videoClassName="studio-media-contain"
              />
            ) : (
              <span className="studio-cover-empty-sm">—</span>
            )}
          </div>
          <div className="studio-proj-info">
            <span className="studio-proj-title-btn">
              {project.title || t("admin_new_project")}
            </span>
            <span className="studio-proj-meta-line">
              <span>{project.meta}</span>
              <span className="tabular-nums">· {mediaCount}</span>
            </span>
          </div>
        </div>

        <div
          className="studio-proj-row-right"
          onClick={stopDragPropagation}
          onPointerDown={stopDragPropagation}
          onMouseDown={stopDragPropagation}
          onTouchStart={stopDragPropagation}
        >
          {spanControl}
          <button
            type="button"
            className={`studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus${
              project.is_pinned ? " is-accent" : ""
            }`}
            aria-label={project.is_pinned ? t("admin_unpin") : t("admin_pin")}
            title={project.is_pinned ? t("admin_unpin") : t("admin_pin")}
            aria-pressed={Boolean(project.is_pinned)}
            onClick={() => onTogglePin(project)}
          >
            <PinIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={!canReorder || index === 0}
            aria-label={t("admin_move_up")}
            title={t("admin_move_up")}
            onClick={() => onMove(project, -1)}
          >
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={!canReorder || index === total - 1}
            aria-label={t("admin_move_down")}
            title={t("admin_move_down")}
            onClick={() => onMove(project, 1)}
          >
            <ArrowDownIcon />
          </button>
        </div>
      </div>
    );
  }

  return (
    <article
      ref={setNodeRef}
      style={style}
      data-draggable={canReorder ? "true" : undefined}
      className={`studio-proj-card${selected ? " is-selected" : ""}${
        isDragging ? " is-dragging" : ""
      }${isOverlay ? " is-overlay" : ""}`}
      title={canReorder ? t("admin_drag_card_hint") : undefined}
      onClick={() => onSelect(project.id)}
      {...dragProps}
    >
      <div className="studio-proj-card-media">
        {project.image ? (
          <MediaPreview
            src={project.image}
            alt={project.title}
            className="studio-media-contain"
            videoClassName="studio-media-contain"
          />
        ) : (
          <span className="studio-cover-empty">—</span>
        )}
        <span className="studio-proj-card-idx tabular-nums">{indexLabel}</span>
        <span className="studio-proj-card-count tabular-nums">{mediaCount}</span>
      </div>

      <div className="studio-proj-card-body">
        <span className="studio-proj-title-btn">
          {project.title || t("admin_new_project")}
        </span>

        <div className="studio-proj-tags">
          {tags.slice(0, 3).map((tag) => (
            <span key={tag} className="studio-tag-static">
              {t(`filter_${tag}`)}
            </span>
          ))}
        </div>
      </div>

      <div
        className="studio-proj-card-foot"
        onClick={stopDragPropagation}
        onPointerDown={stopDragPropagation}
        onMouseDown={stopDragPropagation}
        onTouchStart={stopDragPropagation}
      >
        <div className="studio-proj-foot-left">
          <span
            className="studio-drag-badge"
            aria-hidden="true"
            title={canReorder ? t("admin_drag") : undefined}
          >
            <GripIcon />
          </span>
          <button
            type="button"
            className={`studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus${
              project.is_pinned ? " is-accent" : ""
            }`}
            aria-label={project.is_pinned ? t("admin_unpin") : t("admin_pin")}
            title={project.is_pinned ? t("admin_unpin") : t("admin_pin")}
            aria-pressed={Boolean(project.is_pinned)}
            onClick={() => onTogglePin(project)}
          >
            <PinIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={!canReorder || index === 0}
            aria-label={t("admin_move_up")}
            title={t("admin_move_up")}
            onClick={() => onMove(project, -1)}
          >
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm ui-press ui-press--on-dark ui-focus"
            disabled={!canReorder || index === total - 1}
            aria-label={t("admin_move_down")}
            title={t("admin_move_down")}
            onClick={() => onMove(project, 1)}
          >
            <ArrowDownIcon />
          </button>
        </div>
        {spanControl}
      </div>
    </article>
  );
}

export function ProjectsWorkspace({
  onToast,
  onOpenExport,
}: {
  onToast: (tone: ToastTone, message: string) => void;
  onOpenExport: () => void;
}) {
  const { t } = useLang();
  const { projects, setProjects, reload, loaded } = useProjects();
  const { siteContent, saveSiteContent } = useSiteContent();

  const [displayOpen, setDisplayOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [view, setView] = useState<BoardView>("board");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [activePinnedDragId, setActivePinnedDragId] = useState<number | null>(null);
  const [activeArchiveDragId, setActiveArchiveDragId] = useState<number | null>(null);
  const [isDrawerViewport, setIsDrawerViewport] = useState(false);

  const viewSegRef = useRef<HTMLDivElement>(null);
  const viewBoardBtnRef = useRef<HTMLButtonElement>(null);
  const viewListBtnRef = useRef<HTMLButtonElement>(null);
  const autoSelectedOnceRef = useRef(false);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Detect <= 1024px drawer viewport.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1024px)");
    const sync = () => setIsDrawerViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Measure view segmented indicator.
  useEffect(() => {
    const container = viewSegRef.current;
    const activeBtn = view === "board" ? viewBoardBtnRef.current : viewListBtnRef.current;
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
  }, [view]);

  // Auto-select first project once loaded on desktop only.
  useEffect(() => {
    if (!loaded || autoSelectedOnceRef.current || projects.length === 0) return;
    autoSelectedOnceRef.current = true;
    if (typeof window !== "undefined" && window.innerWidth > 1024) {
      setSelectedId(projects[0].id);
    }
  }, [loaded, projects]);

  // Close mobile/tablet drawer on Escape.
  useEffect(() => {
    if (!isDrawerViewport || selectedId === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isDrawerViewport, selectedId]);

  const sortedProjects = useMemo(() => sortProjectsList(projects), [projects]);

  const allPinned = useMemo(
    () => sortedProjects.filter((p) => Boolean(p.is_pinned)),
    [sortedProjects],
  );
  const allArchive = useMemo(
    () => sortedProjects.filter((p) => !p.is_pinned),
    [sortedProjects],
  );

  const isFiltered = search.trim().length > 0 || filter !== "all";

  const matchesFilter = (p: Project): boolean => {
    if (filter === "pinned" && !p.is_pinned) return false;
    if (filter !== "all" && filter !== "pinned") {
      const tags = p.tags && p.tags.length > 0 ? p.tags : [p.category];
      if (!tags.includes(filter)) return false;
    }
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = [
        p.title,
        p.meta,
        ...(p.tags ?? [p.category]),
        ...(p.tags ?? [p.category]).map((tag) => t(`filter_${tag}`)),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const visiblePinned = allPinned.filter(matchesFilter);
  const visibleArchive = allArchive.filter(matchesFilter);

  const selectedProject =
    selectedId !== null ? sortedProjects.find((p) => p.id === selectedId) ?? null : null;

  const selectedDisplayIndex = selectedProject
    ? (selectedProject.is_pinned ? allPinned : allArchive).findIndex(
        (p) => p.id === selectedProject.id,
      )
    : 0;

  async function persistDisplay(patch: Partial<typeof siteContent.display>): Promise<boolean> {
    const nextConfig = {
      ...siteContent,
      display: {
        ...siteContent.display,
        ...patch,
      },
    };
    const res = await saveSiteContent(nextConfig);
    if (!res.ok) {
      onToast("error", res.error || t("admin_error_save"));
      return false;
    }
    onToast("success", t("admin_saved"));
    return true;
  }

  async function handleSpanChange(projectId: number, nextSpan: ProjectSpanOverride) {
    const nextOverrides: Record<string, ProjectSpanOverride> = {
      ...siteContent.display.projectSpanOverrides,
    };
    if (nextSpan === "auto") {
      delete nextOverrides[String(projectId)];
    } else {
      nextOverrides[String(projectId)] = nextSpan;
    }
    return persistDisplay({ projectSpanOverrides: nextOverrides });
  }

  async function commitGroupReorder(isPinned: boolean, nextGroup: Project[]) {
    const normalizedGroup = nextGroup.map((p, idx) => ({ ...p, order_index: idx }));
    const otherGroup = isPinned ? allArchive : allPinned;
    const merged = isPinned
      ? [...normalizedGroup, ...otherGroup]
      : [...otherGroup, ...normalizedGroup];

    setProjects(sortProjectsList(merged));

    const res = await sbBatchUpdateProjectOrders(
      normalizedGroup.map((p) => ({ id: p.id, order_index: p.order_index ?? 0 })),
    );
    if (!res.ok) {
      onToast("error", res.error || t("admin_error_save"));
      await reload();
      return;
    }
    onToast("success", t("admin_saved"));
  }

  function handleGroupDragStart(isPinned: boolean, event: DragStartEvent) {
    const id = Number(event.active.id);
    if (isPinned) setActivePinnedDragId(id);
    else setActiveArchiveDragId(id);
  }

  function handleGroupDragEnd(isPinned: boolean, event: DragEndEvent) {
    if (isPinned) setActivePinnedDragId(null);
    else setActiveArchiveDragId(null);

    const { active, over } = event;
    if (!over || active.id === over.id || isFiltered) return;

    const group = isPinned ? allPinned : allArchive;
    const oldIndex = group.findIndex((p) => p.id === active.id);
    const newIndex = group.findIndex((p) => p.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const nextGroup = arrayMove(group, oldIndex, newIndex);
    void commitGroupReorder(isPinned, nextGroup);
  }

  function handleMoveProject(project: Project, dir: -1 | 1) {
    if (isFiltered) return;
    const isPinned = Boolean(project.is_pinned);
    const group = isPinned ? allPinned : allArchive;
    const idx = group.findIndex((p) => p.id === project.id);
    const targetIdx = idx + dir;
    if (idx === -1 || targetIdx < 0 || targetIdx >= group.length) return;
    const nextGroup = arrayMove(group, idx, targetIdx);
    void commitGroupReorder(isPinned, nextGroup);
  }

  async function handleTogglePin(project: Project) {
    const nextPinned = !project.is_pinned;
    const movedProject: Project = { ...project, is_pinned: nextPinned };

    const nextPinnedGroup = (
      nextPinned
        ? [...allPinned, movedProject]
        : allPinned.filter((p) => p.id !== project.id)
    ).map((p, idx) => ({ ...p, order_index: idx }));

    const nextArchiveGroup = (
      nextPinned
        ? allArchive.filter((p) => p.id !== project.id)
        : [movedProject, ...allArchive]
    ).map((p, idx) => ({ ...p, order_index: idx }));

    const merged = [...nextPinnedGroup, ...nextArchiveGroup];
    setProjects(sortProjectsList(merged));

    const res = await sbBatchUpdateProjectOrders(
      merged.map((p) => ({
        id: p.id,
        order_index: p.order_index ?? 0,
        is_pinned: Boolean(p.is_pinned),
      })),
    );
    if (!res.ok) {
      onToast("error", res.error || t("admin_error_save"));
      await reload();
      return;
    }
    onToast("success", t("admin_saved"));
  }

  async function handleCreateProject() {
    if (creating) return;
    setCreating(true);
    const maxOrder = allArchive.reduce((max, p) => Math.max(max, p.order_index ?? -1), -1);
    const res = await sbInsertProject({
      title: t("admin_new_project"),
      meta: "// Брендинг // 2026",
      category: "branding",
      tags: ["branding"],
      image: "",
      gallery: [],
      description: "",
      order_index: maxOrder + 1,
      is_pinned: false,
    });
    setCreating(false);

    if (!res.ok || !res.data) {
      onToast("error", res.error || t("admin_error_create_project"));
      return;
    }
    setProjects((prev) => sortProjectsList([...prev, res.data as Project]));
    setSelectedId(res.data.id);
    onToast("success", t("admin_saved"));
  }

  async function handleReload() {
    if (reloading) return;
    setReloading(true);
    await reload();
    setReloading(false);
    onToast("info", t("admin_saved"));
  }

  function handleSaveSuccess(updated: Project) {
    setProjects((prev) =>
      sortProjectsList(prev.map((p) => (p.id === updated.id ? updated : p))),
    );
  }

  async function handleDeleteProject(projectId: number): Promise<boolean> {
    const res = await sbDeleteProject(projectId);
    if (!res.ok) {
      onToast("error", res.error || t("admin_error_delete_project"));
      return false;
    }

    const remaining = sortedProjects.filter((p) => p.id !== projectId);
    const nextPinned = remaining
      .filter((p) => Boolean(p.is_pinned))
      .map((p, idx) => ({ ...p, order_index: idx }));
    const nextArchive = remaining
      .filter((p) => !p.is_pinned)
      .map((p, idx) => ({ ...p, order_index: idx }));
    const nextAll = [...nextPinned, ...nextArchive];

    setProjects(nextAll);
    setSelectedId(nextAll.length > 0 && !isDrawerViewport ? nextAll[0].id : null);

    await sbBatchUpdateProjectOrders(
      nextAll.map((p) => ({
        id: p.id,
        order_index: p.order_index ?? 0,
        is_pinned: Boolean(p.is_pinned),
      })),
    );
    onToast("success", t("admin_saved"));
    return true;
  }

  const activePinnedDragProject =
    activePinnedDragId !== null
      ? allPinned.find((p) => p.id === activePinnedDragId) ?? null
      : null;
  const activeArchiveDragProject =
    activeArchiveDragId !== null
      ? allArchive.find((p) => p.id === activeArchiveDragId) ?? null
      : null;

  const strategy = view === "board" ? rectSortingStrategy : verticalListSortingStrategy;

  const renderSection = (
    titleKey: string,
    items: Project[],
    isPinned: boolean,
    overlayProject: Project | null,
  ) => (
    <section className="studio-group">
      <div className="studio-group-head">
        <h2 className="studio-group-title">{t(titleKey)}</h2>
        <span className="studio-count tabular-nums">{items.length}</span>
      </div>

      {items.length === 0 ? (
        <p className="studio-empty-box">
          {isFiltered ? t("admin_empty_search") : t("admin_empty_section")}
        </p>
      ) : (
        <DndContext
          id={isPinned ? "pinned-dnd" : "archive-dnd"}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={(e) => handleGroupDragStart(isPinned, e)}
          onDragEnd={(e) => handleGroupDragEnd(isPinned, e)}
          onDragCancel={() => {
            if (isPinned) setActivePinnedDragId(null);
            else setActiveArchiveDragId(null);
          }}
        >
          <SortableContext items={items.map((p) => p.id)} strategy={strategy}>
            <div className={view === "board" ? "studio-proj-grid" : "studio-proj-list"}>
              {items.map((project, idx) => (
                <ProjectCardOrRow
                  key={project.id}
                  project={project}
                  index={idx}
                  total={items.length}
                  view={view}
                  selected={selectedId === project.id}
                  span={siteContent.display.projectSpanOverrides[String(project.id)] ?? "auto"}
                  canReorder={!isFiltered}
                  onSelect={(id) => setSelectedId(id)}
                  onTogglePin={handleTogglePin}
                  onMove={handleMoveProject}
                  onSpanChange={handleSpanChange}
                />
              ))}
            </div>
          </SortableContext>

          <DragOverlay>
            {overlayProject ? (
              <ProjectCardOrRow
                project={overlayProject}
                index={items.findIndex((p) => p.id === overlayProject.id)}
                total={items.length}
                view={view}
                selected={selectedId === overlayProject.id}
                span={
                  siteContent.display.projectSpanOverrides[String(overlayProject.id)] ??
                  "auto"
                }
                canReorder={true}
                isOverlay={true}
                onSelect={() => {}}
                onTogglePin={() => {}}
                onMove={() => {}}
                onSpanChange={() => {}}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
    </section>
  );

  return (
    <div className="studio-workspace">
      {/* Collapsible Site Display Settings Bar */}
      <div className="studio-display-panel">
        <button
          type="button"
          className="studio-display-trigger ui-press ui-press--on-dark ui-focus"
          aria-expanded={displayOpen}
          onClick={() => setDisplayOpen((prev) => !prev)}
        >
          <span className="studio-inline-flex">
            <SlidersIcon />
            <span>{t("admin_display_settings")}</span>
          </span>
          <span className={`studio-chevron${displayOpen ? " is-open" : ""}`} aria-hidden="true">
            +
          </span>
        </button>

        <div className={`studio-accordion${displayOpen ? " is-open" : ""}`}>
          <div className="studio-accordion-inner">
            <div className="studio-display-grid">
              <div className="studio-display-item">
                <span className="studio-label">{t("admin_display_view")}</span>
                <div className="studio-inline-segs" role="group" aria-label={t("admin_display_view")}>
                  <button
                    type="button"
                    className={`studio-seg-btn ui-press ui-press--on-dark ui-focus${
                      siteContent.display.defaultArchiveView === "visual" ? " is-active" : ""
                    }`}
                    aria-pressed={siteContent.display.defaultArchiveView === "visual"}
                    onClick={() => void persistDisplay({ defaultArchiveView: "visual" })}
                  >
                    {t("works_view_visual")}
                  </button>
                  <button
                    type="button"
                    className={`studio-seg-btn ui-press ui-press--on-dark ui-focus${
                      siteContent.display.defaultArchiveView === "index" ? " is-active" : ""
                    }`}
                    aria-pressed={siteContent.display.defaultArchiveView === "index"}
                    onClick={() => void persistDisplay({ defaultArchiveView: "index" })}
                  >
                    {t("works_view_index")}
                  </button>
                </div>
              </div>

              <div className="studio-display-item">
                <label htmlFor="studio-archive-density" className="studio-label">
                  {t("admin_display_density")}
                </label>
                <select
                  id="studio-archive-density"
                  className="studio-select ui-field"
                  value={siteContent.display.archiveGridDensity}
                  onChange={(e) =>
                    void persistDisplay({
                      archiveGridDensity: e.target.value as ArchiveGridDensity,
                    })
                  }
                >
                  <option value="editorial">{t("admin_density_editorial")}</option>
                  <option value="compact">{t("admin_density_compact")}</option>
                  <option value="wide">{t("admin_density_wide")}</option>
                </select>
              </div>

              <div className="studio-display-item studio-display-item--switch">
                <span id="studio-autoplay-lbl" className="studio-label">
                  {t("admin_display_autoplay")}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-labelledby="studio-autoplay-lbl"
                  aria-checked={siteContent.display.stageAutoplay}
                  className="ui-switch ui-focus"
                  onClick={() =>
                    void persistDisplay({
                      stageAutoplay: !siteContent.display.stageAutoplay,
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="studio-toolbar">
        <div className="studio-toolbar-search">
          <SearchIcon className="studio-search-icon" />
          <input
            type="search"
            className="studio-input studio-search-input ui-field"
            placeholder={t("admin_search_projects")}
            aria-label={t("admin_search_projects")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="studio-toolbar-actions">
          <div
            ref={viewSegRef}
            className="ui-segmented studio-view-seg"
            role="group"
            aria-label={t("admin_view_board")}
          >
            <span className="ui-segmented__indicator" aria-hidden="true" />
            <button
              ref={viewBoardBtnRef}
              type="button"
              className="studio-view-seg-btn ui-focus"
              aria-pressed={view === "board"}
              onClick={() => setView("board")}
            >
              <GridIcon />
              <span>{t("admin_view_board")}</span>
            </button>
            <button
              ref={viewListBtnRef}
              type="button"
              className="studio-view-seg-btn ui-focus"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <ListIcon />
              <span>{t("admin_view_list")}</span>
            </button>
          </div>

          <button
            type="button"
            className="studio-btn studio-btn--ghost ui-press ui-press--on-dark ui-focus"
            onClick={onOpenExport}
          >
            <DownloadIcon />
            <span>{t("admin_export")}</span>
          </button>

          <button
            type="button"
            className="studio-btn studio-btn--ghost ui-press ui-press--on-dark ui-focus"
            disabled={reloading}
            onClick={handleReload}
          >
            <RefreshIcon />
            <span>{t("admin_reset")}</span>
          </button>

          <button
            type="button"
            className="studio-btn studio-btn--primary ui-press ui-focus"
            disabled={creating}
            onClick={handleCreateProject}
          >
            <PlusIcon />
            <span>{t("admin_add_project")}</span>
          </button>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="studio-filter-strip fx-scroll-fade" role="group" aria-label={t("admin_field_category")}>
        <button
          type="button"
          className={`studio-filter-chip ui-press ui-press--on-dark ui-focus${
            filter === "all" ? " is-active" : ""
          }`}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          <span>{t("admin_filter_all")}</span>
          <span className="tabular-nums">{sortedProjects.length}</span>
        </button>

        <button
          type="button"
          className={`studio-filter-chip ui-press ui-press--on-dark ui-focus${
            filter === "pinned" ? " is-active" : ""
          }`}
          aria-pressed={filter === "pinned"}
          onClick={() => setFilter("pinned")}
        >
          <PinIcon />
          <span>{t("admin_filter_pinned")}</span>
          <span className="tabular-nums">{allPinned.length}</span>
        </button>

        {CATEGORIES.map((cat) => (
          <button
            key={cat.value}
            type="button"
            className={`studio-filter-chip ui-press ui-press--on-dark ui-focus${
              filter === cat.value ? " is-active" : ""
            }`}
            aria-pressed={filter === cat.value}
            onClick={() => setFilter(cat.value)}
          >
            {t(cat.i18nKey)}
          </button>
        ))}
      </div>

      {/* Split Layout: Board/List + Sticky Inspector */}
      <div className={`studio-split${selectedProject && !isDrawerViewport ? " has-inspector" : ""}`}>
        <div className="studio-split-main">
          {!loaded ? (
            <div className="studio-skeleton-grid" aria-busy="true">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="studio-skeleton-card" />
              ))}
            </div>
          ) : (
            <>
              {renderSection(
                "admin_section_pinned",
                visiblePinned,
                true,
                activePinnedDragProject,
              )}
              {renderSection(
                "admin_section_archive",
                visibleArchive,
                false,
                activeArchiveDragProject,
              )}
            </>
          )}
        </div>

        {/* Desktop sticky inspector */}
        {!isDrawerViewport ? (
          selectedProject ? (
            <div className="studio-inspector-col">
              <ProjectInspector
                project={selectedProject}
                displayIndex={Math.max(0, selectedDisplayIndex)}
                spanOverride={
                  siteContent.display.projectSpanOverrides[String(selectedProject.id)] ??
                  "auto"
                }
                onSaveSuccess={handleSaveSuccess}
                onSaveSpan={handleSpanChange}
                onDelete={handleDeleteProject}
                onClose={() => setSelectedId(null)}
                onToast={onToast}
              />
            </div>
          ) : (
            <div className="studio-inspector-col studio-inspector-placeholder">
              <span>{t("admin_select_project")}</span>
            </div>
          )
        ) : null}
      </div>

      {/* Tablet/Mobile slide-over drawer */}
      {isDrawerViewport && selectedProject ? (
        <>
          <div
            className="studio-drawer-backdrop"
            aria-hidden="true"
            onClick={() => setSelectedId(null)}
          />
          <div
            className="studio-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={selectedProject.title}
          >
            <ProjectInspector
              project={selectedProject}
              displayIndex={Math.max(0, selectedDisplayIndex)}
              spanOverride={
                siteContent.display.projectSpanOverrides[String(selectedProject.id)] ??
                "auto"
              }
              onSaveSuccess={handleSaveSuccess}
              onSaveSpan={handleSpanChange}
              onDelete={handleDeleteProject}
              onClose={() => setSelectedId(null)}
              onToast={onToast}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
