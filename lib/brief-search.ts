/**
 * Token search for posting briefs (and reusable elsewhere).
 * Query matches when every word appears as a substring in the haystack,
 * in any order — after normalizing case, accents, and separators.
 */

/** Lowercase, strip accents, turn · / - / _ into spaces. */
export function normalizeBriefSearchText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[·\-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split a query into search tokens (empty if blank). */
export function briefSearchTokens(query: string): string[] {
  const normalized = normalizeBriefSearchText(query);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

/**
 * True when every query token appears as a substring somewhere in `haystack`
 * (haystack should already be normalized, or will be normalized here).
 */
export function matchesBriefSearch(haystack: string, query: string): boolean {
  const tokens = briefSearchTokens(query);
  if (!tokens.length) return true;
  const text = normalizeBriefSearchText(haystack);
  return tokens.every((token) => text.includes(token));
}

/** Build the combined searchable text for a posting brief list row. */
export function postingBriefSearchHaystack(parts: {
  title?: string | null;
  accountHandle?: string | null;
  modelName?: string | null;
  monthLabel?: string | null;
  videoNames?: (string | null | undefined)[];
}): string {
  const bits = [
    parts.title ?? "",
    parts.accountHandle ?? "",
    parts.modelName ?? "",
    parts.monthLabel ?? "",
    ...(parts.videoNames ?? []).map((v) => v ?? ""),
  ];
  return bits.filter(Boolean).join(" ");
}
