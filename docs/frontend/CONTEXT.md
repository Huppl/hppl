# Frontend

Next.js App Router with TypeScript, React 19 and plain CSS. Run `npm run lint`
and `npm run build` before shipping. Test both languages and small screens.

- `src/app/layout.tsx` registers Geologica, NeutralFace and NonBureau with
  next/font/local. Geologica is the main face. `globals.css` contains the
  public styles, shared tokens, sticky header offset and reduced-motion rules.
  The admin page imports its own `admin.css`.
- The tab icon in `src/app/icon.svg` uses the orange HPL star. Keep the
  multi-size `favicon.ico` and opaque 180px `apple-icon.png` in sync with
  this artwork. Next.js adds all three to the page metadata.
- Home mounts ProjectsProvider, Hud, Hero, Works, Laboratory and Contact.
  Hud is the sticky nav with hash anchors, mobile menu and language controls.
  Icon.tsx holds shared inline SVGs. Hero opens on an interactive dot wave,
  followed by the wireframe and original particle video. The WebGL2 point
  field and wire mesh live in `src/lib/sculpture.ts`. The matrix and wire
  WebPs in `public/images` are
  still frames for first paint and WebGL fallback. Motion stops offscreen,
  starts paused for reduced motion and can be toggled manually.
- Works displays the pinned-first catalogue with sticky filters and grid/list
  modes. Laboratory and Contact load their own content. Contact provides a
  mailto link and optional clipboard action.
- `/fresh` sorts gallery uploads newest first and renders 24 at a time.
  CardErrorBoundary isolates failures. MediaPreview handles image/video
  loading, errors and viewport-aware video playback.
- `/project/[id]` loads ProjectDetail, with clickable cover, grid/stacked
  gallery, a native dialog with arrow keys and swipe, and next-project link.
  The cover is included in the viewer and omitted from the thumbnail grid.
- AdminPanel is on `/admin` only. See ../data/CONTEXT.md.
- Interactive components are client components. Keep static components server
  compatible. UI strings go through `useLang().t(key)` with both ru and en
  in src/lib/translations.ts. Russian is the server default. LanguageProvider
  persists the choice to hpl_language in localStorage. CMS content is shown
  in the language supplied by the author.
