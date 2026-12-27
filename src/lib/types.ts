// Domain types — mirror the Supabase `projects` / `contacts` / `laboratory` tables.
// See docs/data/CONTEXT.md for the schema of record.

export type CategoryValue =
  | "3d"
  | "web"
  | "branding"
  | "art"
  | "ai"
  | "type"
  | "motion";

export interface GalleryItem {
  url: string;
  uploadedAt: string; // ISO date string
}

export interface Project {
  id: number;
  title: string;
  meta: string; // short line, e.g. "// Branding // 2026"
  category: CategoryValue; // legacy single tag
  tags?: CategoryValue[]; // multiple tags (preferred)
  image: string | null; // path or URL; null → framed placeholder
  gallery?: GalleryItem[] | null; // array of gallery images with upload dates
  description: string;
  link?: string | null; // legacy; routing now uses /project/<id>
  external_url?: string | null;
  sort_order?: number | null;
  order_index?: number | null;
  is_pinned?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface Contact {
  id: number;
  label: string;
  url: string;
  sort_order?: number | null;
}

export interface Laboratory {
  content: string;
}

// ── Structured Site Content (stored as JSON in `laboratory.content`, id = 1) ──

export interface LocalizedText {
  ru: string;
  en: string;
}

export interface AboutFact {
  id: string;
  label: LocalizedText;
  value: LocalizedText;
}

export interface DisciplineItem {
  id: string;
  label: LocalizedText;
  filterCategory: CategoryValue | "";
  visible: boolean;
}

export type ArchiveGridDensity = "editorial" | "compact" | "wide";

export type ProjectSpanOverride = "auto" | "standard" | "wide";

export interface DisplaySettings {
  defaultArchiveView: "visual" | "index";
  archiveGridDensity: ArchiveGridDensity;
  stageAutoplay: boolean;
  projectSpanOverrides: Record<string, ProjectSpanOverride>;
}

export interface CollaborationSettings {
  title: LocalizedText;
  description: LocalizedText;
  availabilityEnabled: boolean;
  availabilityText: LocalizedText;
}

export interface AboutSettings {
  title: LocalizedText;
  bio: LocalizedText;
  facts: AboutFact[];
}

export interface SiteContentConfig {
  __hpl_v: 2;
  about: AboutSettings;
  disciplinesHeading: LocalizedText;
  disciplines: DisciplineItem[];
  collaboration: CollaborationSettings;
  display: DisplaySettings;
}

// ── Explicit Database / Auth / Security Result Contracts ──

export interface DbResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface FetchStatusResult<T> {
  data: T;
  error: string | null;
  connected: boolean;
}

export interface AdminUserInfo {
  id: string;
  email: string;
  lastSignInAt?: string | null;
}

export interface SecurityCheckItem {
  id: string;
  status: "pass" | "warn" | "fail";
  label: string;
  detail: string;
}

export interface SecurityCheckReport {
  checkedAt: string;
  user: AdminUserInfo;
  supabase: {
    configured: boolean;
    connected: boolean;
    projectsCount: number | null;
    laboratoryRowPresent: boolean;
    contactsCount: number | null;
    error: string | null;
  };
  server: {
    productionMode: boolean;
    httpsRequest: boolean;
    adminEmailAllowlistConfigured: boolean;
    loginRateLimitEnabled: boolean;
    sameOriginCheckEnabled: boolean;
    securityHeadersConfigured: boolean;
  };
  checks: SecurityCheckItem[];
}
