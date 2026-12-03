/**
 * Lookalike Lists — types and pure helpers shared by server and client.
 * One separate list of reference accounts per creator.
 */

export const LOOKALIKE_PLATFORMS = ["instagram", "tiktok"] as const;
export type LookalikePlatform = (typeof LOOKALIKE_PLATFORMS)[number];

export const LOOKALIKE_STATUSES = ["active", "dead"] as const;
export type LookalikeStatus = (typeof LOOKALIKE_STATUSES)[number];

/** A list counts as overdue when nobody confirmed it within this many days. */
export const LOOKALIKE_REVIEW_INTERVAL_DAYS = 7;

export type LookalikeAccount = {
  id: string;
  model_id: string;
  platform: LookalikePlatform;
  username: string;
  profile_url: string;
  status: LookalikeStatus;
  note: string;
  added_by_id: string;
  added_by_name: string;
  updated_by_name: string;
  created_at: string;
  updated_at: string;
};

export type LookalikeReview = {
  reviewed_at: string;
  reviewed_by_name: string;
};

export type LookalikeListSummary = {
  model_id: string;
  model_name: string;
  active_count: number;
  dead_count: number;
  last_review: LookalikeReview | null;
};

export type LookalikeListBundle = {
  accounts: LookalikeAccount[];
  last_review: LookalikeReview | null;
};

export const LOOKALIKE_PLATFORM_LABEL: Record<LookalikePlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
};

const USERNAME_RE = /^[a-z0-9._]{1,30}$/;

/**
 * Accepts "@name", "name" or a full profile link and returns the bare lowercase username.
 * Returns "" when nothing usable is found (e.g. a link to a single reel).
 */
export function normalizeLookalikeUsername(raw: string): string {
  let v = (raw ?? "").trim();
  if (!v) return "";
  if (/^(https?:\/\/|www\.)/i.test(v) || /(instagram|tiktok)\.com\//i.test(v)) {
    const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    try {
      const u = new URL(withProto);
      const first = u.pathname.split("/").filter(Boolean)[0] ?? "";
      // Post links carry no username in the first segment.
      if (["p", "reel", "reels", "tv", "stories", "explore", "video", "t"].includes(first.toLowerCase())) {
        return "";
      }
      // TikTok profiles are always /@name; anything else (vm.tiktok.com short links) is a video.
      if (/tiktok\.com$/i.test(u.hostname) && !first.startsWith("@")) return "";
      v = first;
    } catch {
      return "";
    }
  }
  v = v.replace(/^@+/, "").replace(/\/+$/, "").toLowerCase();
  return USERNAME_RE.test(v) ? v : "";
}

/** Guess the platform from a pasted link; null when the input is a bare username. */
export function detectLookalikePlatform(raw: string): LookalikePlatform | null {
  const v = (raw ?? "").toLowerCase();
  if (v.includes("tiktok.com")) return "tiktok";
  if (v.includes("instagram.com")) return "instagram";
  return null;
}

export function buildLookalikeProfileUrl(platform: LookalikePlatform, username: string): string {
  if (!username) return "";
  return platform === "tiktok"
    ? `https://www.tiktok.com/@${username}`
    : `https://www.instagram.com/${username}/`;
}

/** Whole days since the last confirmation; null when the list was never confirmed. */
export function daysSinceLookalikeReview(review: LookalikeReview | null, now = Date.now()): number | null {
  if (!review?.reviewed_at) return null;
  const t = new Date(review.reviewed_at).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now - t) / 86_400_000));
}

export function isLookalikeReviewOverdue(review: LookalikeReview | null, now = Date.now()): boolean {
  const d = daysSinceLookalikeReview(review, now);
  return d === null || d >= LOOKALIKE_REVIEW_INTERVAL_DAYS;
}
