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

// ── Privacy-First Site Analytics ──

export type AnalyticsEventType =
  | "pageview"
  | "project_view"
  | "contact_click"
  | "project_external_click"
  | "email_copy";

export type AnalyticsRange = "7d" | "30d" | "90d" | "all";

export type AnalyticsDeviceType = "desktop" | "mobile" | "tablet";

export interface AnalyticsDailyPoint {
  date: string; // YYYY-MM-DD (UTC)
  pageviews: number;
  uniqueVisitors: number;
  clicks: number;
}

export interface AnalyticsSourceStat {
  source: string;
  visits: number;
  share: number;
}

export interface AnalyticsPageStat {
  path: string;
  views: number;
  uniqueVisitors: number;
}

export interface AnalyticsProjectStat {
  projectId: number;
  views: number;
  externalClicks: number;
}

export interface AnalyticsClickStat {
  eventType: "contact_click" | "project_external_click" | "email_copy";
  label: string;
  url: string;
  clicks: number;
}

export interface AnalyticsRecentEvent {
  id: number;
  createdAt: string;
  eventType: AnalyticsEventType;
  path: string;
  referrerHost: string;
  utmSource: string | null;
  deviceType: AnalyticsDeviceType;
  targetLabel: string | null;
  projectId: number | null;
}

export interface AnalyticsReport {
  range: AnalyticsRange;
  generatedAt: string;
  summary: {
    pageviews: number;
    uniqueVisitors: number;
    projectViews: number;
    linkClicks: number;
    emailCopies: number;
    clickThroughRate: number;
  };
  dailySeries: AnalyticsDailyPoint[];
  sources: AnalyticsSourceStat[];
  topPages: AnalyticsPageStat[];
  topProjects: AnalyticsProjectStat[];
  linkClicks: AnalyticsClickStat[];
  devices: Record<AnalyticsDeviceType, number>;
  recentEvents: AnalyticsRecentEvent[];
}
