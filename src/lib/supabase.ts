// Supabase data-access layer. Optional: if the NEXT_PUBLIC_ env vars are unset,
// the client is null and reads return empty (callers fall back to static data),
// writes return `{ ok: false, error }`. The site stays browsable without Supabase.
//
// Security:
// - The admin email is NEVER exposed in client JS (`NEXT_PUBLIC_ADMIN_EMAIL` removed).
// - Admin auth tokens are stored in `sessionStorage` so sessions clear on tab close.
// - `sbIsAuthenticated()` and `sbGetAuthenticatedUser()` verify the JWT with
//   Supabase Auth via `getUser()`, never trusting unverified local session state.
// - All write operations use strict column allowlists and return explicit `DbResult`.
import { createClient, type AuthChangeEvent, type SupabaseClient } from "@supabase/supabase-js";
import {
  randomHexId,
  sanitizeExternalUrl,
  sanitizeMediaUrl,
  validateUploadFile,
} from "@/lib/security";
import type {
  AdminUserInfo,
  CategoryValue,
  Contact,
  DbResult,
  FetchStatusResult,
  GalleryItem,
  Laboratory,
  Project,
} from "@/lib/types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const sb: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storage: typeof window !== "undefined" ? window.sessionStorage : undefined,
        },
      })
    : null;

export const supabaseEnabled = sb !== null;

// ---------- Storage (image & video uploads) ----------

/**
 * Convert an image File to WebP using the browser Canvas API.
 * Quality ~82%, returns a Blob or null on failure.
 */
async function convertToWebP(file: File, quality = 0.82): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    if (typeof bitmap.close === "function") bitmap.close();
    return await new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/webp", quality);
    });
  } catch {
    return null;
  }
}

export async function sbUploadImage(
  file: File,
  folder: "covers" | "gallery",
): Promise<{ url: string | null; error?: string }> {
  if (!sb) return { url: null, error: "Supabase not configured" };

  const validation = validateUploadFile(file);
  if (!validation.ok) {
    return { url: null, error: validation.error };
  }

  const user = await sbGetAuthenticatedUser();
  if (!user) {
    return { url: null, error: "Authentication required" };
  }

  let uploadBlob: Blob = file;
  let safeExt = validation.safeExt;
  let contentType = validation.mime;

  if (validation.kind === "image") {
    const webpBlob = await convertToWebP(file);
    if (webpBlob) {
      uploadBlob = webpBlob;
      safeExt = "webp";
      contentType = "image/webp";
    }
  }

  const safeFolder = folder === "covers" ? "covers" : "gallery";
  const path = `${safeFolder}/${Date.now()}-${randomHexId(6)}.${safeExt}`;

  const { error } = await sb.storage.from("images").upload(path, uploadBlob, {
    contentType,
    upsert: false,
  });
  if (error) {
    console.error("sbUploadImage:", error.message);
    return { url: null, error: error.message };
  }

  const { data } = sb.storage.from("images").getPublicUrl(path);
  return { url: data?.publicUrl ?? null };
}

