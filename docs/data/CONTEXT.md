# CONTEXT — Data & Admin

How project/laboratory/contact/display content is stored, secured, read, and edited.

> Update this file when you change the Supabase schema, the fallback data shape,
> or the admin flow.

## Two sources, one fallback

1. **Supabase** (primary) — tables `projects`, `laboratory` (stores `SiteContentConfig` v2 JSON), `contacts`.
2. **Static files** (fallback) — `src/data/projects.ts` (`PROJECTS_DEFAULT`), `src/data/site.ts` (`DEFAULT_LABORATORY`, `DEFAULT_CONTACTS`, `CATEGORIES`), and `src/lib/site-content.ts` (`DEFAULT_SITE_CONTENT`).

Supabase is **optional**. If `NEXT_PUBLIC_SUPABASE_URL` /
`NEXT_PUBLIC_SUPABASE_ANON_KEY` are unset, `src/lib/supabase.ts` exports `sb =
null`; reads fall back to static data, writes return `{ ok: false, error }`.
The site is fully browsable with no Supabase configured.

## Supabase tables

- `projects`: `id`, `title`, `meta`, `category`, `tags`, `image`, `gallery` (`text[]` of plain URL strings), `description`, `external_url?`, `order_index?`, `sort_order?`, `is_pinned`, `created_at`, `updated_at`.
- `laboratory`: single row `id = 1`, `content`, `updated_at`. Stores `SiteContentConfig` (`__hpl_v: 2` JSON) containing editable localized `about` (heading, bio, facts), `disciplinesHeading` + `disciplines` (visibility & linked archive filter), `collaboration` (heading, description, optional availability status), and `display` (`defaultArchiveView`, `archiveGridDensity`, `stageAutoplay`, `projectSpanOverrides`). **Backward-compatible:** legacy plain-text prose in `content` parses directly into `about.bio.ru`.
- `contacts`: `id`, `label`, `url`, `sort_order?`, `created_at`, `updated_at`.
- `analytics_events`: `id`, `created_at`, `event_type` (`pageview` / `project_view` / `contact_click` / `project_external_click` / `email_copy`), `path`, `visitor_hash` (daily salted SHA-256, zero raw IP stored), `referrer_host`, `utm_source`, `country`, `device_type`, `target_label`, `target_url`, `project_id`. RLS allows validated `INSERT` (blocking `/admin` & `/api`), and restricts `SELECT` / `DELETE` strictly to the admin account.

Row-level security gates **writes** to the verified admin account (`supabase/security-rls.sql`). The anon/publishable key is public by design. **`NEXT_PUBLIC_ADMIN_EMAIL` has been removed** so the admin email is never bundled into client JS.

## Critical write & auth fixes

- **`sbSaveLaboratory()`**: updates row `id = 1` first (`update().eq("id", 1).select("id").maybeSingle()`) and inserts only if no row exists. Previously `.upsert()` could fail under RLS when only `UPDATE` (not `INSERT`) was allowed.
- **Structured results**: all mutations return `DbResult<T>` (`{ ok, data?, error? }`) and enforce strict column allowlists plus URL sanitization (`src/lib/security.ts`).
- **Server-verified sessions**: `sbIsAuthenticated()` and `sbGetAuthenticatedUser()` call `supabase.auth.getUser()`. Tokens persist in `sessionStorage` (cleared on tab close).
- **Hardened uploads**: `sbUploadImage()` validates MIME type and size via `validateUploadFile()` (blocks `image/svg+xml` and HTML; max 15 MB images / 50 MB videos), derives extension strictly from MIME type, and uses `crypto.getRandomValues` (`randomHexId`).

## Server API routes (`src/app/api/admin/`)

- `POST /api/admin/login` — verifies CSRF same-origin, enforces brute-force rate limit (5 failed attempts / 15 min per hashed IP & email), enforces optional server-only `ADMIN_ALLOWED_EMAIL`, signs in via ephemeral Supabase client, double-checks via `auth.getUser()`, sets HMAC-signed `HttpOnly; SameSite=Strict` cookie (`hpl_admin_session`), and returns `{ access_token, refresh_token, user }` with `Cache-Control: no-store`.
- `POST /api/admin/logout` — verifies same-origin, performs best-effort sign-out, clears cookie.
- `GET /api/admin/security-check` — requires valid `Authorization: Bearer <token>`, returns live Supabase read counts and `SecurityCheckReport`.

## The Admin Studio (`/admin`)

Modular Darkroom Monograph workspace (`src/components/AdminPanel.tsx` + `src/components/admin/*`) mounted inside `ProjectsProvider` + `SiteContentProvider`:

1. **Проекты** (`ProjectsWorkspace`, `ProjectInspector`, `MediaDropzone`) — collapsible site display settings (`defaultArchiveView`, `archiveGridDensity`, `stageAutoplay`), search & filter, visual grid / compact list, two independent `@dnd-kit` groups (`Витрина / Закреплённые` vs `Архив`), keyboard ↑/↓ buttons, per-card span override (`Авто` / `1 кол.` / `2 кол.`), sticky desktop / slide-over mobile inspector, cover & gallery drag-and-drop queues with failed-only retry, inline 2-step delete, and static `Export code` dialog.
2. **Обо мне и направления** (`AboutDisciplinesTab`) — RU/EN editor for heading, bio, reorderable facts, and visible/filter-linked disciplines.
3. **Сотрудничество** (`CollaborationTab`) — RU/EN editor for collaboration heading/description/availability + reorderable `contacts` table with live URL validation.
4. **Безопасность** (`SecurityTab`) — active session info, 30-min inactivity lock, sign-out everywhere, live `/api/admin/security-check` & `HEAD /admin` headers inspection, MFA status, and copyable RLS SQL checklist.

## Env vars

| Var | Scope | Purpose |
|-----|-------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | public (build-time) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public (build-time) | Publishable (anon) key |
| `ADMIN_ALLOWED_EMAIL` | server-only (optional) | Comma-separated allowed admin email(s) checked by `/api/admin/*` |
| `ADMIN_COOKIE_SECRET` | server-only (optional) | HMAC secret for `hpl_admin_session` cookie (ephemeral CSPRNG fallback) |

See [docs/SECURITY.md](../SECURITY.md) and `supabase/security-rls.sql`.
