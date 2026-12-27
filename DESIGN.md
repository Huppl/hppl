# DESIGN.md — HPL // Visual Research

Normative visual and interaction specification for **HPL // Visual Research** (`hhppll.online`), portfolio of Matvey Lukin.

---

## 1. Direction Card

- **Concept:** **Kinetic Poster × Live Darkroom Stage** — bleeding wide-stance poster typography (`NonBureau Extended Black` / `Thin Italic`) interlocking with the live monochrome particle video and `#ff0040` print registration crosshairs at the top, immediately giving way to an interactive director's monitor stage (barcode timeline scrubber + uncropped full-color poster exhibition frame) and a disciplined asymmetric archive below.
- **Target Qualities (3):**
  1. **Editorial Authority** — wide-stance Swiss/grotesk display typography (`NonBureau Extended`), measured whitespace, and calm typographic hierarchy where the work carries the color.
  2. **Darkroom Precision** — strictly achromatic matte tonal steps (`#030303 → #0a0a0a → #121212 → #181818`), 1 px registration seams, tabular numerals, and sharp `0px` image frames.
  3. **Tactile Responsiveness** — immediate physical press compression (`≤ 90ms`), radial press-point bloom, and damped spring release without theatrical lifts or jitter.
- **Anti-Qualities (3):**
  1. **No Cyber-Slop / Neon HUD** — no purple/blue/cyan gradients, no glowing drop shadows, no fake sci-fi telemetry or decorative radar circles.
  2. **No SaaS Template Chrome** — no pill-shaped badges, no rounded glassmorphic cards, no marketing eyebrows above every heading, no decorative gradients.
  3. **No Sluggish / Dead UI** — never `transition: all`, never floating card lifts (`translateY(-4px)`) that fight press feedback, never un-styled native focus rings.
- **Motion Character:** Mechanical shutter and darkroom tray — crisp entry (`80ms`), deliberate hover color/surface shift (`200ms`), and damped physical settle (`520ms` pop spring / `460ms` snap spring). All travel/scale drops cleanly under `prefers-reduced-motion: reduce`.

---

## 2. Color System & Contrast Contract

Strictly achromatic darkroom steps + one signal crimson accent. Never introduce purple, blue, cyan, beige, or neon glows.

| Token | Value | Role | Contrast vs `#030303` | Contrast vs `#0a0a0a` | Contrast vs `#121212` |
| --- | --- | --- | --- | --- | --- |
| `--bg` | `#030303` | Primary page canvas (obsidian darkroom) | — | — | — |
| `--surface` | `#0a0a0a` | Card plates, panels, recessed control tracks | — | — | — |
| `--surface-raised` | `#121212` | Drawers, dialogs, elevated toolbars | — | — | — |
| `--surface-hover` | `#181818` | Interactive hover/active surface step | — | — | — |
| `--text` | `#f0f0f0` | Primary ink (headings, body, active controls) | **18.1:1** (AAA) | **17.4:1** (AAA) | **16.4:1** (AAA) |
| `--dim-strong` | `#a8a8a8` | Secondary readable ink (descriptions, captions) | **8.7:1** (AAA) | **8.3:1** (AAA) | **7.9:1** (AAA) |
| `--dim` | `#888888` | Metadata, indices, quiet labels | **5.8:1** (AA) | **5.6:1** (AA) | **5.3:1** (AA) |
| `--line` | `rgba(255, 255, 255, 0.15)` | Standard 1 px architectural hairline & rail seam | — | — | — |
| `--line-subtle` | `rgba(255, 255, 255, 0.08)` | Quiet internal grid dividers | — | — | — |
| `--line-strong` | `rgba(255, 255, 255, 0.30)` | Active neutral borders & hover frames | — | — | — |
| `--accent` | `#ff0040` | Signal crimson: active markers, focus ring, selection, primary action fill | **5.2:1** (AA) | **5.0:1** (AA) | **4.8:1** (AA) |
| `--accent-ink` | `#030303` | Mandatory ink placed ON `#ff0040` solid fills | **5.2:1** on `#ff0040` (AA) | — | — |

### Mandatory Accent Contrast Rule
- **NEVER** render small white or light (`#f0f0f0` / `#ffffff`) text on a `#ff0040` background (`3.46:1`–`3.94:1`, fails WCAG AA).
- Whenever `#ff0040` is used as a solid fill (buttons, selection highlight, active chips), foreground text MUST use `--accent-ink` (`#030303`, **5.23:1**, passes WCAG AA).

