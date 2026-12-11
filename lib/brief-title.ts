/**
 * Parse posting brief titles of the form:
 *   "Model · C2 · P22 · Concept"
 * Separators may be ·, •, |, or plain spaces around C#/P#.
 */

export type ParsedBriefTitle = {
  matched: true;
  model: string;
  cycle: string;
  position: string;
  /** Numeric position for sorting (P22 → 22). */
  positionNumber: number;
  /** Numeric cycle for sorting (C2 → 2). */
  cycleNumber: number;
  concept: string;
};

export type UnparsedBriefTitle = {
  matched: false;
  raw: string;
};

export type BriefTitleParts = ParsedBriefTitle | UnparsedBriefTitle;

const TITLE_RE =
  /^(.+?)\s*[·•|]\s*(C\d+)\s*[·•|]\s*(P\d+)\s*[·•|]\s*(.+)$/i;

/** Fallback when separators are spaces: "Chloe C2 P22 Concept here" */
const TITLE_SPACE_RE =
  /^(.+?)\s+(C\d+)\s+(P\d+)\s+(.+)$/i;

function toParts(
  model: string,
  cycle: string,
  position: string,
  concept: string,
): ParsedBriefTitle {
  const cycleNumber = Number.parseInt(cycle.replace(/\D/g, ""), 10);
  const positionNumber = Number.parseInt(position.replace(/\D/g, ""), 10);
  return {
    matched: true,
    model: model.trim(),
    cycle: cycle.toUpperCase(),
    position: position.toUpperCase(),
    cycleNumber: Number.isFinite(cycleNumber) ? cycleNumber : 0,
    positionNumber: Number.isFinite(positionNumber) ? positionNumber : 0,
    concept: concept.trim(),
  };
}

/** Parse a posting brief title into model / cycle / position / concept. */
export function parseBriefTitle(title: string | null | undefined): BriefTitleParts {
  const raw = (title ?? "").trim();
  if (!raw) return { matched: false, raw: "" };

  const m = TITLE_RE.exec(raw) ?? TITLE_SPACE_RE.exec(raw);
  if (!m) return { matched: false, raw };

  return toParts(m[1], m[2], m[3], m[4]);
}

/** Display title: concept when parsed, otherwise full title. */
export function briefDisplayTitle(title: string | null | undefined): string {
  const parts = parseBriefTitle(title);
  if (parts.matched && parts.concept) return parts.concept;
  return (title ?? "").trim() || "Untitled";
}

/** Cycle label for grouping (e.g. "C2"), or empty when unknown. */
export function briefCycleKey(title: string | null | undefined): string {
  const parts = parseBriefTitle(title);
  return parts.matched ? parts.cycle : "";
}

/** Natural numeric compare of position numbers (P01 before P10). */
export function compareBriefPosition(
  aTitle: string | null | undefined,
  bTitle: string | null | undefined,
): number {
  const a = parseBriefTitle(aTitle);
  const b = parseBriefTitle(bTitle);
  const an = a.matched ? a.positionNumber : Number.POSITIVE_INFINITY;
  const bn = b.matched ? b.positionNumber : Number.POSITIVE_INFINITY;
  if (an !== bn) return an - bn;
  return (aTitle ?? "").localeCompare(bTitle ?? "");
}

/** Natural numeric compare of cycle then position. */
export function compareBriefCycleThenPosition(
  aTitle: string | null | undefined,
  bTitle: string | null | undefined,
): number {
  const a = parseBriefTitle(aTitle);
  const b = parseBriefTitle(bTitle);
  const ac = a.matched ? a.cycleNumber : Number.POSITIVE_INFINITY;
  const bc = b.matched ? b.cycleNumber : Number.POSITIVE_INFINITY;
  if (ac !== bc) return ac - bc;
  return compareBriefPosition(aTitle, bTitle);
}
