import { DEFAULT_LABORATORY } from "@/data/site";
import type { Lang } from "@/lib/translations";
import type {
  AboutFact,
  ArchiveGridDensity,
  CategoryValue,
  DisciplineItem,
  LocalizedText,
  ProjectSpanOverride,
  SiteContentConfig,
} from "@/lib/types";

const VALID_CATEGORIES = new Set<CategoryValue>([
  "3d",
  "web",
  "branding",
  "art",
  "ai",
  "type",
  "motion",
]);

const VALID_DENSITIES = new Set<ArchiveGridDensity>(["editorial", "compact", "wide"]);
const VALID_ARCHIVE_VIEWS = new Set<"visual" | "index">(["visual", "index"]);
const VALID_SPAN_OVERRIDES = new Set<ProjectSpanOverride>(["auto", "standard", "wide"]);

export function isValidCategoryValue(value: unknown): value is CategoryValue {
  return typeof value === "string" && VALID_CATEGORIES.has(value as CategoryValue);
}

export function createDefaultSiteContent(): SiteContentConfig {
  return {
    __hpl_v: 2,
    about: {
      title: { ru: "Обо мне", en: "About Me" },
      bio: { ru: DEFAULT_LABORATORY, en: "" },
      facts: [
        {
          id: "fact-practice",
          label: { ru: "Практика", en: "Practice" },
          value: { ru: "Айдентика, 3D, веб, ивенты", en: "Identity, 3D, web, events" },
        },
        {
          id: "fact-location",
          label: { ru: "Локация", en: "Location" },
          value: { ru: "Москва", en: "Moscow" },
        },
        {
          id: "fact-base",
          label: { ru: "База", en: "Base" },
          value: {
            ru: "Школа дизайна НИУ ВШЭ / CSM",
            en: "HSE Art & Design School / CSM",
          },
        },
      ],
    },
    disciplinesHeading: { ru: "Направления", en: "Disciplines" },
    disciplines: [
      {
        id: "disc-3d",
        label: { ru: "3D", en: "3D" },
        filterCategory: "3d",
        visible: true,
      },
      {
        id: "disc-web",
        label: { ru: "Веб-дизайн", en: "Web Design" },
        filterCategory: "web",
        visible: true,
      },
      {
        id: "disc-branding",
        label: { ru: "Брендинг", en: "Branding" },
        filterCategory: "branding",
        visible: true,
      },
      {
        id: "disc-art",
        label: { ru: "Арт", en: "Art" },
        filterCategory: "art",
        visible: true,
      },
      {
        id: "disc-ai",
        label: { ru: "Нейросети", en: "AI" },
        filterCategory: "ai",
        visible: true,
      },
      {
        id: "disc-type",
        label: { ru: "Типографика", en: "Typography" },
        filterCategory: "type",
        visible: true,
      },
      {
        id: "disc-motion",
        label: { ru: "Моушн", en: "Motion" },
        filterCategory: "motion",
        visible: true,
      },
    ],
    collaboration: {
      title: { ru: "Готов к сотрудничеству", en: "Open to Collaborations" },
      description: {
        ru: "Айдентика, 3D, веб-системы и ивенты — напишите на почту или в Telegram.",
        en: "Identity, 3D, web systems & events — reach out by email or Telegram.",
      },
      availabilityEnabled: false,
      availabilityText: { ru: "", en: "" },
    },
    display: {
      defaultArchiveView: "visual",
      archiveGridDensity: "editorial",
      stageAutoplay: true,
      projectSpanOverrides: {},
    },
  };
}

export const DEFAULT_SITE_CONTENT: SiteContentConfig = createDefaultSiteContent();

function safeString(value: unknown, fallback: string, maxLen = 4000): string {
  if (typeof value !== "string") return fallback;
  return value.slice(0, maxLen);
}

function parseLocalized(raw: unknown, fallback: LocalizedText, maxLen = 4000): LocalizedText {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    ru: safeString(obj.ru, fallback.ru, maxLen),
    en: safeString(obj.en, fallback.en, maxLen),
  };
}

