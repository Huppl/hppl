const DASH_BIND_RE = /([^\s\u00A0])[ \t]+([—–])/g;
const INITIAL_RE = /(^|[\s\u00A0«("„—–])([А-ЯЁA-Z]\.)[ \t]+(?=\S)/g;
const RU_PREP_RE =
  /(^|[\s\u00A0«("„—–])(а|в|во|до|же|за|из|и|к|ко|ли|на|не|ни|но|о|об|обо|от|по|с|со|то|у|я|мы|вы|он|бы|да|для|при|про|без|над|под|как|или|чем|что|это|где|кто|х)[ \t]+(?=\S)/giu;
const EN_PREP_RE =
  /(^|[\s\u00A0«("„—–])(a|an|in|on|at|to|of|by|as|or|if|for|the|and|&)[ \t]+(?=\S)/gi;
const NUM_UNIT_RE =
  /(\d)[ \t]+(года|год|лет|г\.|px|мм|м²|%|₽)(?=[\s.,;:!?)]|$)/giu;
const THREE_D_RE =
  /(^|[\s\u00A0«("„])(3D)[ \t]+(?=[А-ЯЁA-Zа-яёa-z]{3,})/giu;

function fixLineWidows(line: string): string {
  if (!line || !/[ \t]/.test(line)) return line;

  let out = line;

  // Bind em-dash and en-dash to the preceding word so dashes never start a line.
  out = out.replace(DASH_BIND_RE, "$1\u00A0$2");

  // Bind single-letter initials (run twice for chained initials like "А. С. Пушкин").
  out = out.replace(INITIAL_RE, "$1$2\u00A0");
  out = out.replace(INITIAL_RE, "$1$2\u00A0");

  // Bind Russian prepositions, conjunctions, particles, and short pronouns (run twice for chains).
  out = out.replace(RU_PREP_RE, "$1$2\u00A0");
  out = out.replace(RU_PREP_RE, "$1$2\u00A0");

  // Bind English short prepositions, articles, and conjunctions (run twice for chains).
  out = out.replace(EN_PREP_RE, "$1$2\u00A0");
  out = out.replace(EN_PREP_RE, "$1$2\u00A0");

  // Bind numbers to trailing short units / year nouns.
  out = out.replace(NUM_UNIT_RE, "$1\u00A0$2");

  // Bind standalone "3D" to an immediately following noun (3+ letters).
  out = out.replace(THREE_D_RE, "$1$2\u00A0");

  return out;
}

/**
 * Inserts non-breaking spaces (\u00A0) to prevent hanging prepositions,
 * conjunctions, particles, initials, and leading dashes across RU/EN copy.
 */
export function fixWidows(text: string): string {
  if (!text || !/[ \t]/.test(text)) return text;
  if (!text.includes("\n")) return fixLineWidows(text);
  return text.split("\n").map(fixLineWidows).join("\n");
}
