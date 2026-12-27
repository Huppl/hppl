# CONTEXT — Frontend

Next.js 16 app (App Router, React 19, TypeScript strict, Tailwind 4). Normative visual and interaction spec lives in [`DESIGN.md`](../../DESIGN.md).

> Update this file when you add/rename a component, change the client/server
> split, touch i18n, or change the styling system.

## Routes (`src/app/`)

- `src/app/layout.tsx` — root server layout. Loads local foundry fonts via `next/font/local` (`display: "swap"`), wraps children in `LanguageProvider`, mounts `<InteractionInit />`, `<RevealObserver />`, and `<GrainOverlay />`, sets metadata.
- `src/app/page.tsx` — home page inside `ProjectsProvider`: `Hud → Hero → Works → Laboratory → Contact`.
- `src/app/project/[id]/page.tsx` — client wrapper reading `id` via `useParams` and rendering `<ProjectDetail id={Number(id)} />`.
- `src/app/fresh/page.tsx` — **projects-only** chronological feed (one card per project, no individual gallery slides). Sorted newest-first by upload timestamp `created_at` (fallback cover filename epoch ms, then `updated_at`, then `project.id` desc). Dynamic aspect-aware dense grid (`3`/`2`/`1` cols; wide covers `ratio >= 1.28` span 2 columns on `>=640px`), edge-to-edge full-color media with hover zoom, flush unboxed caption (title, locale-aware `<time>` in `ru-RU` / `en-US`, normalized disciplines), `data-reveal="fade-up"` wrappers, loading skeleton, empty state, and `<CardErrorBoundary>` around each semantic `<Link href="/project/[id]">`.
- `src/app/admin/page.tsx` — dedicated noindex route. `AdminPanel` handles Supabase auth and loads live data independently of the public fallback.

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
- `src/styles/interaction.css` — interaction kit (`.ui-press`, `.ui-press--on-dark`, `.ui-press--surface`, `.ui-focus`, `.ui-link`, `.ui-dim`, `.ui-switch`, `.ui-check`, `.ui-segmented`, `.ui-btn-state`, `.ui-swap`, `.ui-field`, `.ui-tilt`, `.ui-tilt-sheen`, `.fx-dim-siblings`, `.fx-scroll-fade`), plus scroll/mount reveal rules (`[data-reveal="fade-up"]`, `[data-reveal="line-mask"]`, `.rail-seam` scaleX draw).
- `src/styles/home.css` — home page styles (Kinetic Poster Hero, Live Darkroom Stage, Archive Visual/Index, About, Contact).
- `src/styles/editorial.css` — `/project/[id]` dynamic proportional hero spread (portrait/square side-by-side vs wide stacked), uniform `6/4/3/2`-column left-to-right `3:2` contact-sheet gallery tile grid (`object-fit: cover`, hover/focus index reveal), tight uncropped scroll stack, Lightbox open keyframes, relaxed typography, Previous/Next footer, `.project-missing`, `/fresh` projects-only dynamic grid, and darkroom skeletons. Full natural color, zero `grayscale(1)`.
- `src/styles/admin.css` — `/admin` full-height workspace, login, responsive list and editor. The dedicated header replaces Hud. Motion respects reduced motion.

## Components (`src/components/`)

| Component | Client? | Role |
|-----------|---------|------|
| `InteractionInit` | yes | Global pointer/keyboard listener driving `.ui-press` hold timing (`>= 90ms`), perimeter-scaled compression, press-point bloom coordinates (`--ui-px`, `--ui-py`), and delegated `[data-tilt]` 3D card tilt + glass sheen (`--tilt-rx`, `--tilt-ry`, `--sheen-x`, `--sheen-y`, `--sheen-o`, reduced-motion safe) |
| `RevealObserver` | yes | Global IntersectionObserver + MutationObserver setting `data-revealed="true"` on `[data-reveal]` wrappers and `.rail-seam` rules (respects `prefers-reduced-motion` and includes a safety reveal timer) |
| `Hud` | yes | Fixed `56px` header (`--header-h`), navigation, RU/EN language toggle |
| `Hero` | yes | Kinetic Poster Hero — wide-stance display typography interlocking with particle video and registration crosshairs |
| `Works` | yes | Calm Automatic Stage (zero-jump exhibition layout, `5.5s` smart-pausing autoplay with progress line, seamless crossfading cover-color ambient parallax backdrop, interactive 3D cover tilt + glass sheen, swipe/keyboard nav, zero-scroll 6/3/2 `<Link>` dock plates with uncropped covers) and filterable Archive with Gallery/List (`Галерея / Список`) view modes and 3D tilt cards |
| `Laboratory` | yes | About / practice section (Supabase read, static fallback) |
| `Contact` | yes | Contact links (Supabase read, static fallback) |
| `ProjectDetail` | yes | Case study (`/project/[id]`): darkroom spread skeleton, dynamic proportional cover (12-col portrait/square spread vs constrained wide cover via `onNaturalSize`), relaxed typography, deduplicated gallery with uniform `6/4/3/2`-column left-to-right `3:2` contact-sheet tile grid (full-bleed `cover` thumbnails with hover zoom & hover/focus index), tight uncropped scroll stack, `aria-pressed` Grid/Scroll toggle, animated accessible Lightbox (`role="dialog"`, scroll lock, focus trap & return, `Escape`/arrows), `data-reveal="fade-up"` wrappers, and Previous/Next project nav sorted to match `ProjectsProvider` |
| `MediaPreview` | yes | Unified image/GIF/video renderer reporting natural media dimensions |
| `AdminPanel` | yes | Auth, search, editing, batch save, ordering, laboratory and contacts |
| `StudioMedia` | yes | Cover and gallery controls, sortable list, local previews, file selection and zoom dialog |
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