---

## 3. Typography

All three local foundry families ship full **64/64 Cyrillic** coverage (`next/font/local`, `display: "swap"`). Synthesized faux bold/italic is disabled globally (`font-synthesis: none`).

| Family Token | Foundry Typeface | Weights Loaded | Usage |
| --- | --- | --- | --- |
| `--font-display` | `NonBureau Extended` | 100 Italic, 300, 300 Italic, 400, 600, 700, 900 | Bleeding hero poster headlines, stage titles, section titles, project titles |
| `--font-body` | `NonBureau` | 400, 400 Italic, 500, 600 | Running prose, UI controls, metadata, captions, admin |
| `--font-mark` | `NeutralFace` | 400, 700 | Brand logotype (`HPL`), uppercase index marks & chapter codes |

Backward-compatible aliases kept in `tokens.css`:
- `--font-nonbureau: var(--font-body);`
- `--font-neutral: var(--font-mark);`

### Closed Type Scale

| Token | Size | Line Height | Tracking | Role |
| --- | --- | --- | --- | --- |
| `--text-xs` | `0.75rem` (`12px`) | `1.4` | `0.06em` | Index numbers, captions, metadata |
| `--text-sm` | `0.875rem` (`14px`) | `1.5` | `0.02em` | Controls, nav links, compact UI copy |
| `--text-base` | `1rem` (`16px`) | `1.65` | `0.01em` | Body paragraphs, project descriptions |
| `--text-lg` | `1.25rem` (`20px`) | `1.35` | `-0.01em` | Card titles, lead statements |
| `--text-xl` | `clamp(1.5rem, 2.2vw, 2rem)` | `1.15` | `-0.02em` | Section subheadings |
| `--text-2xl` | `clamp(2rem, 3.6vw, 3.25rem)` | `1.04` | `-0.025em` | Section titles, project page titles |
| `--text-hero` | `clamp(2.75rem, 6.8vw, 6rem)` | `0.94` | `-0.03em` | Primary monograph hero display |

- Apply `.tabular-nums` (`font-variant-numeric: tabular-nums`) to all counters, years, project indices (`01`, `02`), and media counts.

---

## 4. Layout, Grid, Spacing & Radii

- **Container:** `max-width: 1440px` (`--container-max`), horizontal gutter `--gutter: clamp(20px, 4vw, 56px)`.
- **Grid:** 12 columns (`--grid-cols: 12`), gap `24px` (`--grid-gap`), collapsing gracefully to 6/4/1 columns on tablet/mobile.
- **Fixed Header:** `--header-h: 56px`. Any page or drawer rendered beneath the header reserves at least `56px` top clearance.
- **Poster Ratio Preservation (MANDATORY):** Real Supabase covers are predominantly `2480×3500` vertical A-series posters and `1000×1000` squares. Always mount project artwork in full natural color (no `grayscale(1)` dimming) inside matte `#080808` frames with `object-fit: contain` so typography and faces inside posters are never destructively cropped.
- **Spacing Scale:** `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96 / 128 px` (`--space-1` through `--space-32`).
- **Radii:**
  - `--radius-frame: 0px` — all photographic plates, videos, cards, drawers, and architectural panels.
  - `--radius-control: 2px` — buttons, segmented controls, filter chips, text inputs.
  - `--radius-dot: 9999px` — live status indicator dot ONLY. Never pill buttons or rounded badges.

---

## 5. Motion Tokens & Interaction Kit Contract

All interactive surfaces adopt the interaction kit (`src/styles/interaction.css` + `src/components/InteractionInit.tsx`):

- **Durations:** `--dur-press: 80ms`, `--dur-focus: 160ms`, `--dur-hover: 200ms`, `--dur-state: 260ms`, `--dur-release: 520ms`.
- **Easings:** `--ease-out: cubic-bezier(0.2, 0, 0, 1)`, `--ease-color: cubic-bezier(0.25, 0.1, 0.25, 1)`, `--spring-pop`, `--spring-snap`.
- **Three-layer press model (`.ui-press`):**
  1. Immediate compression (`≤ 90ms` minimum hold via `InteractionInit`) scaled proportionally to element perimeter (`clamp(1 - 8 / (w + h), 0.9, 0.985)`, fixed `0.985` on `.ui-press--surface`).
  2. Radial highlight bloom originating from exact pointer coordinates (`--ui-px`, `--ui-py`).
  3. Damped spring release back to rest without blocking the action.
