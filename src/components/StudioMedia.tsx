"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
} from "@dnd-kit/core";
import {
  arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, SortableContext,
  useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useLang } from "@/lib/i18n";
import type { GalleryItem, Project } from "@/lib/types";
import { isVideoUrl } from "./MediaPreview";

export type Frame = GalleryItem & { key: string; file?: File };
export type Media = { cover?: Frame; frames: Frame[] };

export function readMedia(p: Project): Media {
  const items = (p.gallery ?? []).map((g, index) => ({ ...g, key: "g" + index }));
  const cover = p.image ? items.find(g => g.url === p.image) ??
    { key: "cover", url: p.image, uploadedAt: p.created_at ?? "" } : undefined;
  return { cover, frames: items.filter(g => g.url !== p.image) };
}

export function SortList({ ids, vertical, move, children }: {
  ids: string[]; vertical?: boolean; move: (from: number, to: number) => void; children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id)), to = ids.indexOf(String(over.id));
    if (from >= 0 && to >= 0) move(from, to);
  }}>
    <SortableContext items={ids} strategy={vertical ? verticalListSortingStrategy : rectSortingStrategy}>
      {children}
    </SortableContext>
  </DndContext>;
}

export function SortRow({ id, className, children, locked }: {
  id: string; className: string; children: ReactNode; locked?: boolean;
}) {
  const { t } = useLang();
  const [entered, setEntered] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !!locked });
  return <div ref={setNodeRef} className={className} data-enter={entered ? undefined : ""}
    onAnimationEnd={e => { if (e.animationName === "studio-shutter") setEntered(true); }} style={{
    transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 5 : undefined,
  }}>
    <button ref={setActivatorNodeRef} className="studio-grip" title={t("admin_drag")}
      aria-label={t("admin_drag")} disabled={locked} {...attributes} {...listeners}>
      <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden>
        {[5, 10, 15].flatMap(y => [5, 11].map(x => <circle key={x+"-"+y} cx={x} cy={y} r="1.25" />))}
      </svg>
    </button>
    {children}
  </div>;
}

function Thumb({ frame, large }: { frame: Frame; large?: boolean }) {
  const [preview, setPreview] = useState("");
  const { file, url, name } = frame;
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const src = file ? preview : url;
  if (!src) return null;
  return (file ? file.type.startsWith("video/") : isVideoUrl(url))
    ? <video src={src} muted playsInline controls={large} preload="metadata" />
    : <img src={src} alt={name ?? ""} loading={large ? "eager" : "lazy"} draggable={false} />;
}

const formats = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "video/mp4", "video/webm"];

function Picker({ onFiles, multiple, children, className = "" }: {
  onFiles: (files: File[]) => void; multiple?: boolean; children: ReactNode; className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return <>
    <input hidden ref={input} type="file" multiple={multiple} accept={formats.join(",")}
      onChange={e => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    <button className={className + (over ? " is-over" : "")} onClick={() => input.current?.click()}
      onDragOver={e => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)); }}>
      {children}
    </button>
  </>;
}

