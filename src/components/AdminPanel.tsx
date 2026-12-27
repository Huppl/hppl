"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { useLang } from "@/lib/i18n";
import { CATEGORIES } from "@/data/site";
import type { Contact, GalleryItem, Project } from "@/lib/types";
import { MediaPreview } from "./MediaPreview";
import { readMedia, SortList, SortRow, StudioMedia, type Frame, type Media } from "./StudioMedia";
import {
  sbDeleteContact, sbDeleteProject, sbFetchContacts, sbFetchLaboratory, sbFetchProjects,
  sbInsertContact, sbInsertProject, sbIsAuthenticated, sbSaveLaboratory, sbSignIn, sbSignOut,
  sbUpdateContact, sbUpdateProject, sbUploadImage, supabaseEnabled,
} from "@/lib/supabase";

type Tab = "projects" | "laboratory" | "contact";
const tabs: Tab[] = ["projects", "laboratory", "contact"];
const order = (a: Project, b: Project) =>
  Number(!!b.is_pinned) - Number(!!a.is_pinned) ||
  (a.order_index ?? 0) - (b.order_index ?? 0) || a.id - b.id;

function validUrl(value: string, contact = false) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ||
      (contact && ["tel:", "mailto:"].includes(url.protocol) && !!url.pathname);
  } catch { return false; }
}

export function AdminPanel() {
  const { t, lang, setLang } = useLang();
  const [session, setSession] = useState<"checking" | "login" | "editor">("checking");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    sbIsAuthenticated().then(ok => setSession(ok ? "editor" : "login")).catch(() => setSession("login"));
  }, []);
  return <main className="studio" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
    {session === "editor" ? <Workspace logout={() => setSession("login")} /> :
      <div className="studio-login">
        {session === "checking" ? <p>{t("studio_load")}</p> :
          <form onSubmit={async e => {
            e.preventDefault();
            const password = String(new FormData(e.currentTarget).get("password"));
            setBusy(true);
            setFailed(false);
            try {
              const { error } = await sbSignIn(password);
              if (error) setFailed(true);
              else setSession("editor");
            } catch { setFailed(true); }
            finally { setBusy(false); }
          }}>
            <div className="studio-line"><a href="/" className="studio-mark">HPL</a>
              <button type="button" onClick={() => setLang(lang === "ru" ? "en" : "ru")}>{lang === "ru" ? "EN" : "RU"}</button>
            </div>
            <h1>{t("admin_auth_title")}</h1>
            {supabaseEnabled ? <>
              <label>{t("admin_auth_prompt")}<input type="password" autoComplete="current-password" name="password" required /></label>
              <button className="studio-save" disabled={busy}>{busy ? t("studio_load") : t("admin_auth_btn")} →</button>
              {failed && <p role="alert">{t("studio_signError")}</p>}
            </> : <p>{t("studio_noAuth")}</p>}
          </form>}
      </div>}
  </main>;
}

