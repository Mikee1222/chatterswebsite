/**
 * Lookalike Lists — one separate list of reference accounts per creator.
 * Built by the researcher and kept as an archive: accounts are never deleted,
 * only switched between active and dead, so a new researcher inherits the full picture.
 */

import "server-only";

import { getSupabaseServiceClient } from "@/lib/supabase-server";
import { listActiveGunzoTeamModelss } from "@/services/modelss";
import {
  buildLookalikeProfileUrl,
  normalizeLookalikeUsername,
  type LookalikeAccount,
  type LookalikeListBundle,
  type LookalikeListSummary,
  type LookalikePlatform,
  type LookalikeReview,
  type LookalikeStatus,
} from "@/lib/lookalike-lists-shared";

const ACCOUNTS = "lookalike_accounts";
const REVIEWS = "lookalike_list_reviews";
const NOTE_MAX = 500;

export class LookalikeListError extends Error {
  constructor(
    message: string,
    public readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message);
    this.name = "LookalikeListError";
  }
}

type Actor = { id: string; name: string };

function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}
function platformOf(v: unknown): LookalikePlatform {
  return v === "tiktok" ? "tiktok" : "instagram";
}
function statusOf(v: unknown): LookalikeStatus {
  return v === "dead" ? "dead" : "active";
}