function parseFacts(raw: unknown, fallback: AboutFact[]): AboutFact[] {
  if (!Array.isArray(raw)) return fallback.map((f) => ({ id: f.id, label: { ...f.label }, value: { ...f.value } }));
  const out: AboutFact[] = [];
  for (let i = 0; i < raw.length && i < 30; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const id = safeString(obj.id, `fact-${i + 1}`, 80).trim() || `fact-${i + 1}`;
    out.push({
      id,
      label: parseLocalized(obj.label, { ru: "", en: "" }, 120),
      value: parseLocalized(obj.value, { ru: "", en: "" }, 300),
    });
  }
  return out;
}

function parseDisciplines(raw: unknown, fallback: DisciplineItem[]): DisciplineItem[] {
  if (!Array.isArray(raw)) {
    return fallback.map((d) => ({
      id: d.id,
      label: { ...d.label },
      filterCategory: d.filterCategory,
      visible: d.visible,
    }));
  }
  const out: DisciplineItem[] = [];
  for (let i = 0; i < raw.length && i < 40; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const id = safeString(obj.id, `disc-${i + 1}`, 80).trim() || `disc-${i + 1}`;
    const rawCat = obj.filterCategory;
    const filterCategory: CategoryValue | "" = isValidCategoryValue(rawCat) ? rawCat : "";
    out.push({
      id,
      label: parseLocalized(obj.label, { ru: "", en: "" }, 120),
      filterCategory,
      visible: typeof obj.visible === "boolean" ? obj.visible : true,
    });
  }
  return out;
}

function parseSpanOverrides(raw: unknown): Record<string, ProjectSpanOverride> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: Record<string, ProjectSpanOverride> = {};
  const keys = Object.keys(obj).slice(0, 500);
  for (const key of keys) {
    if (!/^\d{1,12}$/.test(key)) continue;
    const val = obj[key];
    if (typeof val === "string" && VALID_SPAN_OVERRIDES.has(val as ProjectSpanOverride)) {
      if (val !== "auto") {
        out[key] = val as ProjectSpanOverride;
      }
    }
  }
  return out;
}

/**
 * Parses `laboratory.content` into a validated `SiteContentConfig`.
 * Backward-compatible: if the DB holds legacy plain-text bio prose, it maps
 * straight into `about.bio.ru` while keeping all default v0.6.0 labels/layout.
 */