export async function sbDeleteImage(imageUrl: string): Promise<boolean> {
  if (!sb || !url) return false;
  try {
    const bucketUrl = `${url}/storage/v1/object/public/images/`;
    if (!imageUrl.startsWith(bucketUrl)) return false;
    const path = imageUrl.slice(bucketUrl.length);
    if (!path || path.includes("..")) return false;
    const { error } = await sb.storage.from("images").remove([path]);
    if (error) {
      console.error("sbDeleteImage:", error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ---------- Auth ----------

export async function sbSignIn(
  email: string,
  password: string,
): Promise<{ user: AdminUserInfo | null; error: string | null }> {
  if (!sb) return { user: null, error: "Supabase not configured" };
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    return { user: null, error: error?.message ?? "Authentication failed" };
  }
  return {
    user: {
      id: data.user.id,
      email: data.user.email ?? "",
      lastSignInAt: data.user.last_sign_in_at ?? null,
    },
    error: null,
  };
}

export async function sbSetSessionTokens(
  access_token: string,
  refresh_token: string,
): Promise<DbResult<AdminUserInfo>> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const { data, error } = await sb.auth.setSession({
    access_token,
    refresh_token,
  });
  if (error || !data.user) {
    return { ok: false, error: error?.message ?? "Session initialization failed" };
  }
  return {
    ok: true,
    data: {
      id: data.user.id,
      email: data.user.email ?? "",
      lastSignInAt: data.user.last_sign_in_at ?? null,
    },
  };
}

export async function sbGetAccessToken(): Promise<string | null> {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data?.session?.access_token ?? null;
}

export async function sbSignOut(scope: "local" | "global" = "local"): Promise<void> {
  if (!sb) return;
  try {
    await sb.auth.signOut({ scope });
  } catch (e) {
    console.error("sbSignOut:", e);
  }
}

/**
 * Verifies the active JWT directly against Supabase Auth (`auth.getUser()`).
 * Never trusts unverified client-stored session state alone.
 */
export async function sbGetAuthenticatedUser(): Promise<AdminUserInfo | null> {
  if (!sb) return null;
  try {
    const { data, error } = await sb.auth.getUser();
    if (error || !data?.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? "",
      lastSignInAt: data.user.last_sign_in_at ?? null,
    };
  } catch {
    return null;
  }
}

export async function sbIsAuthenticated(): Promise<boolean> {
  const user = await sbGetAuthenticatedUser();
  return user !== null;
}

export function sbOnAuthStateChange(
  callback: (event: AuthChangeEvent, signedIn: boolean) => void,
): () => void {
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((event, session) => {
    callback(event, Boolean(session));
  });
  return () => data.subscription.unsubscribe();
}

export async function sbListMfaFactors(): Promise<{
  totpCount: number;
  supported: boolean;
}> {
  if (!sb) return { totpCount: 0, supported: false };
  try {
    const { data, error } = await sb.auth.mfa.listFactors();
    if (error || !data) return { totpCount: 0, supported: false };
    const verifiedTotp = (data.totp ?? []).filter((f) => f.status === "verified");
    return { totpCount: verifiedTotp.length, supported: true };
  } catch {
    return { totpCount: 0, supported: false };
  }
}

// ---------- Projects ----------

const VALID_CATEGORIES = new Set<CategoryValue>([
  "3d",
  "web",
  "branding",
  "art",
  "ai",
  "type",
  "motion",
]);

const CATEGORY_TOKEN_RE = /\b(3d|web|branding|art|ai|type|motion)\b/gi;

function isCategoryValue(value: string): value is CategoryValue {
  return VALID_CATEGORIES.has(value as CategoryValue);
}

function extractCategoryTokens(text: string, out: Set<CategoryValue>): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  const lower = trimmed.toLowerCase();
  if (isCategoryValue(lower)) {
    out.add(lower);
    return;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === "string") extractCategoryTokens(item, out);
      }
      return;
    }
    if (typeof parsed === "string") {
      extractCategoryTokens(parsed, out);
      return;
    }
  } catch {
    // Not valid JSON — fall back to token regex matching
  }
  const matches = lower.match(CATEGORY_TOKEN_RE);
  if (matches) {
    for (const match of matches) {
      const token = match.toLowerCase();
      if (isCategoryValue(token)) out.add(token);
    }
  }
}

export function normalizeTags(
  raw: unknown,
  fallbackCategory?: CategoryValue,
): CategoryValue[] {
  const result = new Set<CategoryValue>();

  if (typeof raw === "string") {
    extractCategoryTokens(raw, result);
  } else if (Array.isArray(raw)) {
    const fragmentBuffer: string[] = [];

    const flushFragments = () => {
      if (fragmentBuffer.length > 0) {
        extractCategoryTokens(fragmentBuffer.join(""), result);
        fragmentBuffer.length = 0;
      }
    };

    for (const entry of raw) {
      if (typeof entry !== "string") continue;
      const lower = entry.trim().toLowerCase();
      if (isCategoryValue(lower)) {
        flushFragments();
        result.add(lower);
      } else if (entry.length <= 1) {
        // Corrupted character-split fragments, e.g. ["[","\"","3","d","\"","]"]
        fragmentBuffer.push(entry);
      } else {
        flushFragments();
        extractCategoryTokens(entry, result);
      }
    }
    flushFragments();
  }

  if (result.size === 0 && fallbackCategory && isCategoryValue(fallbackCategory)) {
    result.add(fallbackCategory);
  }

  return Array.from(result);
}

