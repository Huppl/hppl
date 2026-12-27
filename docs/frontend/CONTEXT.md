# CONTEXT — Frontend

Next.js 16 app (App Router, React 19, TypeScript strict, Tailwind 4). Normative visual and interaction spec lives in [`DESIGN.md`](../../DESIGN.md).

> Update this file when you add/rename a component, change the client/server
> split, touch i18n, or change the styling system.

## Routes (`src/app/`)

- `src/app/layout.tsx` — root server layout. Loads local foundry fonts via `next/font/local` (`display: "swap"`), wraps children in `LanguageProvider`, mounts `<InteractionInit />`, `<RevealObserver />`, and `<GrainOverlay />`, sets metadata.
- `src/app/page.tsx` — home page inside `ProjectsProvider` and `SiteContentProvider`: `Hud → Hero → Works → Laboratory → Contact`.
- `src/app/project/[id]/page.tsx` — client wrapper reading `id` via `useParams` and rendering `<ProjectDetail id={Number(id)} />`.
- `src/app/fresh/page.tsx` — **projects-only** chronological feed (one card per project, no individual gallery slides). Sorted newest-first by upload timestamp `created_at` (fallback cover filename epoch ms, then `updated_at`, then `project.id` desc). Dynamic aspect-aware dense grid (`3`/`2`/`1` cols; wide covers `ratio >= 1.28` span 2 columns on `>=640px`), edge-to-edge full-color media with hover zoom, flush unboxed caption (title, locale-aware `<time>` in `ru-RU` / `en-US`, normalized disciplines), `data-reveal="fade-up"` wrappers, loading skeleton, empty state, and `<CardErrorBoundary>` around each semantic `<Link href="/project/[id]">`.
- `src/app/admin/page.tsx` — dedicated Darkroom Admin Studio route mounting `<AdminPanel />` inside `ProjectsProvider` and `SiteContentProvider` (verifies session via `sbGetAuthenticatedUser()` inside `AdminPanel`).
- `src/app/robots.ts` — disallows `/admin` and `/api` from search crawlers.
- `src/app/api/admin/` — server route handlers for `login` (CSRF origin + brute-force rate limit + cookie), `logout`, and `security-check` (Bearer JWT verification).

## Typography & Fonts (`src/app/fonts/`, `layout.tsx`)

All loaded families ship Cyrillic coverage (`font-synthesis: none`), with relaxed leading/tracking tokens in `tokens.css` (`--leading-tight: 1.06`, `--leading-display: 1.16`, `--leading-snug: 1.42`, `--leading-body: 1.72`, `--tracking-tight: -0.01em`, `--tracking-normal: 0.015em`):

| CSS Variable | Typeface | Weights Loaded | Role |
|--------------|----------|----------------|------|
| `--font-display` | `NonBureau Extended` | 100 italic, 300, 300 italic, 400, 600, 700, 900 | Hero poster display, section/project titles |
| `--font-body` (`--font-nonbureau`) | `NonBureau` | 400, 400 italic, 500, 600 | Prose, UI controls, metadata, captions |
| `--font-mark` (`--font-neutral`) | `NeutralFace` | 400, 700 | Brand logotype (`HPL`), uppercase marks |

(`Geologica.ttf` remains on disk in `src/app/fonts/` but is not loaded.)

## Styling System (`src/app/globals.css` + `src/styles/`)

`globals.css` imports Tailwind 4 followed by five focused stylesheets — **zero `transition: all`**, and never override `.ui-press` / `.ui-dim` / `.ui-link` transition shorthands:

- `src/styles/tokens.css` — darkroom palette (`--bg: #030303`, `--mat-bg: #080808`, `--surface: #0a0a0a`, `--surface-raised: #121212`, `--surface-hover: #181818`, `--text: #f0f0f0`, `--dim-strong: #a8a8a8`, `--dim: #888888`, `--line*`, `--accent: #ff0040`, `--accent-ink: #030303`), relaxed type/leading/tracking and spacing scales, `--header-h: 56px`, radii (`0px` frames, `2px` controls, dot only), z-layers, motion/spring tokens, `.container`, `.rail-seam`, `.grain-overlay`, `.skip-link`, `.tabular-nums`.
- `src/styles/interaction.css` — interaction kit (`.ui-press`, `.ui-press--on-dark`, `.ui-press--surface`, `.ui-focus`, `.ui-link`, `.ui-dim`, `.ui-magnetic`, `.hud-scroll-gauge`, `.ui-switch`, `.ui-check`, `.ui-segmented`, `.ui-btn-state`, `.ui-swap`, `.ui-field`, `.ui-tilt`, `.ui-tilt-sheen`, `.fx-dim-siblings`, `.fx-scroll-fade`), plus scroll/mount reveal rules (`[data-reveal="fade-up"]`, `[data-reveal="line-mask"]`, `.rail-seam` scaleX draw).
- `src/styles/home.css` — home page styles (Kinetic Poster Hero + optical crosshairs, Live Darkroom Stage + shutter reveal + analog counter roll, Archive Visual/Compact/Wide/Index + cursor-tracking proof plate, About, Contact + optional availability).
- `src/styles/editorial.css` — `/project/[id]` dynamic proportional hero spread (portrait/square side-by-side vs wide stacked), uniform `6/4/3/2`-column left-to-right `3:2` contact-sheet gallery tile grid (`object-fit: cover`, hover/focus index reveal), tight uncropped scroll stack, Lightbox open keyframes, relaxed typography, Previous/Next footer, `.project-missing`, `/fresh` projects-only dynamic grid, and darkroom skeletons. Full natural color, zero `grayscale(1)`.
- `src/styles/admin.css` — `/admin` Darkroom Studio workspace, auth gate, sliding tabs, visual board & compact list, inspector/drawer, dropzones, gallery manager, and security diagnostics mapped strictly to `tokens.css` (`padding-top: var(--header-h)` clearance).

