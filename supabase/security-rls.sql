-- =============================================================================
-- HPL // Visual Research — Supabase RLS & Storage Lockdown Script
-- =============================================================================
-- Run this script in the Supabase Dashboard -> SQL Editor.
--
-- REQUIRED BEFORE RUNNING:
--   Replace every occurrence of REPLACE_WITH_ADMIN_EMAIL with your real
--   Supabase Auth admin email address (exact account in auth.users).
--
-- What this script does:
--   1. Enables Row Level Security (RLS) on public.projects, public.laboratory,
--      and public.contacts.
--   2. Drops ALL existing policies on those 3 tables (both explicit common
--      legacy names and dynamically via pg_policies).
--      WHY: PostgreSQL ORs multiple permissive policies together. If an old
--      permissive policy like `USING (true)` remained on INSERT/UPDATE/DELETE,
--      it would bypass the new strict admin-only policies.
--   3. Creates public read-only SELECT policies on projects, laboratory, contacts.
--   4. Creates strict admin-only INSERT / UPDATE / DELETE policies checking
--      both `auth.role() = 'authenticated'` and the JWT email claim.
--   5. Restricts the `images` Storage bucket to safe raster/video MIME types
--      (blocking SVG/HTML stored XSS) and a 50 MB file size cap, and restricts
--      storage.objects writes on bucket `images` to the admin email only.
--   6. Ends with diagnostic SELECT queries to verify the active state.
-- =============================================================================

-- ── 1. Enable RLS on core public tables ──────────────────────────────────────

ALTER TABLE public.projects   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laboratory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts   ENABLE ROW LEVEL SECURITY;

-- ── 2. Drop legacy / permissive policies on those 3 tables ───────────────────

-- Common legacy names dropped explicitly for readability.
DROP POLICY IF EXISTS "Allow public read" ON public.projects;
DROP POLICY IF EXISTS "Allow public insert" ON public.projects;
DROP POLICY IF EXISTS "Allow public update" ON public.projects;
DROP POLICY IF EXISTS "Allow public delete" ON public.projects;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.projects;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.projects;
DROP POLICY IF EXISTS "Enable update for authenticated users only" ON public.projects;
DROP POLICY IF EXISTS "Enable delete for authenticated users only" ON public.projects;

DROP POLICY IF EXISTS "Allow public read" ON public.laboratory;
DROP POLICY IF EXISTS "Allow public insert" ON public.laboratory;
DROP POLICY IF EXISTS "Allow public update" ON public.laboratory;
DROP POLICY IF EXISTS "Allow public delete" ON public.laboratory;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.laboratory;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.laboratory;
DROP POLICY IF EXISTS "Enable update for authenticated users only" ON public.laboratory;
DROP POLICY IF EXISTS "Enable delete for authenticated users only" ON public.laboratory;

DROP POLICY IF EXISTS "Allow public read" ON public.contacts;
DROP POLICY IF EXISTS "Allow public insert" ON public.contacts;
DROP POLICY IF EXISTS "Allow public update" ON public.contacts;
DROP POLICY IF EXISTS "Allow public delete" ON public.contacts;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.contacts;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.contacts;
DROP POLICY IF EXISTS "Enable update for authenticated users only" ON public.contacts;
DROP POLICY IF EXISTS "Enable delete for authenticated users only" ON public.contacts;

-- Dynamic sweep: drop EVERY remaining policy on public.projects,
-- public.laboratory, and public.contacts so no permissive legacy policy can
-- survive alongside the strict policies recreated below.
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('projects', 'laboratory', 'contacts')
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      pol.policyname,
      pol.schemaname,
      pol.tablename
    );
  END LOOP;
END $$;

-- ── 3. Public read-only SELECT policies ──────────────────────────────────────

CREATE POLICY "projects_public_select"
  ON public.projects
  FOR SELECT
  USING (true);

CREATE POLICY "laboratory_public_select"
  ON public.laboratory
  FOR SELECT
  USING (true);

CREATE POLICY "contacts_public_select"
  ON public.contacts
  FOR SELECT
  USING (true);

-- ── 4. Admin-only write policies (INSERT / UPDATE / DELETE) ──────────────────

-- public.projects
CREATE POLICY "projects_admin_insert"
  ON public.projects
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "projects_admin_update"
  ON public.projects
  FOR UPDATE
  USING (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  )
  WITH CHECK (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "projects_admin_delete"
  ON public.projects
  FOR DELETE
  USING (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

-- public.laboratory
CREATE POLICY "laboratory_admin_insert"
  ON public.laboratory
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "laboratory_admin_update"
  ON public.laboratory
  FOR UPDATE
  USING (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  )
  WITH CHECK (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "laboratory_admin_delete"
  ON public.laboratory
  FOR DELETE
  USING (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

-- public.contacts
CREATE POLICY "contacts_admin_insert"
  ON public.contacts
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "contacts_admin_update"
  ON public.contacts
  FOR UPDATE
  USING (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  )
  WITH CHECK (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "contacts_admin_delete"
  ON public.contacts
  FOR DELETE
  USING (
    auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

-- ── 5. Storage bucket lockdown (`images`) ────────────────────────────────────
-- Blocks image/svg+xml, text/html, and all non-media uploads at the storage
-- layer in addition to client-side validation.

UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 52428800, -- 50 MB (matches MAX_VIDEO_BYTES)
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'video/mp4',
    'video/webm'
  ]
WHERE id = 'images';

-- Drop existing storage.objects policies that reference the `images` bucket so
-- no permissive authenticated/anon write policy survives.
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        coalesce(qual, '') ILIKE '%images%'
        OR coalesce(with_check, '') ILIKE '%images%'
        OR policyname IN (
          'images_public_select',
          'images_admin_insert',
          'images_admin_update',
          'images_admin_delete'
        )
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "images_public_select"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'images');

CREATE POLICY "images_admin_insert"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'images'
    AND auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "images_admin_update"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'images'
    AND auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  )
  WITH CHECK (
    bucket_id = 'images'
    AND auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

CREATE POLICY "images_admin_delete"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'images'
    AND auth.role() = 'authenticated'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('REPLACE_WITH_ADMIN_EMAIL')
  );

-- ── 6. Diagnostic verification queries ───────────────────────────────────────

-- Confirm RLS is enabled (rowsecurity = true) on all 3 public tables.
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('projects', 'laboratory', 'contacts')
ORDER BY tablename;

-- Inspect every active policy on public tables and storage.objects.
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN ('projects', 'laboratory', 'contacts'))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, cmd, policyname;

-- Inspect `images` bucket limits and MIME allowlist.
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'images';

-- Review registered auth accounts (confirm ONLY your admin account exists).
SELECT id, email, email_confirmed_at, last_sign_in_at, created_at
FROM auth.users
ORDER BY created_at ASC;