/** Extract a usable URL from any gallery item format (string URL, GalleryItem
 *  object, or double-encoded JSON blobs created by the text[] column cycle). */
function extractGalleryUrl(item: unknown): string {
  if (typeof item === "string") {
    const direct = sanitizeMediaUrl(item);
    if (direct && (item.startsWith("http") || item.startsWith("/"))) return direct;
    try {
      const parsed: unknown = JSON.parse(item);
      if (typeof parsed === "string") return sanitizeMediaUrl(parsed) ?? "";
      if (parsed && typeof parsed === "object" && typeof (parsed as { url?: unknown }).url === "string") {
        return sanitizeMediaUrl((parsed as { url: string }).url) ?? "";
      }
    } catch {
      /* not JSON — skip */
    }
    return "";
  }
  if (item && typeof item === "object" && typeof (item as { url?: unknown }).url === "string") {
    return sanitizeMediaUrl((item as { url: string }).url) ?? "";
  }
  return "";
}

function normalizeGalleryItem(item: unknown, fallbackDate: string): GalleryItem {
  const safeUrl = extractGalleryUrl(item);
  if (!safeUrl) return { url: "", uploadedAt: fallbackDate };
  if (
    item &&
    typeof item === "object" &&
    typeof (item as { uploadedAt?: unknown }).uploadedAt === "string"
  ) {
    return { url: safeUrl, uploadedAt: (item as { uploadedAt: string }).uploadedAt };
  }
  if (typeof item === "string") {
    try {
      const parsed: unknown = JSON.parse(item);
      if (
        parsed &&
        typeof parsed === "object" &&
        typeof (parsed as { uploadedAt?: unknown }).uploadedAt === "string"
      ) {
        return { url: safeUrl, uploadedAt: (parsed as { uploadedAt: string }).uploadedAt };
      }
    } catch {
      /* ignore */
    }
  }
  return { url: safeUrl, uploadedAt: fallbackDate };
}

function normalizeProjectRow(p: Project): Project {
  return {
    ...p,
    tags: normalizeTags(p.tags, p.category),
    image: p.image ? sanitizeMediaUrl(p.image) : null,
    external_url: p.external_url ? sanitizeExternalUrl(p.external_url) : null,
    gallery: Array.isArray(p.gallery)
      ? p.gallery
          .map((item: unknown) => normalizeGalleryItem(item, p.updated_at ?? ""))
          .filter((g: GalleryItem) => g.url !== "")
      : p.gallery ?? null,
  };
}

