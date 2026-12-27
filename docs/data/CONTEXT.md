# CONTEXT — Data & Admin

How project/laboratory/contact content is stored, read, and edited.

> Update this file when you change the Supabase schema, the fallback data shape,
> or the admin flow.

## Two sources, one fallback

1. **Supabase** (primary) — tables `projects`, `laboratory` (shown as "About me"), `contacts`.
2. **Static files** (fallback) — `src/data/projects.ts` (`PROJECTS_DEFAULT`) and
   `src/data/site.ts` (`DEFAULT_LABORATORY`, `DEFAULT_CONTACTS`, `CATEGORIES`).

Supabase is **optional**. If `NEXT_PUBLIC_SUPABASE_URL` /
`NEXT_PUBLIC_SUPABASE_ANON_KEY` are unset, `src/lib/supabase.ts` exports `sb =
null`; every read returns empty and callers fall back to the static data, every
write is a no-op. The site is fully browsable with no Supabase configured — you
just can't use the admin panel.

## Supabase tables

- `projects`: `id`, `title`, `meta`, `category`, `image`, `description`,
  `tags`, `gallery`, `external_url?`, `is_pinned`, `order_index`, `updated_at`. `category` is one of the `CATEGORIES`
  values in `src/data/site.ts` (`3d web branding art ai type motion`).
- `laboratory`: single row `id = 1`, `content`, `updated_at`. Shown as "About me"
  in the UI (the table name stays `laboratory` internally).
- `contacts`: `id`, `label`, `url`, `sort_order?`.

Row-level security gates **writes** to the admin user (`NEXT_PUBLIC_ADMIN_EMAIL`).
The anon/publishable key is safe in the browser by design.

Types are in `src/lib/types.ts`; the typed data-access functions
(`sbFetchProjects`, `sbUpdateProject`, `sbSignIn`, …) are in `src/lib/supabase.ts`.

## The admin panel

- Visit `/admin` and sign in with the configured Supabase account. RLS controls writes.
  Each section reads live rows in strict mode. Read failures show a retry action.
  The editor never writes the public static fallback into a disconnected database.
- Project changes are a local draft. Saving uploads up to three files at once,
  reuses successful uploads on retry, then inserts or updates one project.
  Storage and database writes are separate. Abandoned uploads may remain in
  Storage. Removing a reference never deletes a potentially shared file.
- Gallery storage remains `text[]`. Unnamed frames use plain URLs, named frames
  use JSON strings containing `url`, `name` and `uploadedAt`. Labels are internal.
  A named cover is stored in `image` and as the first named entry. Both the
  editor and ProjectDetail deduplicate it by URL. Selecting a gallery frame
  as cover swaps it with the previous cover.
- The sidebar reorders saved projects within pinned or unpinned groups.
  Changes write immediately. A partial failure triggers a fresh read.
  Export downloads the saved catalogue as `projects.ts`.
- About and contacts use explicit saves. Deletion requires confirmation.
  Without Supabase, edit the static files directly.

## Env vars

| Var | Purpose |
|-----|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable (anon) key — public by design |
| `NEXT_PUBLIC_ADMIN_EMAIL` | The Supabase Auth user allowed to write |

They live in `.env.production` (committed, publishable only) for builds and
`.env.local` for local dev. See ../deployment/CONTEXT.md.
