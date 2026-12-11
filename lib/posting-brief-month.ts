/**
 * Posting brief month / creation labels from `created_at`, bucketed in Europe/Athens
 * so late-evening Athens times do not spill into the next calendar month.
 */

import { ymdInAthens } from "@/lib/airtable-datetime";

const ATHENS_TZ = "Europe/Athens";

export type PostingBriefMonthInfo = {
  /** YYYY-MM calendar month in Europe/Athens */
  monthKey: string;
  /** e.g. "July 2026" */
  monthLabel: string;
  /** e.g. "16 Jul 2026" */
  createdLabel: string;
};

/**
 * Derive month key + display labels from a brief's `created_at` (UTC ISO).
 * Returns null when `created_at` is missing or invalid.
 */
export function getPostingBriefMonthInfo(
  createdAt: string | null | undefined,
): PostingBriefMonthInfo | null {
  const ymd = ymdInAthens(createdAt);
  if (!ymd || ymd.length < 7) return null;

  const d = new Date(String(createdAt).trim());
  if (Number.isNaN(d.getTime())) return null;

  const monthKey = ymd.slice(0, 7);

  const monthLabel = d.toLocaleDateString("en-US", {
    timeZone: ATHENS_TZ,
    month: "long",
    year: "numeric",
  });

  const createdLabel = d.toLocaleDateString("en-GB", {
    timeZone: ATHENS_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return { monthKey, monthLabel, createdLabel };
}