function buildProjectPayload(
  fields: Partial<Project>,
): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  const payload: Record<string, unknown> = {};

  if (fields.title !== undefined) payload.title = String(fields.title).slice(0, 300);
  if (fields.meta !== undefined) payload.meta = String(fields.meta).slice(0, 300);
  if (fields.description !== undefined) {
    payload.description = String(fields.description).slice(0, 20000);
  }
  if (fields.category !== undefined && isCategoryValue(fields.category)) {
    payload.category = fields.category;
  }
  if (fields.tags !== undefined) {
    const cleanTags = normalizeTags(fields.tags, fields.category);
    payload.tags = cleanTags;
    if (cleanTags.length > 0 && payload.category === undefined) {
      payload.category = cleanTags[0];
    }
  }
  if (fields.image !== undefined) {
    const rawImg = (fields.image ?? "").trim();
    if (!rawImg) {
      payload.image = "";
    } else {
      const safe = sanitizeMediaUrl(rawImg);
      if (!safe) return { ok: false, error: "Invalid cover media URL." };
      payload.image = safe;
    }
  }
  if (fields.external_url !== undefined) {
    const rawExt = (fields.external_url ?? "").trim();
    if (!rawExt) {
      payload.external_url = null;
    } else {
      const safe = sanitizeExternalUrl(rawExt);
      if (!safe) return { ok: false, error: "Invalid external URL. Use https:// or http://." };
      payload.external_url = safe;
    }
  }
  if (fields.gallery !== undefined) {
    if (fields.gallery === null) {
      payload.gallery = [];
    } else if (Array.isArray(fields.gallery)) {
      const urls: string[] = [];
      for (const item of fields.gallery) {
        const rawUrl = typeof item === "string" ? item : item?.url;
        const safe = sanitizeMediaUrl(rawUrl);
        if (safe && !urls.includes(safe)) urls.push(safe);
      }
      // Supabase `gallery` column is `text[]` — always write plain URL strings.
      payload.gallery = urls;
    }
  }
  if (fields.order_index !== undefined && typeof fields.order_index === "number") {
    payload.order_index = Math.trunc(fields.order_index);
  }
  if (fields.sort_order !== undefined && typeof fields.sort_order === "number") {
    payload.sort_order = Math.trunc(fields.sort_order);
  }
  if (fields.is_pinned !== undefined) {
    payload.is_pinned = Boolean(fields.is_pinned);
  }

  return { ok: true, payload };
}

export async function sbFetchProjects(): Promise<Project[]> {
  if (!sb) return [];
  const { data, error } = await sb
    .from("projects")
    .select("*")
    .order("is_pinned", { ascending: false })
    .order("order_index", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    console.error("sbFetchProjects:", error.message);
    return [];
  }
  return ((data as Project[]) ?? []).map(normalizeProjectRow);
}

export async function sbInsertProject(
  project: Partial<Project>,
): Promise<DbResult<Project>> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const built = buildProjectPayload(project);
  if (!built.ok) return { ok: false, error: built.error };

  const { data, error } = await sb
    .from("projects")
    .insert(built.payload)
    .select()
    .single();
  if (error || !data) {
    console.error("sbInsertProject:", error?.message);
    return { ok: false, error: error?.message ?? "Insert failed" };
  }
  return { ok: true, data: normalizeProjectRow(data as Project) };
}

export async function sbUpdateProject(
  id: number,
  fields: Partial<Project>,
): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const built = buildProjectPayload(fields);
  if (!built.ok) return { ok: false, error: built.error };

  const { error } = await sb
    .from("projects")
    .update({ ...built.payload, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    console.error("sbUpdateProject:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function sbBatchUpdateProjectOrders(
  orders: { id: number; order_index: number; is_pinned?: boolean }[],
): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  if (orders.length === 0) return { ok: true };
  const client = sb;
  const now = new Date().toISOString();

  const results = await Promise.all(
    orders.map((item) => {
      const patch: Record<string, unknown> = {
        order_index: Math.trunc(item.order_index),
        updated_at: now,
      };
      if (item.is_pinned !== undefined) patch.is_pinned = Boolean(item.is_pinned);
      return client.from("projects").update(patch).eq("id", item.id);
    }),
  );

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("sbBatchUpdateProjectOrders:", failed.error.message);
    return { ok: false, error: failed.error.message };
  }
  return { ok: true };
}