## Components (`src/components/`)

| Component | Client? | Role |
|-----------|---------|------|
| `InteractionInit` | yes | Global pointer/keyboard listener driving `.ui-press` hold timing (`>= 90ms`), perimeter-scaled compression, press-point bloom (`--ui-px`, `--ui-py`), delegated `[data-tilt]` 3D card tilt + sheen, and delegated `[data-magnetic]` tactile pull (`translate`, reduced-motion safe) |
| `RevealObserver` | yes | Global IntersectionObserver + MutationObserver setting `data-revealed="true"` on `[data-reveal]` wrappers and `.rail-seam` rules (respects `prefers-reduced-motion` and includes a safety reveal timer) |
| `Hud` | yes | Fixed `56px` header (`--header-h`), navigation, RU/EN toggle, and `1px` crimson `.hud-scroll-gauge` progress hairline |
| `Hero` | yes | Kinetic Poster Hero — wide-stance display typography, particle video, interactive optical registration crosshairs with delta readout, and magnetic CTA |
| `Works` | yes | Calm Automatic Stage (shutter aperture wipe + scanline, analog roll counter, `5.5s` smart-pausing autoplay honoring `display.stageAutoplay`, magnetic CTA, 3D tilt) and filterable Archive respecting `display.defaultArchiveView`, `archiveGridDensity` (`editorial`/`compact`/`wide`), `projectSpanOverrides`, and cursor-tracking proof plate in List mode |
| `Laboratory` | yes | About & Disciplines section consuming `useSiteContent()` (`about.title`, `facts`, `bio`, `disciplinesHeading`, visible `disciplines` linked to archive filter) |
| `Contact` | yes | Collaboration & Contacts section consuming `useSiteContent()` (`collaboration.title`, `description`, optional availability badge, URL-sanitized contacts) |
| `ProjectDetail` | yes | Case study (`/project/[id]`): URL/media-sanitized hero & gallery, dynamic proportional cover, contact-sheet grid/scroll toggle, accessible Lightbox with magnetic prev/next arrows, Previous/Next nav |
| `MediaPreview` | yes | Unified URL-sanitized image/GIF/video renderer reporting natural media dimensions |
| `AdminPanel` | yes | Darkroom Admin Studio shell: verified auth gate, 30-min idle auto-lock, measured 5-tab bar (Projects, About, Collaboration, Analytics, Security), Export Code modal, toast queue |
| `AnalyticsTracker` | yes | Lightweight route tracker emitting privacy-first `pageview` / `project_view` events to `/api/analytics/collect` (skips `/admin` & `/api`) |
| `admin/*` | yes | `AdminAuthGate`, `ProjectsWorkspace` (full-card drag-and-drop), `ProjectInspector`, `MediaDropzone`, `AboutDisciplinesTab`, `CollaborationTab`, `AnalyticsTab`, `SecurityTab`, `AdminToast`, `AdminIcons` |
| `CardErrorBoundary` | yes | Error boundary isolating individual cards in `/fresh` |
| `GrainOverlay` | no | Fixed SVG film grain overlay (`fx:grain`) |

## i18n & Typography (`src/lib/i18n.tsx`, `src/lib/translations.ts`, `src/lib/typograf.ts`)

- `LanguageProvider` holds `lang` (`ru` | `en`, default `ru` for stable hydration), persisted in `localStorage["hpl_language"]`.
- `useLang()` returns `{ t, lang, setLang }`; every UI string lives in both `ru` and `en` in `src/lib/translations.ts`.
- `src/lib/typograf.ts` exports `fixWidows(text)` which inserts non-breaking spaces (`\u00A0`) after short RU/EN prepositions, conjunctions, particles, initials, `3D` prefixes, before `—`/`–`, and between numbers and units. `LanguageProvider.t()` applies it automatically to all UI strings, and dynamic Supabase copy (`Laboratory`, `Works`, `ProjectDetail`, `Fresh`, `Contact`) passes through `fixWidows()` on render.

## Data flow (detail in `../data/CONTEXT.md`)

- `ProjectsProvider` (`src/lib/projects-store.tsx`) loads projects via `loadProjects()` (Supabase → `PROJECTS_DEFAULT` fallback), sorted by `is_pinned` desc, `order_index` asc.
- `Laboratory` and `Contact` read Supabase directly with static fallbacks in `src/data/site.ts`.

## Conventions

- `@/*` path alias → `src/*`.
- Plain `<img>` / `<video>` via `MediaPreview` (user-supplied Supabase/external URLs).
- Apply `data-reveal` only to outer wrapper elements, never directly on `.ui-press` buttons or links.
- Use `--accent-ink` (`#030303`) whenever rendering text on solid `--accent` (`#ff0040`) fills.
- Every page below `<Hud />` reserves at least `var(--header-h)` (`56px`) top clearance.
- Run `npx tsc --noEmit`, `npm run lint`, and `npm run build` before shipping.

## Commands

```bash
npm run dev     # local dev (http://localhost:3000)
npm run build   # production build (typechecks + lints)
npm run lint
```