export function parseSiteContent(raw: string | null | undefined): SiteContentConfig {
  const defaults = createDefaultSiteContent();
  if (typeof raw !== "string") return defaults;
  const trimmed = raw.trim();
  if (!trimmed) return defaults;

  if (!trimmed.startsWith("{")) {
    return {
      ...defaults,
      about: {
        ...defaults.about,
        bio: { ru: trimmed, en: "" },
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ...defaults,
      about: {
        ...defaults.about,
        bio: { ru: trimmed, en: "" },
      },
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return defaults;
  }

  const root = parsed as Record<string, unknown>;
  if (root.__hpl_v !== 2) {
    // Unknown JSON payload — preserve safely as plain bio text rather than crashing.
    return {
      ...defaults,
      about: {
        ...defaults.about,
        bio: { ru: trimmed, en: "" },
      },
    };
  }

  const aboutRaw = (root.about && typeof root.about === "object"
    ? root.about
    : {}) as Record<string, unknown>;
  const collabRaw = (root.collaboration && typeof root.collaboration === "object"
    ? root.collaboration
    : {}) as Record<string, unknown>;
  const displayRaw = (root.display && typeof root.display === "object"
    ? root.display
    : {}) as Record<string, unknown>;

  const rawView = displayRaw.defaultArchiveView;
  const defaultArchiveView: "visual" | "index" =
    typeof rawView === "string" && VALID_ARCHIVE_VIEWS.has(rawView as "visual" | "index")
      ? (rawView as "visual" | "index")
      : defaults.display.defaultArchiveView;

  const rawDensity = displayRaw.archiveGridDensity;
  const archiveGridDensity: ArchiveGridDensity =
    typeof rawDensity === "string" && VALID_DENSITIES.has(rawDensity as ArchiveGridDensity)
      ? (rawDensity as ArchiveGridDensity)
      : defaults.display.archiveGridDensity;

  return {
    __hpl_v: 2,
    about: {
      title: parseLocalized(aboutRaw.title, defaults.about.title, 140),
      bio: parseLocalized(aboutRaw.bio, defaults.about.bio, 12000),
      facts: parseFacts(aboutRaw.facts, defaults.about.facts),
    },
    disciplinesHeading: parseLocalized(
      root.disciplinesHeading,
      defaults.disciplinesHeading,
      140,
    ),
    disciplines: parseDisciplines(root.disciplines, defaults.disciplines),
    collaboration: {
      title: parseLocalized(collabRaw.title, defaults.collaboration.title, 160),
      description: parseLocalized(
        collabRaw.description,
        defaults.collaboration.description,
        600,
      ),
      availabilityEnabled:
        typeof collabRaw.availabilityEnabled === "boolean"
          ? collabRaw.availabilityEnabled
          : false,
      availabilityText: parseLocalized(
        collabRaw.availabilityText,
        defaults.collaboration.availabilityText,
        180,
      ),
    },
    display: {
      defaultArchiveView,
      archiveGridDensity,
      stageAutoplay:
        typeof displayRaw.stageAutoplay === "boolean"
          ? displayRaw.stageAutoplay
          : defaults.display.stageAutoplay,
      projectSpanOverrides: parseSpanOverrides(displayRaw.projectSpanOverrides),
    },
  };
}

/**
 * Serializes a validated `SiteContentConfig` into JSON for `laboratory.content`.
 */
export function serializeSiteContent(config: SiteContentConfig): string {
  const cleanOverrides: Record<string, ProjectSpanOverride> = {};
  for (const [k, v] of Object.entries(config.display.projectSpanOverrides)) {
    if (/^\d{1,12}$/.test(k) && (v === "standard" || v === "wide")) {
      cleanOverrides[k] = v;
    }
  }

  const normalized: SiteContentConfig = {
    __hpl_v: 2,
    about: {
      title: {
        ru: config.about.title.ru.trim(),
        en: config.about.title.en.trim(),
      },
      bio: {
        ru: config.about.bio.ru.trim(),
        en: config.about.bio.en.trim(),
      },
      facts: config.about.facts
        .map((f) => ({
          id: f.id.trim() || "fact",
          label: { ru: f.label.ru.trim(), en: f.label.en.trim() },
          value: { ru: f.value.ru.trim(), en: f.value.en.trim() },
        }))
        .filter((f) => f.label.ru || f.label.en || f.value.ru || f.value.en),
    },
    disciplinesHeading: {
      ru: config.disciplinesHeading.ru.trim(),
      en: config.disciplinesHeading.en.trim(),
    },
    disciplines: config.disciplines
      .map((d) => ({
        id: d.id.trim() || "disc",
        label: { ru: d.label.ru.trim(), en: d.label.en.trim() },
        filterCategory: (isValidCategoryValue(d.filterCategory)
          ? d.filterCategory
          : "") as CategoryValue | "",
        visible: Boolean(d.visible),
      }))
      .filter((d) => d.label.ru || d.label.en),
    collaboration: {
      title: {
        ru: config.collaboration.title.ru.trim(),
        en: config.collaboration.title.en.trim(),
      },
      description: {
        ru: config.collaboration.description.ru.trim(),
        en: config.collaboration.description.en.trim(),
      },
      availabilityEnabled: Boolean(config.collaboration.availabilityEnabled),
      availabilityText: {
        ru: config.collaboration.availabilityText.ru.trim(),
        en: config.collaboration.availabilityText.en.trim(),
      },
    },
    display: {
      defaultArchiveView:
        config.display.defaultArchiveView === "index" ? "index" : "visual",
      archiveGridDensity: VALID_DENSITIES.has(config.display.archiveGridDensity)
        ? config.display.archiveGridDensity
        : "editorial",
      stageAutoplay: Boolean(config.display.stageAutoplay),
      projectSpanOverrides: cleanOverrides,
    },
  };

  return JSON.stringify(normalized);
}

/**
 * Picks localized copy with graceful fallback between RU, EN, and default text.
 */
export function pickLocalized(
  text: LocalizedText | undefined,
  lang: Lang,
  fallback: string,
): string {
  const ru = text?.ru?.trim() ?? "";
  const en = text?.en?.trim() ?? "";
  if (lang === "en") {
    return en || fallback || ru;
  }
  return ru || fallback || en;
}