export async function sbDeleteProject(id: number): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const { error } = await sb.from("projects").delete().eq("id", id);
  if (error) {
    console.error("sbDeleteProject:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

// ---------- Laboratory / SiteContent (single row, id = 1) ----------

export async function sbFetchLaboratoryWithStatus(): Promise<
  FetchStatusResult<Laboratory>
> {
  if (!sb) {
    return { data: { content: "" }, error: "Supabase not configured", connected: false };
  }
  const { data, error } = await sb
    .from("laboratory")
    .select("content")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    console.error("sbFetchLaboratory:", error.message);
    return { data: { content: "" }, error: error.message, connected: false };
  }
  return {
    data: { content: (data as Laboratory | null)?.content ?? "" },
    error: null,
    connected: true,
  };
}

export async function sbFetchLaboratory(): Promise<Laboratory> {
  const res = await sbFetchLaboratoryWithStatus();
  return res.data;
}

/**
 * Updates row `id = 1` first, falling back to `insert` only if the row does
 * not yet exist. This avoids the RLS trap where `.upsert()` fails when only
 * an UPDATE policy (not INSERT) is granted on `laboratory`.
 */
export async function sbSaveLaboratory(content: string): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const updated_at = new Date().toISOString();

  const { data, error } = await sb
    .from("laboratory")
    .update({ content, updated_at })
    .eq("id", 1)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("sbSaveLaboratory (update):", error.message);
    return { ok: false, error: error.message };
  }

  if (data) {
    return { ok: true };
  }

  const { error: insertError } = await sb
    .from("laboratory")
    .insert({ id: 1, content, updated_at });

  if (insertError) {
    console.error("sbSaveLaboratory (insert):", insertError.message);
    return { ok: false, error: insertError.message };
  }

  return { ok: true };
}

// ---------- Contacts ----------

function buildContactPayload(
  fields: Partial<Contact>,
): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  const payload: Record<string, unknown> = {};

  if (fields.label !== undefined) {
    payload.label = String(fields.label).trim().slice(0, 160);
  }
  if (fields.url !== undefined) {
    const raw = String(fields.url).trim();
    if (!raw) {
      payload.url = "";
    } else {
      const safe = sanitizeExternalUrl(raw, { allowMailto: true, allowTel: true });
      if (!safe) {
        return {
          ok: false,
          error: "Invalid contact URL. Allowed: https://, http://, mailto:, tel:.",
        };
      }
      payload.url = safe;
    }
  }
  if (fields.sort_order !== undefined && typeof fields.sort_order === "number") {
    payload.sort_order = Math.trunc(fields.sort_order);
  }

  return { ok: true, payload };
}

export async function sbFetchContactsWithStatus(): Promise<
  FetchStatusResult<Contact[]>
> {
  if (!sb) {
    return { data: [], error: "Supabase not configured", connected: false };
  }
  const { data, error } = await sb
    .from("contacts")
    .select("id, label, url, sort_order")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    console.error("sbFetchContacts:", error.message);
    return { data: [], error: error.message, connected: false };
  }
  return {
    data: (data as Contact[]) ?? [],
    error: null,
    connected: true,
  };
}

export async function sbFetchContacts(): Promise<Contact[]> {
  const res = await sbFetchContactsWithStatus();
  return res.data;
}

export async function sbInsertContact(
  contact: Partial<Contact>,
): Promise<DbResult<Contact>> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const built = buildContactPayload(contact);
  if (!built.ok) return { ok: false, error: built.error };

  const { data, error } = await sb
    .from("contacts")
    .insert(built.payload)
    .select("id, label, url, sort_order")
    .single();
  if (error || !data) {
    console.error("sbInsertContact:", error?.message);
    return { ok: false, error: error?.message ?? "Insert failed" };
  }
  return { ok: true, data: data as Contact };
}

export async function sbUpdateContact(
  id: number,
  fields: Partial<Contact>,
): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const built = buildContactPayload(fields);
  if (!built.ok) return { ok: false, error: built.error };

  const { error } = await sb
    .from("contacts")
    .update({ ...built.payload, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    console.error("sbUpdateContact:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function sbBatchUpdateContactOrders(
  orders: { id: number; sort_order: number }[],
): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  if (orders.length === 0) return { ok: true };
  const client = sb;
  const now = new Date().toISOString();

  const results = await Promise.all(
    orders.map((item) =>
      client
        .from("contacts")
        .update({ sort_order: Math.trunc(item.sort_order), updated_at: now })
        .eq("id", item.id),
    ),
  );

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("sbBatchUpdateContactOrders:", failed.error.message);
    return { ok: false, error: failed.error.message };
  }
  return { ok: true };
}

export async function sbDeleteContact(id: number): Promise<DbResult> {
  if (!sb) return { ok: false, error: "Supabase not configured" };
  const { error } = await sb.from("contacts").delete().eq("id", id);
  if (error) {
    console.error("sbDeleteContact:", error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
