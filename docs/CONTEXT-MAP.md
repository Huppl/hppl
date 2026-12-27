# CONTEXT MAP

> **Read this first.** It's the index to everything an agent needs to work on
> this repo. Each area has a `CONTEXT.md` that goes deep. Open the ones your task
> touches **before** you edit code — and **update them when you change that area**
> (see "The contract" below).

## What this project is

`hhppll.online` — personal portfolio site ("HPL // Visual Research", Matvey
Lukin). **Next.js 16** (App Router, React 19, TypeScript, Tailwind 4). Content is
bilingual RU/EN. Project/laboratory/contact data comes from **Supabase** with a
static fallback in `src/data/`. Visual system is specified in
[`DESIGN.md`](../DESIGN.md) ("Kinetic Poster × Live Darkroom Stage"). Deployed
to a **K3s + Traefik + ArgoCD** VPS as a Docker image.

## Where things live

| Area | Doc | Covers |
|------|-----|--------|
| Design spec | [DESIGN.md](../DESIGN.md) | Direction card, obsidian + crimson tokens, typography, spacing, motion, signature effects |
| Frontend app | [docs/frontend/CONTEXT.md](./frontend/CONTEXT.md) | App Router routes, `src/styles/*`, components, interaction kit, i18n, client/server split |
| Data & admin | [docs/data/CONTEXT.md](./data/CONTEXT.md) | Supabase schema, `SiteContentConfig` v2, static fallback, Admin Studio, API routes |
| Security | [docs/SECURITY.md](./SECURITY.md) | Audit findings, headers/CSP, CSRF/rate-limit auth routes, upload/URL hardening, `security:check`, Supabase RLS checklist |
| Deployment | [docs/deployment/CONTEXT.md](./deployment/CONTEXT.md) | Docker, Helm chart, ArgoCD, Traefik/TLS, CI, DNS, how to ship |

## Quick map of the tree

```text
DESIGN.md                 normative visual & interaction specification
src/
  app/
    layout.tsx            next/font/local fonts, LanguageProvider, InteractionInit, GrainOverlay
    globals.css           Tailwind 4 entry + imports src/styles/*
    robots.ts             blocks /admin and /api from crawlers
    page.tsx              home: Hud + Kinetic Poster Hero + Works (Stage & Archive) + Laboratory + Contact
    fresh/page.tsx        /fresh: full-color chronological contact sheet (3/2/1 cols)
    project/[id]/page.tsx /project/[id]: <ProjectDetail> case study, gallery, Lightbox, Prev/Next
    admin/page.tsx        /admin: Darkroom Admin Studio inside ProjectsProvider + SiteContentProvider
    api/admin/            server-side login (CSRF + rate limit), logout, security-check (Bearer JWT)
    fonts/                NonBureau Extended / NonBureau / NeutralFace (plus unused Geologica.ttf)
  styles/
    tokens.css            palette, scales, --header-h (56px), radii, motion springs, rail-seam, grain
    interaction.css       .ui-press, .ui-focus, .ui-link, .ui-dim, .ui-magnetic, .hud-scroll-gauge, controls, hover/scroll fx
    home.css              home page styles (Hero, Live Darkroom Stage, Archive, About, Contact)
    editorial.css         /project/[id] & /fresh styles, Lightbox, skeletons
    admin.css             /admin Darkroom Studio workspace, inspector, dropzones, security diagnostics
  components/             InteractionInit, RevealObserver, Hud, Hero, Works, Laboratory, Contact,
                          ProjectDetail, MediaPreview, AdminPanel, CardErrorBoundary, GrainOverlay
  components/admin/       AdminAuthGate, ProjectsWorkspace, ProjectInspector, MediaDropzone,
                          AboutDisciplinesTab, CollaborationTab, SecurityTab, AdminToast, AdminIcons
  lib/                    i18n, translations, typograf, security, server-security, supabase,
                          site-content, site-store, projects-store, types
  data/                   projects.ts (static fallback), site.ts (categories, defaults)
scripts/security-check.mjs static security audit run in CI
supabase/security-rls.sql  copy-paste Supabase PostgreSQL & Storage RLS lockdown SQL
legacy/                   ORIGINAL static HTML/CSS/JS — reference only, not built
k8s/                      Helm chart (helm/hppl) + ArgoCD Application (argocd)
docs/                     you are here
Dockerfile, .github/workflows/ci.yml, .github/workflows/deploy.yml
```

## The contract (why this map exists)

This repo is maintained largely by AI agents. To keep them effective:

1. **Before editing** an area, read its `CONTEXT.md`.
2. **After a change that makes a `CONTEXT.md` wrong** (new component, changed data
   flow, new env var, changed deploy step), update that `CONTEXT.md` in the **same
   change**. Treat stale docs as a bug.
3. If you add a whole new area, add a `CONTEXT.md` for it and a row to the table
   above.

Keep docs short and true. A wrong doc is worse than no doc.