export function StudioMedia({ media, change, error, locked }: {
  media: Media; change: (m: Media) => void; error: (message: string) => void; locked: boolean;
}) {
  const { t } = useLang();
  const { cover, frames } = media;
  const [zoom, setZoom] = useState(0);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const all = cover ? [cover, ...frames] : frames;
  const current = all[zoom];

  function inspect(frame: Frame) {
    setOpen(true);
    setZoom(all.indexOf(frame));
    dialog.current?.showModal();
  }
  function patch(index: number, frame?: Frame) {
    if (index < 0) change({ cover: frame, frames });
    else change({ cover, frames: frames.flatMap((f, i) => i !== index ? [f] : frame ? [frame] : []) });
  }
  function select(files: File[], index?: number) {
    if (!files.length || locked) return;
    if (index !== undefined && files.length !== 1) return error(t("studio_single"));
    const invalid = files.filter(f => !formats.includes(f.type) || !f.size);
    const added = files.filter(f => !invalid.includes(f)).map(file => ({
      file, url: "", key: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ""),
      uploadedAt: new Date().toISOString(),
    }));
    if (added.length && index !== undefined) {
      const old = index === -1 ? cover : frames[index];
      patch(index, { ...added[0], name: old?.name || added[0].name });
    } else if (added.length) {
      change({ cover: cover ?? added.shift(), frames: [...frames, ...added] });
    }
    if (invalid.length) error(t("studio_invalid") + " · " + invalid.map(f => f.name).join(", "));
  }
  function tile(frame: Frame, index: number) {
    return <>
      <button className="studio-thumb" aria-label={t("studio_preview")} onClick={() => inspect(frame)}>
        <Thumb frame={frame} />
        {index >= 0 && <span className="studio-counter">{String(index + 1).padStart(2, "0")}</span>}
      </button>
      <input className="studio-caption" aria-label={t("studio_filename")}
        value={frame.name ?? ""} placeholder={t("studio_filename")}
        onChange={e => patch(index, { ...frame, name: e.target.value })} />
      <div className="studio-tools">
        <Picker onFiles={files => select(files, index)}>{t("studio_replace")}</Picker>
        {index >= 0 && <button onClick={() => change({
          cover: frame, frames: frames.flatMap((f, i) => i !== index ? [f] : cover ? [cover] : []),
        })}>{t("studio_use")}</button>}
        <button className="studio-remove" aria-label={t("admin_remove_image")} title={t("admin_remove_image")}
          onClick={() => patch(index)}>×</button>
      </div>
    </>;
  }
  return <section className="studio-media">
    <div className="studio-cover">
      <h3>{t("studio_cover")}</h3>
      {cover ? tile(cover, -1) :
        <Picker className="studio-drop" onFiles={files => select(files, -1)}>＋ {t("studio_choose")}</Picker>}
      <details>
        <summary>{t("studio_url")}</summary>
        <input aria-label={t("studio_url")} placeholder="https://" value={cover?.url ?? ""}
          onChange={e => patch(-1, e.target.value ? { key: "remote", url: e.target.value, uploadedAt: "", name: cover?.name } : undefined)} />
      </details>
    </div>
    <div className="studio-gallery">
      <h3>{t("gallery_title")} <small>{String(frames.length).padStart(2, "0")}</small></h3>
      <Picker multiple className="studio-drop" onFiles={files => select(files)}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5"/>
        </svg>
        <span>{t("studio_drop")}</span><small>{t("studio_formats")}</small>
      </Picker>
      <SortList ids={frames.map(f => f.key)} move={(a,b) => change({ cover, frames: arrayMove(frames,a,b) })}>
        <div className="studio-grid">
          {frames.map((f, i) => <SortRow key={f.key} id={f.key} className="studio-tile" locked={locked}>
            {tile(f, i)}
          </SortRow>)}
        </div>
      </SortList>
    </div>
    <dialog ref={dialog} aria-label={t("studio_preview")} onClose={() => {
      setOpen(false);
    }} onKeyDown={e => {
      if (e.key === "ArrowRight") setZoom((zoom+1)%all.length);
      if (e.key === "ArrowLeft") setZoom((zoom+all.length-1)%all.length);
    }}>
      {current && open && <div className="studio-zoom">
        <Thumb key={current.key} frame={current} large />
        <div className="studio-tools">
          <button aria-label={t("studio_prev")} onClick={() => setZoom((zoom+all.length-1)%all.length)}>←</button>
          <span>{zoom+1} / {all.length}　{current.name}</span>
          <button aria-label={t("studio_next")} onClick={() => setZoom((zoom+1)%all.length)}>→</button>
          <button aria-label={t("studio_close")} onClick={() => dialog.current?.close()}>×</button>
        </div>
      </div>}
    </dialog>
  </section>;
}