- **Zero `transition: all` rule:** Every CSS rule MUST enumerate explicit transition properties. Never override `.ui-press` with a competing `transition` shorthand on a component class.
- **Focus:** `.ui-focus` uses a 2 px `--accent` outline that grows into place (`outline-offset: 6px → 2px`) on `:focus-visible`.

---

## 6. Approved Signature Effects

These ten effects are authorized across the site (with full `prefers-reduced-motion: reduce` fallbacks):

1. **`fx:grain`** (`.grain-overlay`) — fixed subtle fractal noise film grain (`opacity: 0.10`, `mix-blend-mode: screen`, `pointer-events: none`, `aria-hidden="true"`).
2. **`fx:blueprint-rails`** (`.rail-seam` + hero crosshairs) — full-width 1 px horizontal section seam with subtle vertical registration ticks aligned precisely to `.container` left/right edges, plus Swiss print registration crosshairs at real hero grid intersections.
3. **`fx:hover-set`** (`.fx-dim-siblings`, `.fx-nudge`, `.fx-draw`) — on fine-pointer hover devices, hovering one item in nav/lists gently dims non-hovered siblings (`opacity: 0.42`), arrows nudge toward destination, links draw crisp underlines.
4. **`fx:scroll-fade-edges`** (`.fx-scroll-fade`) — subtle horizontal edge-fade mask on scrollable category/filmstrip strips.
5. **`fx:ruler-scrubber`** — darkroom barcode timeline ruler with crisp `#ff0040` vertical playhead needle controlling the Live Director's Monitor Stage (pointer click/drag + keyboard slider semantics).
6. **`fx:scroll-gauge`** (`.hud-scroll-gauge`) — 1 px `--accent` horizontal registration hairline along the bottom edge of `.site-header` driven by GPU `scaleX(var(--scroll-progress, 0))` (hidden on `/admin` and non-scrollable views).
7. **`fx:crosshair-track`** (`.hero-crosshair`, `.hero-optical-delta`) — fine-pointer damped optical shift (`--ch-y`, `--ch-rot`, opposite polarity) keeping the Swiss registration crosshairs locked onto the hero vertical guide rail with a subtle optical offset readout.
8. **`fx:shutter-reveal`** (`.stage-poster-media-wrap`, `.stage-shutter-line`) — crisp darkroom aperture clip-path wipe + single 1 px `--accent` scanline sweep on active stage project transitions.
9. **`fx:counter-roll`** (`.stage-counter-aperture`, `.stage-counter-roll`) — vertical masked mechanical frame counter roll (`01 → 02`) synced to stage selection.
10. **`fx:magnetic-cta`** (`.ui-magnetic`, `[data-magnetic]`) — delegated subtle pointer attraction (`±4–5 px`) via CSS individual `translate` property (never colliding with `.ui-press` `transform: scale(...)`) on Hero CTA, Stage CTA, and desktop Lightbox controls.

### Admin Studio Workspace (`/admin`)

The `/admin` console inherits the exact Darkroom Monograph tokens (`#030303 → #0a0a0a → #121212 → #181818`), sharp `0px` frames, `2px` controls, `--accent-ink` (`#030303`) on solid `--accent` (`#ff0040`) fills, uncropped `object-fit: contain` artwork previews on `--mat-bg`, square-cap inline SVG icons (zero emoji), measured sliding `.ui-segmented` tabs, accessible drop zones, and explicit save/confirm states.

---

## 7. Anti-Slop Prohibitions

- No generic marketing copy, filler eyebrows, or redundant helper paragraphs.
- No multi-color gradients, mesh backgrounds, glassmorphism blur cards, or neon glow shadows.
- No `border-radius > 2px` on interactive controls (status dot excepted).
- No hover card elevation (`translateY(-4px)`) competing with `.ui-press`.
- No uppercase tracked-out labels where plain sentence case or tabular numerals read cleaner.
- No un-normalized database tags leaking raw JSON characters into UI filters or cards.
