// Supabase data-access layer. Optional: if the NEXT_PUBLIC_ env vars are unset,
// the client is null and reads return empty (callers fall back to static data),
// writes are no-ops. The site is fully functional statically without Supabase.
//
// The anon/publishable key is safe for the browser (it ships in client JS by
// design); row-level-security in Supabase gates all writes to the admin user.
import { CATEGORIES } from "@/data/site";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Contact, GalleryItem, Laboratory, Project } from "@/lib/types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const ADMIN_EMAIL = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "";

export const sb: SupabaseClient | null =
  url && key ? createClient(url, key) : null;

export const supabaseEnabled = sb !== null;

// ---------- Storage (image uploads) ----------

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
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob),
        "image/webp",
        quality,
      );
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

  const isVideo = file.type.startsWith("video/");
  const isGif = file.type === "image/gif";

  // Convert images (except GIF) to WebP on the client before uploading
  let uploadBlob: Blob = file;
  let ext = "webp";
  let contentType = file.type || "image/jpeg";

  if (isVideo) {
    ext = file.name.split(".").pop() || "mp4";
    contentType = file.type || `video/${ext}`;
  } else if (isGif) {
    ext = "gif";
    contentType = "image/gif";
  } else {
    const webpBlob = await convertToWebP(file);
    if (webpBlob) {
      uploadBlob = webpBlob;
      contentType = "image/webp";
    }
  }

  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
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

export async function sbDeleteImage(url: string): Promise<boolean> {
  if (!sb) return false;
  try {
    const bucketUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/images/`;
    if (!url.startsWith(bucketUrl)) return false;
    const path = url.slice(bucketUrl.length);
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
export async function sbSignIn(password: string) {
  if (!sb) return { error: new Error("Supabase not configured") };
  return sb.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
}

export async function sbSignOut() {
  await sb?.auth.signOut();
}

export async function sbIsAuthenticated(): Promise<boolean> {
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  return !!data?.session;
}

// ---------- Projects ----------

/** Extract a usable URL from any gallery item format (string URL, GalleryItem
 *  object, or double-encoded JSON blobs created by the text[] column cycle). */
function extractGalleryUrl(item: unknown): string {
  if (typeof item === "string") {
    // Plain URL string
    if (item.startsWith("http")) return item;
    // Try parsing as JSON (single or double-encoded)
    try {
      const parsed = JSON.parse(item);
      if (typeof parsed === "string") return parsed; // double-encoded string
      if (parsed && typeof parsed.url === "string") return parsed.url;
    } catch { /* not JSON — skip */ }
    return "";
  }
  if (item && typeof item === "object" && typeof (item as { url?: string }).url === "string") {
    return (item as { url: string }).url;
  }
  return "";
}

function normalizeGalleryItem(item: unknown, fallbackDate: string): GalleryItem {
  const url = extractGalleryUrl(item);
  if (!url) return { url: "", uploadedAt: fallbackDate };
  if (item && typeof item === "object" && typeof (item as { uploadedAt?: string }).uploadedAt === "string") {
    return { url, uploadedAt: (item as { uploadedAt: string }).uploadedAt };
  }
  if (typeof item === "string") {
    try {
      const parsed = JSON.parse(item);
      if (parsed && typeof parsed === "object" && typeof parsed.uploadedAt === "string") {
        return { url, uploadedAt: parsed.uploadedAt };
      }
    } catch { /* ignore */ }
  }
  return { url, uploadedAt: fallbackDate };
}

// Some rows contain JSON strings and stray characters from old tag edits.
function normalizeTags(value: unknown) {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return undefined; }
  }
  if (!Array.isArray(value)) return undefined;
  const tags = new Set(value);
  const valid = CATEGORIES.map(c => c.value).filter(tag => tags.has(tag));
  return valid.length ? valid : undefined;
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
  // Normalize gallery: Supabase text[] column stores URL strings, but some
  // entries got double-encoded as JSON when objects were saved to text[].
  return ((data as Project[]) ?? []).map((p) => ({
    ...p,
    tags: normalizeTags(p.tags),
    gallery: Array.isArray(p.gallery)
      ? (p.gallery
          .map((item: unknown) => normalizeGalleryItem(item, p.updated_at ?? ""))
          .filter((g: GalleryItem) => g.url !== "") as GalleryItem[])
      : p.gallery ?? null,
  }));
}

export async function sbInsertProject(
  project: Partial<Project>,
): Promise<Project | null> {
  if (!sb) return null;
  const { data, error } = await sb.from("projects").insert(project).select().single();
  if (error) {
    console.error("sbInsertProject:", error.message);
    return null;
  }
  return data as Project;
}

export async function sbUpdateProject(
  id: number,
  fields: Partial<Project>,
): Promise<boolean> {
  if (!sb) return false;
  const { error } = await sb
    .from("projects")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("sbUpdateProject:", error.message);
  return !error;
}

export async function sbDeleteProject(id: number): Promise<boolean> {
  if (!sb) return false;
  const { error } = await sb.from("projects").delete().eq("id", id);
  if (error) console.error("sbDeleteProject:", error.message);
  return !error;
}

// ---------- Laboratory (single row, id = 1) ----------
export async function sbFetchLaboratory(): Promise<Laboratory> {
  if (!sb) return { content: "" };
  const { data, error } = await sb
    .from("laboratory")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    console.error("sbFetchLaboratory:", error.message);
    return { content: "" };
  }
  return (data as Laboratory) ?? { content: "" };
}

export async function sbSaveLaboratory(content: string): Promise<boolean> {
  if (!sb) return false;
  const { error } = await sb
    .from("laboratory")
    .upsert({ id: 1, content, updated_at: new Date().toISOString() });
  if (error) console.error("sbSaveLaboratory:", error.message);
  return !error;
}

// ---------- Contacts ----------
export async function sbFetchContacts(): Promise<Contact[]> {
  if (!sb) return [];
  const { data, error } = await sb
    .from("contacts")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    console.error("sbFetchContacts:", error.message);
    return [];
  }
  return (data as Contact[]) ?? [];
}

export async function sbInsertContact(
  contact: Partial<Contact>,
): Promise<Contact | null> {
  if (!sb) return null;
  const { data, error } = await sb.from("contacts").insert(contact).select().single();
  if (error) {
    console.error("sbInsertContact:", error.message);
    return null;
  }
  return data as Contact;
}

export async function sbUpdateContact(
  id: number,
  fields: Partial<Contact>,
): Promise<boolean> {
  if (!sb) return false;
  const { error } = await sb.from("contacts").update(fields).eq("id", id);
  if (error) console.error("sbUpdateContact:", error.message);
  return !error;
}

export async function sbDeleteContact(id: number): Promise<boolean> {
  if (!sb) return false;
  const { error } = await sb.from("contacts").delete().eq("id", id);
  if (error) console.error("sbDeleteContact:", error.message);
  return !error;
}