function mapAccount(row: Record<string, unknown>): LookalikeAccount {
  return {
    id: str(row.id),
    model_id: str(row.model_id),
    platform: platformOf(row.platform),
    username: str(row.username),
    profile_url: str(row.profile_url),
    status: statusOf(row.status),
    note: str(row.note),
    added_by_id: str(row.added_by_id),
    added_by_name: str(row.added_by_name),
    updated_by_name: str(row.updated_by_name),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

function mapReview(row: Record<string, unknown> | null | undefined): LookalikeReview | null {
  if (!row) return null;
  const at = str(row.reviewed_at);
  if (!at) return null;
  return { reviewed_at: at, reviewed_by_name: str(row.reviewed_by_name) };
}

function isUniqueViolation(error: { code?: string } | null): boolean {
  return error?.code === "23505";
}

/** Creators that have a list: all active Gunzo Team creators. */
export async function listLookalikeModels(): Promise<Array<{ model_id: string; model_name: string }>> {
  const models = await listActiveGunzoTeamModelss();
  return models
    .map((m) => ({
      model_id: str(m.id || m.model_id),
      model_name: str(m.model_name || m.model_id || "Creator"),
    }))
    .filter((m) => m.model_id)
    .sort((a, b) => a.model_name.localeCompare(b.model_name));
}

export async function isLookalikeModel(modelId: string): Promise<boolean> {
  if (!modelId) return false;
  const models = await listLookalikeModels();
  return models.some((m) => m.model_id === modelId);
}

/**
 * Per-creator counts + last confirmation, for the creator picker.
 * `allowedModelIds` scopes the result for researchers; null = every creator.
 */
export async function listLookalikeSummaries(
  allowedModelIds: readonly string[] | null = null,
): Promise<LookalikeListSummary[]> {
  const sb = getSupabaseServiceClient();
  const all = await listLookalikeModels();
  const models = allowedModelIds === null ? all : all.filter((m) => allowedModelIds.includes(m.model_id));
  if (models.length === 0) return [];
  const ids = models.map((m) => m.model_id);

  const [accountsRes, reviewsRes] = await Promise.all([
    sb.from(ACCOUNTS).select("model_id,status").in("model_id", ids),
    sb
      .from(REVIEWS)
      .select("model_id,reviewed_at,reviewed_by_name")
      .in("model_id", ids)
      .order("reviewed_at", { ascending: false }),
  ]);
  if (accountsRes.error) throw new Error(`listLookalikeSummaries: ${accountsRes.error.message}`);
  if (reviewsRes.error) throw new Error(`listLookalikeSummaries: ${reviewsRes.error.message}`);

  const counts = new Map<string, { active: number; dead: number }>();
  for (const row of (accountsRes.data ?? []) as Record<string, unknown>[]) {
    const id = str(row.model_id);
    const c = counts.get(id) ?? { active: 0, dead: 0 };
    if (statusOf(row.status) === "dead") c.dead += 1;
    else c.active += 1;
    counts.set(id, c);
  }
  // Rows are newest-first, so the first one seen per creator is the latest.
  const lastReview = new Map<string, LookalikeReview>();
  for (const row of (reviewsRes.data ?? []) as Record<string, unknown>[]) {
    const id = str(row.model_id);
    if (lastReview.has(id)) continue;
    const r = mapReview(row);
    if (r) lastReview.set(id, r);
  }

  return models.map((m) => ({
    model_id: m.model_id,
    model_name: m.model_name,
    active_count: counts.get(m.model_id)?.active ?? 0,
    dead_count: counts.get(m.model_id)?.dead ?? 0,
    last_review: lastReview.get(m.model_id) ?? null,
  }));
}

export async function getLookalikeList(modelId: string): Promise<LookalikeListBundle> {
  const sb = getSupabaseServiceClient();
  const [accountsRes, reviewRes] = await Promise.all([
    sb
      .from(ACCOUNTS)
      .select("*")
      .eq("model_id", modelId)
      .order("status", { ascending: true })
      .order("created_at", { ascending: false }),
    sb
      .from(REVIEWS)
      .select("reviewed_at,reviewed_by_name")
      .eq("model_id", modelId)
      .order("reviewed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (accountsRes.error) throw new Error(`getLookalikeList: ${accountsRes.error.message}`);
  if (reviewRes.error) throw new Error(`getLookalikeList: ${reviewRes.error.message}`);
  return {
    accounts: ((accountsRes.data ?? []) as Record<string, unknown>[]).map(mapAccount),
    last_review: mapReview(reviewRes.data as Record<string, unknown> | null),
  };
}

export async function addLookalikeAccount(
  modelId: string,
  input: { platform: LookalikePlatform; username: string; note?: string },
  actor: Actor,
): Promise<LookalikeAccount> {
  const username = normalizeLookalikeUsername(input.username);
  if (!username) {
    throw new LookalikeListError("Enter a username or a profile link (not a link to a single video).");
  }
  const sb = getSupabaseServiceClient();
  const { data, error } = await sb
    .from(ACCOUNTS)
    .insert({
      model_id: modelId,
      platform: input.platform,
      username,
      profile_url: buildLookalikeProfileUrl(input.platform, username),
      status: "active",
      note: str(input.note).trim().slice(0, NOTE_MAX),
      added_by_id: actor.id,
      added_by_name: actor.name,
      updated_by_id: actor.id,
      updated_by_name: actor.name,
    })
    .select("*")
    .single();
  if (isUniqueViolation(error)) {
    throw new LookalikeListError(`@${username} is already in this creator's list.`, 409);
  }
  if (error) throw new Error(`addLookalikeAccount: ${error.message}`);
  return mapAccount(data as Record<string, unknown>);
}

export async function updateLookalikeAccount(
  modelId: string,
  accountId: string,
  patch: { status?: LookalikeStatus; note?: string; username?: string; platform?: LookalikePlatform },
  actor: Actor,
): Promise<LookalikeAccount> {
  const sb = getSupabaseServiceClient();
  const existing = await sb
    .from(ACCOUNTS)
    .select("*")
    .eq("id", accountId)
    .eq("model_id", modelId)
    .maybeSingle();
  if (existing.error) throw new Error(`updateLookalikeAccount: ${existing.error.message}`);
  if (!existing.data) throw new LookalikeListError("Account not found in this list.", 404);
  const current = mapAccount(existing.data as Record<string, unknown>);

  const next: Record<string, unknown> = {
    updated_by_id: actor.id,
    updated_by_name: actor.name,
    updated_at: new Date().toISOString(),
  };
  if (patch.status) next.status = patch.status;
  if (typeof patch.note === "string") next.note = patch.note.trim().slice(0, NOTE_MAX);

  const platform = patch.platform ?? current.platform;
  let username = current.username;
  if (typeof patch.username === "string") {
    username = normalizeLookalikeUsername(patch.username);
    if (!username) {
      throw new LookalikeListError("Enter a username or a profile link (not a link to a single video).");
    }
  }
  if (platform !== current.platform || username !== current.username) {
    next.platform = platform;
    next.username = username;
    next.profile_url = buildLookalikeProfileUrl(platform, username);
  }

  const { data, error } = await sb
    .from(ACCOUNTS)
    .update(next)
    .eq("id", accountId)
    .eq("model_id", modelId)
    .select("*")
    .single();
  if (isUniqueViolation(error)) {
    throw new LookalikeListError(`@${username} is already in this creator's list.`, 409);
  }
  if (error) throw new Error(`updateLookalikeAccount: ${error.message}`);
  return mapAccount(data as Record<string, unknown>);
}

/** Researcher confirms the list is up to date (weekly). History is kept. */
export async function confirmLookalikeListReviewed(modelId: string, actor: Actor): Promise<LookalikeReview> {
  const sb = getSupabaseServiceClient();
  const counts = await sb.from(ACCOUNTS).select("status").eq("model_id", modelId);
  if (counts.error) throw new Error(`confirmLookalikeListReviewed: ${counts.error.message}`);
  const rows = (counts.data ?? []) as Record<string, unknown>[];
  const dead = rows.filter((r) => statusOf(r.status) === "dead").length;
  const { data, error } = await sb
    .from(REVIEWS)
    .insert({
      model_id: modelId,
      reviewed_by_id: actor.id,
      reviewed_by_name: actor.name,
      active_count: rows.length - dead,
      dead_count: dead,
    })
    .select("reviewed_at,reviewed_by_name")
    .single();
  if (error) throw new Error(`confirmLookalikeListReviewed: ${error.message}`);
  const review = mapReview(data as Record<string, unknown>);
  if (!review) throw new Error("confirmLookalikeListReviewed: empty result");
  return review;
}
