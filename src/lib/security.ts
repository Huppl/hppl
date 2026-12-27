// Client- and server-safe security helpers for URL sanitization, upload
// validation, and cryptographic ID generation.

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

export interface SanitizeUrlOptions {
  allowMailto?: boolean;
  allowTel?: boolean;
}

/**
 * Validates and normalizes a user-supplied link URL.
 * Rejects dangerous schemes (`javascript:`, `vbscript:`, `data:`, etc.),
 * control characters, and protocol-relative URLs (`//evil.example`).
 * Returns the trimmed safe URL, or `null` if invalid/unsafe.
 */
export function sanitizeExternalUrl(
  raw: string | null | undefined,
  options: SanitizeUrlOptions = {},
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return null;

  // Safe same-page fragment.
  if (trimmed.startsWith("#")) {
    return trimmed;
  }

  // Safe single-slash relative path (block protocol-relative `//...`).
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol === "https:" || protocol === "http:") {
    return parsed.toString();
  }
  if (options.allowMailto && protocol === "mailto:") {
    // Require a non-empty recipient without header-injection characters.
    const body = trimmed.slice("mailto:".length);
    if (!body || /[\r\n]/.test(body)) return null;
    return trimmed;
  }
  if (options.allowTel && protocol === "tel:") {
    const body = trimmed.slice("tel:".length);
    if (!body || !/^[+0-9()\-\s.]+$/.test(body)) return null;
    return trimmed;
  }

  return null;
}

/**
 * Validates a media URL (cover image, gallery item, or video).
 * Allows `https:`, `http:`, single-slash relative `/...`, and `blob:` (for
 * local previews). Explicitly rejects `javascript:`, `vbscript:`, and `data:`
 * (including `data:image/svg+xml` and `data:text/html`).
 */
export function sanitizeMediaUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return null;

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol === "https:" || protocol === "http:" || protocol === "blob:") {
    return trimmed;
  }

  return null;
}

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
] as const;

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export const UPLOAD_ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm";

const MIME_TO_SPEC: ReadonlyMap<
  string,
  { kind: "image" | "gif" | "video"; safeExt: string; maxBytes: number }
> = new Map([
  ["image/jpeg", { kind: "image", safeExt: "jpg", maxBytes: MAX_IMAGE_BYTES }],
  ["image/png", { kind: "image", safeExt: "png", maxBytes: MAX_IMAGE_BYTES }],
  ["image/webp", { kind: "image", safeExt: "webp", maxBytes: MAX_IMAGE_BYTES }],
  ["image/avif", { kind: "image", safeExt: "avif", maxBytes: MAX_IMAGE_BYTES }],
  ["image/gif", { kind: "gif", safeExt: "gif", maxBytes: MAX_IMAGE_BYTES }],
  ["video/mp4", { kind: "video", safeExt: "mp4", maxBytes: MAX_VIDEO_BYTES }],
  ["video/webm", { kind: "video", safeExt: "webm", maxBytes: MAX_VIDEO_BYTES }],
]);

export type UploadValidationResult =
  | { ok: true; kind: "image" | "gif" | "video"; safeExt: string; mime: string }
  | { ok: false; error: string };

/**
 * Validates an uploaded file strictly by MIME type and size.
 * Derives the storage extension exclusively from the verified MIME type,
 * never from the user-supplied filename. Blocks SVG and HTML uploads to
 * prevent stored XSS on the storage origin.
 */
export function validateUploadFile(file: File): UploadValidationResult {
  if (!file || typeof file.size !== "number" || file.size <= 0) {
    return { ok: false, error: "File is empty." };
  }

  const mime = (file.type || "").trim().toLowerCase();
  if (mime === "image/svg+xml" || mime === "text/html" || mime === "application/xhtml+xml") {
    return {
      ok: false,
      error: "SVG and HTML files are blocked for security reasons.",
    };
  }

  const spec = MIME_TO_SPEC.get(mime);
  if (!spec) {
    return {
      ok: false,
      error: "Unsupported file type. Allowed: JPG, PNG, WebP, AVIF, GIF, MP4, WebM.",
    };
  }

  if (file.size > spec.maxBytes) {
    const limitMb = Math.round(spec.maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `File exceeds the ${limitMb} MB limit.`,
    };
  }

  return { ok: true, kind: spec.kind, safeExt: spec.safeExt, mime };
}

/**
 * Generates a cryptographically secure lowercase hex identifier using Web Crypto.
 */
export function randomHexId(bytes = 8): string {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  let out = "";
  for (let i = 0; i < arr.length; i += 1) {
    out += arr[i].toString(16).padStart(2, "0");
  }
  return out;
}