function Workspace({ logout }: { logout: () => void }) {
  const { lang, setLang, t } = useLang();
  const [tab, setTab] = useState<Tab>("projects");
  const [list, setList] = useState<Project[]>([]);
  const [query, setQuery] = useState("");
  const [project, setProject] = useState<Project>();
  const [creating, setCreating] = useState(false);
  const [media, setMedia] = useState<Media>({ frames: [] });
  const [lab, setLab] = useState("");
  const [originalLab, setOriginalLab] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contact, setContact] = useState<Contact>();
  const [addingContact, setAddingContact] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const uploaded = useRef(new WeakMap<File, string>());
  const editor = useRef<HTMLDivElement>(null);

  function clearStatus() { setError(""); setMessage(""); }
  function edit() { setDirty(true); clearStatus(); }
  const select = useCallback((p?: Project, fresh = false) => {
    setError(""); setMessage("");
    setProject(p);
    setCreating(fresh);
    setMedia(p ? readMedia(p) : { frames: [] });
    setDirty(fresh);
    editor.current?.scrollTo(0, 0);
  }, []);
  function canLeave() { return !busy && (!dirty || confirm(t("studio_lose"))); }
  function reset() {
    select(creating ? list[0] : list.find(p => p.id === project?.id));
    setLab(originalLab);
    setContact(undefined);
    setAddingContact(false);
    setExpanded(false);
  }

  useEffect(() => {
    if (!dirty && !busy) return;
    function protect(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true; }
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty, busy]);

  useEffect(() => {
    let current = true;
    setState("loading");
    async function read() {
      if (tab === "projects") {
        const rows = await sbFetchProjects(true);
        if (current) { setList(rows); select(rows[0]); }
      } else if (tab === "laboratory") {
        const row = await sbFetchLaboratory(true);
        if (current) { setLab(row.content ?? ""); setOriginalLab(row.content ?? ""); }
      } else {
        const rows = await sbFetchContacts(true);
        if (current) setContacts(rows);
      }
      if (current) setState("ready");
    }
    read().catch(() => { if (current) setState("failed"); });
    return () => { current = false; };
  }, [tab, revision, select]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); clearStatus();
    try { await action(); }
    catch { setError(t("admin_error_save")); setMessage(""); }
    finally { setBusy(false); }
  }

  function patch(fields: Partial<Project>) {
    if (project) { setProject({ ...project, ...fields }); edit(); }
  }

  async function saveProject(p: Project) {
    if (!p.title.trim()) return setError(t("studio_missing"));
    const external = p.external_url?.trim() ?? "";
    if (external && !validUrl(external)) return setError(t("studio_badlink"));
    const image = media.cover?.url.trim() ?? "";
    if (image && !validUrl(image) && !/^\/(?!\/)/.test(image)) return setError(t("studio_badlink"));

    const pending = [...(media.cover ? [media.cover] : []), ...media.frames]
      .filter(f => f.file && !uploaded.current.has(f.file));
    const failed: string[] = [];
    let cursor = 0, count = 0;
    async function worker() {
      while (cursor < pending.length) {
        const frame = pending[cursor++];
        const file = frame.file!;
        try {
          const result = await sbUploadImage(file, frame === media.cover ? "covers" : "gallery");
          if (!result.url) throw new Error();
          uploaded.current.set(file, result.url);
          count++;
          setMessage(t("studio_loadFiles") + " " + count + " / " + pending.length);
        } catch { failed.push(file.name); }
      }
    }
    if (pending.length) setMessage(t("studio_loadFiles") + " 0 / " + pending.length);
    await Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker));
    setMessage("");
    if (failed.length) return setError(t("studio_failed") + " " + failed.join(", "));

    function resolve(f: Frame): GalleryItem {
      const url = f.file ? uploaded.current.get(f.file)! : f.url.trim();
      return { url, uploadedAt: f.uploadedAt, name: f.name?.trim() || undefined };
    }
    const cover = media.cover && resolve(media.cover);
    const gallery = media.frames.map(resolve);
    // ProjectDetail includes the cover once, deduplicating by URL.
    if (cover?.name) gallery.unshift(cover);
    const fields: Partial<Project> = {
      title: p.title.trim(), description: p.description ?? "", meta: p.meta ?? "",
      category: p.category, tags: p.tags, is_pinned: !!p.is_pinned,
      image: cover?.url ?? "", gallery,
      ...(external || p.external_url != null ? { external_url: external || null } : {}),
    };
    let saved: Project | null;
    if (creating) saved = await sbInsertProject({ ...fields, order_index: p.order_index });
    else saved = await sbUpdateProject(p.id, fields) ? { ...p, ...fields } : null;
    if (!saved) return setError(t(creating ? "admin_error_create_project" : "admin_error_save"));
    setList([...list.filter(row => row.id !== saved.id), saved].sort(order));
    setProject(saved); setMedia(readMedia(saved)); setCreating(false);
    setQuery(""); setDirty(false); setMessage(t("studio_saved"));
  }

  async function save() {
    if (tab === "projects" && project) return saveProject(project);
    if (tab === "laboratory") {
      if (!await sbSaveLaboratory(lab)) return setError(t("admin_error_save"));
      setOriginalLab(lab);
    }
    if (tab === "contact" && contact) {
      const fields = { label: contact.label.trim(), url: contact.url.trim() };
      if (!fields.label || !validUrl(fields.url, true)) return setError(t("studio_badContact"));
      const updated = addingContact ? await sbInsertContact(fields)
        : await sbUpdateContact(contact.id, fields) ? { ...contact, ...fields } : null;
      if (!updated) return setError(t("admin_error_save"));
      setContacts(addingContact ? [...contacts, updated] : contacts.map(c => c.id === updated.id ? updated : c));
      setContact(undefined); setAddingContact(false);
    }
    setDirty(false); setMessage(t("studio_saved"));
  }

  async function reorder(from: number, to: number) {
    if (dirty || query || !!list[from].is_pinned !== !!list[to].is_pinned) {
      setError(t("studio_sort")); return;
    }
    const next = arrayMove(list, from, to).map((p, i) => ({ ...p, order_index: i }));
    setList(next);
    const changes = next.filter(p => p.order_index !== list.find(row => row.id === p.id)?.order_index);
    const results = await Promise.allSettled(changes.map(p => sbUpdateProject(p.id, { order_index: p.order_index })));
    if (results.some(r => r.status === "rejected" || !r.value)) {
      try {
        const actual = await sbFetchProjects(true);
        setList(actual); select(actual.find(row => row.id === project?.id) ?? actual[0]);
        setError(t("studio_sortError"));
      } catch { setState("failed"); }
    } else {
      setProject(next.find(p => p.id === project?.id));
      setMessage(t("studio_saved"));
    }
  }

  function add() {
    if (creating) { setExpanded(true); return; }
    if (!canLeave()) return;
    select({ id: -1, title: "", category: "3d", tags: ["3d"], meta: "", description: "",
      image: "", order_index: Math.max(-1, ...list.map(p => p.order_index ?? 0)) + 1 }, true);
    setExpanded(true); setQuery("");
  }
  function exportCode() {
    const a = document.createElement("a");
    const content = "export const PROJECTS_DEFAULT = " + JSON.stringify(list, null, 2) + ";";
    a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    a.download = "projects.ts"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const needle = query.trim().toLowerCase();
  const visible = list.filter(p => [p.title, p.meta, ...(p.tags ?? [p.category]).flatMap(tag => [tag,t("filter_"+tag)])]
    .join(" ").toLowerCase().includes(needle));
  const tags = project?.tags?.length ? project.tags : project ? [project.category] : [];
  const controls = <div className="studio-savebar">
    <div role={error ? "alert" : "status"}>{error || message || (busy ? t("studio_saving") : dirty ? t("studio_dirty") : "")}</div>
    {dirty && <button onClick={reset} disabled={busy}>{t("studio_discard")}</button>}
    <button className="studio-save ui-press" onClick={() => run(save)} disabled={!dirty || busy}>
      {busy ? t("studio_saving") : t("studio_save")}
    </button>
  </div>;

  return <>
    <header className="studio-head">
      <a className="studio-mark" href="/" target="_blank" rel="noopener">HPL</a>
      <nav>{tabs.map(k => <button key={k} aria-pressed={tab === k} disabled={busy}
        onClick={() => { if (tab !== k && canLeave()) { reset(); setState("loading"); setTab(k); } }}>
        {t("admin_"+k)}
      </button>)}</nav>
      <a href="/" target="_blank" rel="noopener" className="studio-site">{t("studio_site")} ↗</a>
      <button onClick={() => setLang(lang === "ru" ? "en" : "ru")}>{lang === "ru" ? "EN" : "RU"}</button>
      <button disabled={busy} onClick={() => { if (canLeave()) run(async () => { await sbSignOut(); logout(); }); }}>{t("studio_out")}</button>
    </header>
    {state !== "ready" ? <div className="studio-login">
      {state === "loading" ? t("studio_load") : <div><p>{t("studio_loadError")}</p>
        <button onClick={() => setRevision(revision+1)}>{t("studio_retry")}</button></div>}
    </div> : tab === "projects" ? <div className={"studio-body" + (expanded && project ? " is-editing" : "")}>
      <aside>
        <div className="studio-line"><h2>{t("admin_projects")} <small>{list.length}</small></h2>
          <button className="studio-add" onClick={add} aria-label={t("admin_add_project")} title={t("admin_add_project")} disabled={busy}>＋</button>
        </div>
        <input type="search" aria-label={t("studio_search")} placeholder={t("studio_search")} value={query} onChange={e => setQuery(e.target.value)} />
        {creating && <button className="studio-draft" onClick={() => setExpanded(true)}>
          {t("studio_draft")} · {project?.title || t("admin_new_project")} →
        </button>}
        <div className="studio-list">
          {!visible.length && <small>{t(list.length ? "studio_empty" : "studio_blank")}</small>}
          <SortList vertical ids={visible.map(p => String(p.id))} move={(a,b) => run(() => reorder(a,b))}>
            {visible.map(p => <SortRow id={String(p.id)} className={"studio-row"+(p.id === project?.id ? " selected" : "")}
              key={p.id} locked={busy || dirty || !!query}>
              <button disabled={busy} onClick={() => {
                if (p.id !== project?.id) { if (!canLeave()) return; select(p); }
                setExpanded(true);
              }}>
                <span className="studio-mini"><MediaPreview src={p.image} alt="" autoPlay={false} /></span>
                <span><strong>{p.title}</strong><small>{p.meta || (p.tags ?? []).map(tag => t("filter_"+tag)).join(" · ")}</small></span>
                {p.is_pinned && <span className="studio-star" aria-label={t("studio_pin")}>★</span>}
              </button>
            </SortRow>)}
          </SortList>
        </div>
        <small>{t("studio_sort")}</small>
        <div className="studio-tools">
          <button disabled={busy || dirty} onClick={exportCode}>{t("admin_export")}</button>
          <button disabled={busy} onClick={() => { if (canLeave()) { reset(); setRevision(revision+1); } }}>{t("studio_refresh")}</button>
        </div>
        {error && <div className="studio-mobile" role="alert">{error}</div>}
      </aside>
      {project ? <div className="studio-scroll" ref={editor}>
        <div className="studio-toolbar">
          <button className="studio-mobile" disabled={busy} onClick={() => setExpanded(false)}>← {t("studio_back")}</button>
          {creating ? <span>{t("admin_new_project")}</span> :
            <a href={"/project/"+project.id} target="_blank" rel="noopener">{t("studio_open")} ↗</a>}
          {controls}
        </div>
        <fieldset disabled={busy} key={project.id} className="studio-editor">
          <div className="studio-title">
            <input aria-label={t("admin_field_title")} placeholder={t("admin_new_project")} value={project.title}
              onChange={e => patch({ title: e.target.value })} />
            <button aria-pressed={!!project.is_pinned} onClick={() => patch({ is_pinned: !project.is_pinned })}>
              {project.is_pinned ? "★ " + t("studio_pin") : "☆ " + t("studio_pinned")}
            </button>
          </div>
          <StudioMedia media={media} locked={busy} error={setError} change={m => { edit(); setMedia(m); }} />
          <div className="studio-fields">
            <label>{t("studio_meta")}<input value={project.meta ?? ""} placeholder="// Branding // 2026" onChange={e => patch({ meta: e.target.value })} /></label>
            <label>{t("studio_link")}<input type="url" placeholder="https://" value={project.external_url ?? ""} onChange={e => patch({ external_url: e.target.value })}/></label>
            <div className="studio-tags">
              {CATEGORIES.map(c => {
                const active = tags.includes(c.value);
                return <button key={c.value} aria-pressed={active} onClick={() => {
                  const next = active ? tags.filter(tag => tag !== c.value) : [...tags,c.value];
                  if (next.length) patch({ tags: next, category: next[0] });
                }}>{t(c.i18nKey)}</button>;
              })}
            </div>
            <label>{t("studio_desc")}<textarea rows={5} value={project.description ?? ""} onChange={e => patch({ description: e.target.value })} /></label>
          </div>
          {!creating && <button className="studio-danger" onClick={() => {
            if (confirm(t("studio_confirm")+"\n"+project.title)) run(async () => {
              if (!await sbDeleteProject(project.id)) return setError(t("admin_error_delete_project"));
              const remaining = list.filter(p => p.id !== project.id);
              setList(remaining); select(remaining[0]); setExpanded(false); setQuery("");
            });
          }}>{t("studio_remove")}</button>}
        </fieldset>
      </div> : <div className="studio-login"><button onClick={add}>{t("admin_add_project")}</button></div>}
    </div> : <div className="studio-secondary">
      <h2>{t("admin_"+tab)}</h2>
      {controls}
      <fieldset disabled={busy}>
        {tab === "laboratory" ? <label>{t("admin_laboratory_note")}
          <textarea rows={12} value={lab} onChange={e => { setLab(e.target.value); edit(); }} />
        </label> : <>
          {contacts.map(c => <div key={c.id} className="studio-line">
            <button onClick={() => { if (canLeave()) { setAddingContact(false); setContact(c); setDirty(false); clearStatus(); } }}>
              {c.label} <small>{c.url}</small>
            </button>
            <button className="studio-danger" disabled={dirty} onClick={() => {
              if (confirm(t("studio_confirm")+"\n"+c.label)) run(async () => {
                if (!await sbDeleteContact(c.id)) return setError(t("admin_error_delete_contact"));
                setContacts(contacts.filter(row => row.id !== c.id)); setContact(undefined);
              });
            }}>{t("admin_delete_title")}</button>
          </div>)}
          <button onClick={() => { if (canLeave()) { setAddingContact(true); setContact({ id: -1, label:"", url:"" }); edit(); } }}>{t("admin_contact_add")}</button>
          {contact && <>
            <label>{t("admin_contact_name")}<input value={contact.label} onChange={e => { setContact({ ...contact, label: e.target.value }); edit(); }} /></label>
            <label>{t("studio_urlContact")}<input value={contact.url} onChange={e => { setContact({ ...contact, url: e.target.value }); edit(); }} /></label>
          </>}
        </>}
      </fieldset>
    </div>}
  </>;
}
