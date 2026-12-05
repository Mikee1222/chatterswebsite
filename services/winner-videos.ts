"use server";

import {
  createRecord,
  getRecord,
  listAllRecords,
  updateRecord,
  type AirtableRecord,
} from "@/lib/airtable-server";
import { uploadAirtableAttachment } from "@/lib/airtable-upload-attachment";
import { isSupabaseBackend } from "@/lib/data-backend";
import {
  coerceWinnerVideoContentType,
  coerceWinnerVideoQualityRating,
  coerceWinnerVideoStatus,
  isDuplicateLinkBlockingStatus,
  qualityRatingEmoji,
  winnerVideoLinksMatch,
  type WinnerVideoContentType,
  type WinnerVideoQualityRating,
  type WinnerVideoStatus,
} from "@/lib/winner-videos-helpers";
import {
  coerceScriptStatus,
  coerceScriptVideoType,
  type ScriptStatus,
  type ScriptVideoType,
} from "@/lib/creative-scripts-helpers";
import { notify } from "@/services/notification-service";
import { NOTIFICATION_ENTITY, NOTIFICATION_EVENT, NOTIFICATION_PRIORITY } from "@/lib/notification-types";
import { listUsersWithPermission } from "@/services/users";
import { PERMISSIONS, type Permission } from "@/lib/permissions";
import type { NotificationEventType, NotificationPriority } from "@/types";

const TABLE = "winner_videos";

/** Mirror Creative Scripts status onto linked Winner sourcing recreate slots (no-op if none). */
async function syncSourcingSlotStatus(
  winnerVideoId: string,
  scriptStatus: ScriptStatus,
): Promise<void> {
  if (!isSupabaseBackend()) return;
  try {
    const { syncSlotsForWinnerVideoId } = await import("./winner-sourcing");
    await syncSlotsForWinnerVideoId(winnerVideoId, scriptStatus);
  } catch (err) {
    console.error("[winner-sourcing] slot status sync failed", err);
  }
}

async function persistWinnerVideoFields(id: string, fields: Record<string, unknown>): Promise<void> {
  if (isSupabaseBackend()) {
    await (await import("./winner-videos-supabase")).updateWinnerVideoFields(id, fields);
    return;
  }
  await updateRecord(TABLE, id, fields);
}

/** Notify every active user whose role grants `permission` (e.g. winner_videos:manage reviewers). */
function assertScriptOrTextOnScreen(scriptText: string, textOnScreen: string): void {
  if (!scriptText.trim() && !textOnScreen.trim()) {
    throw new Error("Provide a script and/or a text-on-screen suggestion");
  }
}

async function notifyPermissionHolders(params: {
  permission: Permission;
  event_type: NotificationEventType;
  priority: NotificationPriority;
  title: string;
  body: string;
  entity_type: string;
  entity_id: string;
  actor_user_id?: string;
  excludeUserId?: string;
  triggerSource: string;
}): Promise<void> {
  const holders = await listUsersWithPermission(params.permission).catch(() => []);
  await Promise.all(
    holders
      .filter((u) => u.id && !(params.excludeUserId && u.id === params.excludeUserId))
      .map((u) =>
        notify({
          user_id: u.id,
          event_type: params.event_type,
          priority: params.priority,
          title: params.title,
          body: params.body,
          entity_type: params.entity_type,
          entity_id: params.entity_id,
          actor_user_id: params.actor_user_id,
          _triggerSource: params.triggerSource,
        }).catch((err) => console.error(`[${params.event_type}] notify holder failed`, err)),
      ),
  );
}

export type WinnerVideoAttachment = { url: string; filename?: string };

export interface WinnerVideoRecord {
  id: string;
  video_id: string;
  reference_model_id: string;
  reference_model_name: string;
  video_link: string;
  note: string;
  submitted_by_name: string;
  submitted_by_id: string;
  submitted_at: string | null;
  status: WinnerVideoStatus;
  rejection_reason: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  assigned_creator_name: string;
  recreation_deadline: string | null;
  recreation_link: string;
  views_at_submission: number | null;
  screenshot: WinnerVideoAttachment[];
  video_file: WinnerVideoAttachment[];
  transcript: string;
  script_status: ScriptStatus;
  script_video_type: ScriptVideoType | "";
  script_text: string;
  /** Optional on-screen text suggestion from the creative (alongside script_text). */
  text_on_screen_suggestion: string;
  /** Optional filming brief from the creative (alongside script_text). */
  script_brief: string;
  /** Signed URL for optional brief PDF/image; empty when none. */
  script_brief_attachment_url: string;
  script_brief_attachment_filename: string;
  script_submitted_by_name: string;
  script_submitted_by_id: string;
  script_submitted_at: string | null;
  script_reviewed_by_name: string;
  script_reviewed_at: string | null;
  script_rejection_reason: string;
  content_type: WinnerVideoContentType | "";
  /** Fill Bunches slot type (skit/ugc/text_on_screen/interview/clips/other). */
  sourcing_video_type: string;
  /** Free-text when sourcing_video_type is other. */
  video_type_other: string;
  /** Creative (staff with creative_scripts:submit) assigned to write the script on approve. */
  assigned_creative_name: string;
  assigned_creative_id: string;
  /** Winner sourcing bunch (Fill Bunches → Research Manage). Empty when non-bunch legacy. */
  bunch_id: string;
  bunch_name: string;
  /** Optional quality rating set on approve (👍 / 🌟 / 🔥). */
  quality_rating: WinnerVideoQualityRating | null;
  /** Admin guidance for Scripts / Shoot / Edit (distinct from researcher note). */
  admin_instructions: string;
}

export interface WinnerVideoFilters {
  status?: WinnerVideoStatus | "";
  content_type?: WinnerVideoContentType | "";
  script_status?: ScriptStatus | "";
  submitted_by_id?: string;
  script_submitted_by_id?: string;
  assigned_creative_id?: string;
  date_from?: string;
  date_to?: string;
}

type WinnerVideoFields = {
  video_id?: string;
  reference_model_id?: string;
  reference_model_name?: string;
  video_link?: string;
  note?: string;
  submitted_by_name?: string;
  submitted_by_id?: string;
  submitted_at?: string;
  status?: string;
  rejection_reason?: string;
  reviewed_by_name?: string;
  reviewed_at?: string | null;
  assigned_creator_name?: string;
  recreation_deadline?: string | null;
  recreation_link?: string;
  views_at_submission?: number | string | null;
  screenshot?: unknown;
  video_file?: unknown;
  transcript?: string;
  script_status?: string;
  script_video_type?: string;
  script_text?: string;
  text_on_screen_suggestion?: string;
  script_brief?: string;
  script_brief_attachment_url?: string;
  script_submitted_by_name?: string;
  script_submitted_by_id?: string;
  script_submitted_at?: string;
  script_reviewed_by_name?: string;
  script_reviewed_at?: string | null;
  script_rejection_reason?: string;
  content_type?: string;
  sourcing_video_type?: string;
  video_type_other?: string;
  assigned_creative_name?: string;
  assigned_creative_id?: string;
  bunch_id?: string | null;
  bunch_name?: string;
  quality_rating?: string | null;
  admin_instructions?: string | null;
};

function escapeFormulaString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function mapAttachments(raw: unknown): WinnerVideoAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((a): a is { url?: string; filename?: string } => a != null && typeof a === "object")
    .map((a) => ({ url: String(a.url ?? ""), filename: a.filename ? String(a.filename) : undefined }))
    .filter((a) => a.url.length > 0);
}

function coerceViews(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.round(raw);
  const n = Number.parseInt(String(raw), 10);
  return Number.isFinite(n) ? n : null;
}

function mapWinnerVideo(rec: AirtableRecord<WinnerVideoFields>): WinnerVideoRecord {
  const f = rec.fields ?? {};
  return {
    id: rec.id,
    video_id: String(f.video_id ?? rec.id),
    reference_model_id: String(f.reference_model_id ?? ""),
    reference_model_name: String(f.reference_model_name ?? ""),
    video_link: String(f.video_link ?? ""),
    note: String(f.note ?? ""),
    submitted_by_name: String(f.submitted_by_name ?? ""),
    submitted_by_id: String(f.submitted_by_id ?? ""),
    submitted_at: f.submitted_at?.trim() ? String(f.submitted_at) : null,
    status: coerceWinnerVideoStatus(f.status),
    rejection_reason: String(f.rejection_reason ?? ""),
    reviewed_by_name: String(f.reviewed_by_name ?? ""),
    reviewed_at: f.reviewed_at?.trim() ? String(f.reviewed_at) : null,
    assigned_creator_name: String(f.assigned_creator_name ?? ""),
    recreation_deadline: f.recreation_deadline?.trim() ? String(f.recreation_deadline) : null,
    recreation_link: String(f.recreation_link ?? ""),
    views_at_submission: coerceViews(f.views_at_submission),
    screenshot: mapAttachments(f.screenshot),
    video_file: mapAttachments(f.video_file),
    transcript: String(f.transcript ?? ""),
    script_status: coerceScriptStatus(f.script_status),
    script_video_type: coerceScriptVideoType(f.script_video_type),
    script_text: String(f.script_text ?? ""),
    text_on_screen_suggestion: String(f.text_on_screen_suggestion ?? ""),
    script_brief: String(f.script_brief ?? ""),
    script_brief_attachment_url: String(f.script_brief_attachment_url ?? ""),
    script_brief_attachment_filename: String(f.script_brief_attachment_url ?? "")
      .split("/")
      .pop()
      ?.replace(/^[a-f0-9-]+_\d+\./, "") || "",
    script_submitted_by_name: String(f.script_submitted_by_name ?? ""),
    script_submitted_by_id: String(f.script_submitted_by_id ?? ""),
    script_submitted_at: f.script_submitted_at?.trim() ? String(f.script_submitted_at) : null,
    script_reviewed_by_name: String(f.script_reviewed_by_name ?? ""),
    script_reviewed_at: f.script_reviewed_at?.trim() ? String(f.script_reviewed_at) : null,
    script_rejection_reason: String(f.script_rejection_reason ?? ""),
    content_type: coerceWinnerVideoContentType(f.content_type),
    sourcing_video_type: String(f.sourcing_video_type ?? ""),
    video_type_other: String(f.video_type_other ?? ""),
    assigned_creative_name: String(f.assigned_creative_name ?? ""),
    assigned_creative_id: String(f.assigned_creative_id ?? ""),
    bunch_id: String(f.bunch_id ?? ""),
    bunch_name: String(f.bunch_name ?? ""),
    quality_rating: coerceWinnerVideoQualityRating(f.quality_rating),
    admin_instructions: String(f.admin_instructions ?? ""),
  };
}

function buildFilter(filters: WinnerVideoFilters): string | undefined {
  const parts: string[] = [];
  if (filters.submitted_by_id?.trim()) {
    parts.push(`{submitted_by_id} = "${escapeFormulaString(filters.submitted_by_id.trim())}"`);
  }
  if (filters.status) {
    parts.push(`{status} = "${escapeFormulaString(filters.status)}"`);
  }
  if (filters.content_type) {
    parts.push(`{content_type} = "${escapeFormulaString(filters.content_type)}"`);
  }
  if (filters.script_status) {
    parts.push(`{script_status} = "${escapeFormulaString(filters.script_status)}"`);
  }
  if (filters.script_submitted_by_id?.trim()) {
    parts.push(
      `{script_submitted_by_id} = "${escapeFormulaString(filters.script_submitted_by_id.trim())}"`,
    );
  }
  if (filters.assigned_creative_id?.trim()) {
    parts.push(
      `{assigned_creative_id} = "${escapeFormulaString(filters.assigned_creative_id.trim())}"`,
    );
  }
  if (filters.date_from?.trim()) {
    parts.push(`IS_AFTER({submitted_at}, "${escapeFormulaString(filters.date_from.trim())}")`);
  }
  if (filters.date_to?.trim()) {
    parts.push(`IS_BEFORE({submitted_at}, "${escapeFormulaString(filters.date_to.trim())}")`);
  }
  if (parts.length === 0) return undefined;
  if (parts.length === 1) return parts[0];
  return `AND(${parts.join(", ")})`;
}

export async function getWinnerVideosBySubmitter(vaId: string): Promise<WinnerVideoRecord[]> {
  const id = vaId.trim();
  if (!id) return [];
  return getAllWinnerVideos({ submitted_by_id: id });
}

/**
 * `winner_videos.bunch_name` is a copy taken when the find was submitted, so it goes stale
 * when the bunch is renamed in Bunches. Always show the bunch's current name instead:
 * `video_bunches.name` is the single source of truth, the stored copy is only a fallback
 * (bunch deleted, or the lookup failed).
 */
async function withLiveBunchNames<T extends { bunch_id: string; bunch_name: string }>(
  videos: T[],
): Promise<T[]> {
  const ids = [...new Set(videos.map((v) => v.bunch_id?.trim()).filter(Boolean))] as string[];
  if (ids.length === 0) return videos;
  try {
    const { getSupabaseServiceClient } = await import("@/lib/supabase-server");
    const names = new Map<string, string>();
    // Chunked so a long history never builds an oversized `in (...)` URL.
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await getSupabaseServiceClient()
        .from("video_bunches")
        .select("id,name")
        .in("id", ids.slice(i, i + 200));
      if (error) throw new Error(error.message);
      for (const row of (data ?? []) as Array<{ id: unknown; name: unknown }>) {
        const name = String(row.name ?? "").trim();
        if (name) names.set(String(row.id), name);
      }
    }
    return videos.map((v) => {
      const live = names.get(v.bunch_id?.trim());
      return live && live !== v.bunch_name ? { ...v, bunch_name: live } : v;
    });
  } catch (err) {
    console.error("[winner-videos] live bunch names failed, using stored names", err);
    return videos;
  }
}

export async function getAllWinnerVideos(filters: WinnerVideoFilters = {}): Promise<WinnerVideoRecord[]> {
  if (isSupabaseBackend()) {
    return withLiveBunchNames(await (await import("./winner-videos-supabase")).getAllWinnerVideos(filters));
  }
  const filterByFormula = buildFilter(filters);
  const records = await listAllRecords<WinnerVideoFields>(TABLE, {
    ...(filterByFormula ? { filterByFormula } : {}),
    sort: [{ field: "submitted_at", direction: "desc" }],
  });
  return withLiveBunchNames(records.map(mapWinnerVideo));
}

export async function getWinnerVideoById(id: string): Promise<WinnerVideoRecord | null> {
  if (isSupabaseBackend()) {
    const video = await (await import("./winner-videos-supabase")).getWinnerVideoById(id);
    return video ? (await withLiveBunchNames([video]))[0] : null;
  }
  try {
    const rec = await getRecord<WinnerVideoFields>(TABLE, id);
    return (await withLiveBunchNames([mapWinnerVideo(rec)]))[0];
  } catch {
    return null;
  }
}

export type CreateWinnerVideoInput = {
  reference_model_id?: string;
  reference_model_name: string;
  content_type: WinnerVideoContentType;
  video_link?: string;
  note?: string;
  views_at_submission?: number | null;
  submitted_by_id: string;
  submitted_by_name: string;
  /** Fill Bunches: required going forward for researcher submits. */
  bunch_id?: string;
  bunch_name?: string;
  script_video_type?: ScriptVideoType | "";
  sourcing_video_type?: string;
  video_type_other?: string;
};

export async function createWinnerVideo(data: CreateWinnerVideoInput): Promise<WinnerVideoRecord> {
  const now = new Date().toISOString();
  const bunchId = data.bunch_id?.trim() || "";
  const fields: Record<string, unknown> = {
    video_id: `wv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    reference_model_id: data.reference_model_id?.trim() || undefined,
    reference_model_name: data.reference_model_name.trim(),
    content_type: data.content_type,
    video_link: (data.video_link ?? "").trim(),
    note: (data.note ?? "").trim(),
    submitted_by_id: data.submitted_by_id.trim(),
    submitted_by_name: data.submitted_by_name.trim(),
    submitted_at: now,
    status: "Pending",
    views_at_submission: data.views_at_submission ?? undefined,
    script_status: "Not Applicable",
  };
  if (data.script_video_type) {
    fields.script_video_type = data.script_video_type;
  }
  if (data.sourcing_video_type?.trim() && isSupabaseBackend()) {
    fields.sourcing_video_type = data.sourcing_video_type.trim();
    fields.video_type_other =
      data.sourcing_video_type.trim() === "other"
        ? (data.video_type_other ?? "").trim()
        : "";
  }
  if (bunchId && isSupabaseBackend()) {
    fields.bunch_id = bunchId;
    fields.bunch_name = (data.bunch_name ?? "").trim();
  }
  const video = isSupabaseBackend()
    ? await (await import("./winner-videos-supabase")).createWinnerVideoRow(fields)
    : mapWinnerVideo(await createRecord<WinnerVideoFields>(TABLE, fields as WinnerVideoFields));

  void notifyPermissionHolders({
    permission: PERMISSIONS.WINNER_VIDEOS_MANAGE,
    event_type: NOTIFICATION_EVENT.WINNER_VIDEO_SUBMITTED,
    priority: NOTIFICATION_PRIORITY.NORMAL,
    title: "🎬 New winner video submitted",
    body: bunchId
      ? `${video.submitted_by_name || "A researcher"} submitted a Fill Bunches find for ${video.reference_model_name || "a model"} (${video.bunch_name || "bunch"}). Review it in Research.`
      : `${video.submitted_by_name || "A VA"} submitted a winner video for ${video.reference_model_name || "a reference model"}. Review it in Winner Videos.`,
    entity_type: NOTIFICATION_ENTITY.WINNER_VIDEO,
    entity_id: video.id,
    actor_user_id: data.submitted_by_id.trim() || undefined,
    excludeUserId: data.submitted_by_id.trim() || undefined,
    triggerSource: "create_winner_video",
  }).catch((err) => console.error("[create_winner_video] notify failed", err));

  return video;
}

export async function uploadWinnerVideoScreenshot(
  id: string,
  files: Array<{ name: string; type: string; bytes: Uint8Array }>,
): Promise<void> {
  if (isSupabaseBackend()) {
    return (await import("./winner-videos-supabase")).uploadWinnerVideoScreenshot(id, files);
  }
  for (const file of files) {
    await uploadAirtableAttachment({
      recordId: id,
      fieldName: "screenshot",
      filename: file.name,
      contentType: file.type,
      bytes: file.bytes,
    });
  }
}

export async function appendWinnerVideoScreenshotUrls(id: string, urls: string[]): Promise<void> {
  if (isSupabaseBackend()) {
    return (await import("./winner-videos-supabase")).appendWinnerVideoScreenshotUrls(id, urls);
  }
  void id;
  void urls;
}

export type ApproveWinnerVideoInput = {
  assigned_creator_name: string;
  /** Optional; Approve UI no longer collects this — left null. Column retained for legacy rows. */
  recreation_deadline?: string | null;
  /** Creative (staff) who will write the script. Optional for Fill Bunches finds (inherits from bunch). */
  assigned_creative_id?: string;
  assigned_creative_name?: string;
  reviewed_by_name: string;
  reviewed_by_id?: string;
  /** Optional 👍 / 🌟 / 🔥 rating for the submitting researcher. */
  quality_rating?: WinnerVideoQualityRating | null;
  admin_instructions?: string | null;
  /** Approve and Move: reassign into a different open bunch before creating the slot. */
  target_bunch_id?: string | null;
};

export async function approveWinnerVideo(id: string, data: ApproveWinnerVideoInput): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.status !== "Pending") throw new Error("Only pending submissions can be approved");

  const now = new Date().toISOString();
  const isBunchFind = Boolean(existing.bunch_id?.trim());
  const targetBunchId = data.target_bunch_id?.trim() || "";
  const adminInstructions =
    data.admin_instructions !== undefined
      ? String(data.admin_instructions ?? "").trim()
      : existing.admin_instructions?.trim() || "";
  let workingVideo: WinnerVideoRecord = { ...existing, admin_instructions: adminInstructions };

  if (targetBunchId) {
    if (!isBunchFind) throw new Error("Approve and Move is only available for Fill Bunches finds");
    if (!isSupabaseBackend()) throw new Error("Approve and Move requires Supabase backend");
    const { getVideoBunch } = await import("./winner-sourcing");
    const target = await getVideoBunch(targetBunchId);
    if (!target) throw new Error("Target bunch not found");
    if (target.status !== "open") throw new Error("Target bunch is closed");
    // Approve-and-move relocates an already-submitted pending find. Soft remaining
    // (approved + other pendings) can be 0 while the bunch still has room for another
    // approved slot — gate on provided slots only so admins can reassign across models.
    const provided = target.provided_count ?? 0;
    if (provided >= target.target_video_count) {
      throw new Error("Target bunch has no remaining capacity");
    }
    await persistWinnerVideoFields(id, {
      bunch_id: target.id,
      bunch_name: target.name,
      reference_model_id: target.model_id || existing.reference_model_id,
      reference_model_name: target.model_name || existing.reference_model_name,
      admin_instructions: adminInstructions,
    });
    const reloaded = await getWinnerVideoById(id);
    if (!reloaded) throw new Error("Winner video not found after move");
    workingVideo = { ...reloaded, admin_instructions: adminInstructions };
  } else if (data.admin_instructions !== undefined) {
    await persistWinnerVideoFields(id, { admin_instructions: adminInstructions });
  }

  let creatorName = data.assigned_creator_name.trim();
  let creativeId = String(data.assigned_creative_id ?? "").trim();
  let creativeName = String(data.assigned_creative_name ?? "").trim();

  if (workingVideo.bunch_id?.trim() && isSupabaseBackend()) {
    try {
      const { getVideoBunch } = await import("./winner-sourcing");
      const bunch = await getVideoBunch(workingVideo.bunch_id);
      if (bunch) {
        if (!creatorName) {
          creatorName = bunch.model_name.trim();
        }
        if (!creativeId && bunch.assigned_creative_id?.trim()) {
          creativeId = bunch.assigned_creative_id.trim();
        }
        if (creativeId && !creativeName) {
          creativeName = bunch.assigned_creative_name.trim() || creativeName;
        }
      }
    } catch (err) {
      console.error("[winner-sourcing] load bunch context on approve failed", err);
    }
  }

  if (!creatorName) {
    throw new Error("Creator name is required");
  }

  if (!workingVideo.bunch_id?.trim() && creativeId && !creativeName) {
    throw new Error("Creative name is required when assigning a creative");
  }

  const qualityRating = coerceWinnerVideoQualityRating(data.quality_rating);

  const patch: WinnerVideoFields = {
    status: "Approved",
    assigned_creator_name: creatorName,
    recreation_deadline: data.recreation_deadline?.trim() || null,
    reviewed_by_name: data.reviewed_by_name.trim(),
    reviewed_at: now,
    rejection_reason: "",
    quality_rating: qualityRating,
    admin_instructions: adminInstructions,
  };

  if (creativeId) {
    patch.assigned_creative_id = creativeId;
    if (creativeName) patch.assigned_creative_name = creativeName;
    const currentScriptStatus = workingVideo.script_status;
    if (!currentScriptStatus || currentScriptStatus === "Not Applicable") {
      patch.script_status = "Needs Script";
    }
  }

  if (workingVideo.bunch_id && isSupabaseBackend()) {
    try {
      const { createSlotFromApprovedWinnerVideo } = await import("./winner-sourcing");
      await createSlotFromApprovedWinnerVideo({
        winner_video: workingVideo,
        assigned_creative_id: creativeId,
        assigned_creative_name: creativeName,
      });
    } catch (err) {
      console.error("[winner-sourcing] create slot on approve failed", err);
      throw err instanceof Error ? err : new Error("Failed to create recreate slot for bunch");
    }
  }

  await persistWinnerVideoFields(id, patch);

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after approve");

  if (existing.submitted_by_id) {
    const ratingEmoji = qualityRatingEmoji(qualityRating);
    await notify({
      user_id: existing.submitted_by_id,
      event_type: NOTIFICATION_EVENT.WINNER_VIDEO_APPROVED,
      priority: NOTIFICATION_PRIORITY.NORMAL,
      title: "✅ Winner video approved",
      body: `Your winner video for ${existing.reference_model_name || "a reference model"} was approved${ratingEmoji ? ` ${ratingEmoji}` : ""}.`,
      entity_type: NOTIFICATION_ENTITY.WINNER_VIDEO,
      entity_id: id,
      actor_user_id: data.reviewed_by_id,
      _triggerSource: "approve_winner_video",
    }).catch((err) => console.error("[winner_video_approved] notify failed", err));
  }

  if (creativeId) {
    await notify({
      user_id: creativeId,
      event_type: NOTIFICATION_EVENT.RESEARCH_ASSIGNED_TO_CREATIVE,
      priority: NOTIFICATION_PRIORITY.HIGH,
      title: "📋 New script assignment",
      body: `You've been assigned to write a script for ${existing.reference_model_name || "an approved winner video"}. Open Scripts to Write to get started.`,
      entity_type: NOTIFICATION_ENTITY.CREATIVE_SCRIPT,
      entity_id: id,
      actor_user_id: data.reviewed_by_id,
      _triggerSource: "assign_research_to_creative",
    }).catch((err) => console.error("[research_assigned_to_creative] notify failed", err));
  }

  // Fire-and-forget AI creative brief when assigned + Needs Script (never block approve).
  const final = (await getWinnerVideoById(id)) ?? updated;
  if (
    creativeId &&
    final.script_status === "Needs Script" &&
    !(final.script_brief ?? "").trim()
  ) {
    void (async () => {
      try {
        const { generateWinnerVideoCreativeBrief } = await import("./ai-powered-features");
        const brief = await generateWinnerVideoCreativeBrief({
          caption: final.note,
          adminInstructions: final.admin_instructions,
          qualityRating: final.quality_rating ?? undefined,
          modelName: final.reference_model_name || final.assigned_creator_name,
          researchNotes: final.note,
        });
        if (brief.trim()) {
          await saveScriptBriefOnly(id, brief);
        }
      } catch (err) {
        console.error("[approveWinnerVideo] AI script brief failed", id, err);
      }
    })();
  }

  return final;
}

export type RejectWinnerVideoInput = {
  rejection_reason: string;
  reviewed_by_name: string;
  reviewed_by_id?: string;
};

export async function rejectWinnerVideo(id: string, data: RejectWinnerVideoInput): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  const reason = data.rejection_reason.trim();
  if (!reason) throw new Error("Rejection reason is required");

  const now = new Date().toISOString();
  await persistWinnerVideoFields(id, {
    status: "Rejected",
    rejection_reason: reason,
    reviewed_by_name: data.reviewed_by_name.trim(),
    reviewed_at: now,
    script_status: "Not Applicable",
  });

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after reject");

  if (existing.submitted_by_id) {
    await notify({
      user_id: existing.submitted_by_id,
      event_type: NOTIFICATION_EVENT.WINNER_VIDEO_REJECTED,
      priority: NOTIFICATION_PRIORITY.HIGH,
      title: "❌ Winner video rejected",
      body: `Your winner video for ${existing.reference_model_name || "a reference model"} was rejected: ${reason}`,
      entity_type: NOTIFICATION_ENTITY.WINNER_VIDEO,
      entity_id: id,
      actor_user_id: data.reviewed_by_id,
      _triggerSource: "reject_winner_video",
    }).catch((err) => console.error("[winner_video_rejected] notify failed", err));
  }

  return updated;
}

export type UpdateWinnerVideoStatusInput = {
  status: WinnerVideoStatus;
  recreation_link?: string;
  reviewed_by_name?: string;
  reviewed_by_id?: string;
};

export async function updateWinnerVideoStatus(
  id: string,
  data: UpdateWinnerVideoStatusInput,
): Promise<WinnerVideoRecord> {
  const patch: Record<string, unknown> = { status: data.status };
  if (data.recreation_link !== undefined) patch.recreation_link = data.recreation_link.trim();
  if (data.reviewed_by_name !== undefined) {
    patch.reviewed_by_name = data.reviewed_by_name.trim();
    patch.reviewed_at = new Date().toISOString();
  }
  await persistWinnerVideoFields(id, patch);
  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after status update");
  return updated;
}

const TRANSCRIBE_TIMEOUT_MS = 5 * 60 * 1000;

export async function transcribeVideoUrl(
  url: string,
): Promise<{ transcript: string; language: string; duration: number } | null> {
  const serviceUrl = process.env.TRANSCRIBE_SERVICE_URL?.trim();
  const apiKey = process.env.TRANSCRIBE_SERVICE_API_KEY?.trim();
  if (!serviceUrl || !apiKey) {
    console.error("[transcribeVideoUrl] TRANSCRIBE_SERVICE_URL or TRANSCRIBE_SERVICE_API_KEY is not configured");
    return null;
  }

  const trimmedUrl = url.trim();
  if (!trimmedUrl) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TRANSCRIBE_TIMEOUT_MS);

  try {
    const res = await fetch(`${serviceUrl.replace(/\/$/, "")}/transcribe`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({ url: trimmedUrl }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[transcribeVideoUrl] service error", res.status, body.slice(0, 500));
      return null;
    }

    const data = (await res.json()) as {
      transcript?: unknown;
      language?: unknown;
      duration?: unknown;
      duration_seconds?: unknown;
    };

    const transcript = typeof data.transcript === "string" ? data.transcript.trim() : "";
    if (!transcript) {
      console.error("[transcribeVideoUrl] empty transcript in response");
      return null;
    }

    const language = typeof data.language === "string" ? data.language : "unknown";
    const durationRaw = data.duration ?? data.duration_seconds;
    const duration =
      typeof durationRaw === "number" && Number.isFinite(durationRaw)
        ? durationRaw
        : Number.parseFloat(String(durationRaw ?? "0")) || 0;

    return { transcript, language, duration };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[transcribeVideoUrl] request failed:", message);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

const SCRIPTS_QUEUE_STATUSES = new Set([
  "Needs Script",
  "Pending Review",
  "Approved",
  "Rejected",
]);

/**
 * Scripts-to-write queue. When `assignedCreativeId` is provided, only finds assigned to
 * that Creative are returned (the queue is per-Creative, not a shared pool).
 * Includes Needs Script + Rejected (actionable) and Pending Review / Approved (status in bunch view).
 *
 * Also includes winner videos linked to bunches/slots assigned to this creative, even when
 * denormalized `winner_videos.assigned_creative_id` drifted (visibility; actions still use status).
 */
export async function getScriptsQueue(assignedCreativeId?: string): Promise<WinnerVideoRecord[]> {
  const creativeId = assignedCreativeId?.trim();
  if (!creativeId) {
    return getAllWinnerVideos({ script_status: "Needs Script" });
  }
  if (isSupabaseBackend()) {
    return withLiveBunchNames(
      await (await import("./winner-videos-supabase")).getScriptsQueueForCreative(creativeId),
    );
  }
  const all = await getAllWinnerVideos({ assigned_creative_id: creativeId });
  return all.filter((v) => SCRIPTS_QUEUE_STATUSES.has(v.script_status));
}

export async function getMyScripts(submitterId: string): Promise<WinnerVideoRecord[]> {
  const id = submitterId.trim();
  if (!id) return [];
  return getAllWinnerVideos({ script_submitted_by_id: id });
}

export async function getPendingScriptsForReview(): Promise<WinnerVideoRecord[]> {
  return getAllWinnerVideos({ script_status: "Pending Review" });
}

export type SubmitCreativeScriptInput = {
  assigned_creator_name: string;
  /** Ignored — type is researcher/admin-owned; existing value is preserved. */
  script_video_type?: ScriptVideoType | "";
  script_text: string;
  text_on_screen_suggestion?: string;
  script_brief?: string;
  /**
   * Direct-upload token (`sb://…`). `undefined` keeps existing; `""` clears.
   */
  script_brief_attachment_url?: string;
  script_submitted_by_name: string;
  script_submitted_by_id: string;
};

async function writeCreativeScriptSubmission(
  id: string,
  data: SubmitCreativeScriptInput,
  existing: WinnerVideoRecord,
): Promise<WinnerVideoRecord> {
  const scriptText = data.script_text.trim();
  const modelName = data.assigned_creator_name.trim();
  // Creatives cannot change type — use researcher/admin value (or derive once from content_type).
  let videoType = coerceScriptVideoType(existing.script_video_type);
  if (!videoType) {
    if (existing.content_type === "UGC") videoType = "UGC";
    else if (existing.content_type === "Skit") videoType = "Storytelling";
    else if (existing.sourcing_video_type?.trim() && isSupabaseBackend()) {
      const { coerceSlotVideoType, mapSlotTypeToScriptFields } = await import(
        "@/lib/winner-sourcing-helpers"
      );
      const slotType = coerceSlotVideoType(existing.sourcing_video_type);
      if (slotType) videoType = mapSlotTypeToScriptFields(slotType).script_video_type;
    }
  }
  if (!modelName) throw new Error("Model is required");
  if (!videoType) throw new Error("Video type is missing — ask a researcher or admin to set it");
  const textOnScreen = (data.text_on_screen_suggestion ?? "").trim();
  assertScriptOrTextOnScreen(scriptText, textOnScreen);

  const now = new Date().toISOString();
  const fields: Record<string, unknown> = {
    assigned_creator_name: modelName,
    script_status: "Pending Review",
    script_video_type: videoType,
    script_text: scriptText,
    text_on_screen_suggestion: textOnScreen,
    script_brief: (data.script_brief ?? "").trim(),
    script_submitted_by_name: data.script_submitted_by_name.trim(),
    script_submitted_by_id: data.script_submitted_by_id.trim(),
    script_submitted_at: now,
    script_rejection_reason: "",
    script_reviewed_by_name: "",
    script_reviewed_at: null,
  };
  if (data.script_brief_attachment_url !== undefined) {
    fields.script_brief_attachment_url = data.script_brief_attachment_url.trim();
  }
  await persistWinnerVideoFields(id, fields);

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after script submit");
  return updated;
}

export async function submitCreativeScript(
  id: string,
  data: SubmitCreativeScriptInput,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.script_status !== "Needs Script") {
    throw new Error("This video is not available for script submission");
  }
  const updated = await writeCreativeScriptSubmission(id, data, existing);
  await syncSourcingSlotStatus(id, "Pending Review");

  await notifyPermissionHolders({
    permission: PERMISSIONS.CREATIVE_SCRIPTS_MANAGE,
    event_type: NOTIFICATION_EVENT.CREATIVE_SCRIPT_SUBMITTED,
    priority: NOTIFICATION_PRIORITY.NORMAL,
    title: "📝 Creative script submitted",
    body: `${updated.script_submitted_by_name || "A Creative"} submitted a script for ${updated.assigned_creator_name || "a model"} for review.`,
    entity_type: NOTIFICATION_ENTITY.CREATIVE_SCRIPT,
    entity_id: id,
    actor_user_id: data.script_submitted_by_id.trim() || undefined,
    excludeUserId: data.script_submitted_by_id.trim() || undefined,
    triggerSource: "submit_creative_script",
  });

  return updated;
}

export type ResubmitCreativeScriptInput = SubmitCreativeScriptInput;

export async function resubmitCreativeScript(
  id: string,
  data: ResubmitCreativeScriptInput,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.script_status !== "Rejected") {
    throw new Error("Only rejected scripts can be resubmitted");
  }
  const updated = await writeCreativeScriptSubmission(id, data, existing);
  await syncSourcingSlotStatus(id, "Pending Review");

  await notifyPermissionHolders({
    permission: PERMISSIONS.CREATIVE_SCRIPTS_MANAGE,
    event_type: NOTIFICATION_EVENT.CREATIVE_SCRIPT_RESUBMITTED,
    priority: NOTIFICATION_PRIORITY.NORMAL,
    title: "📝 Creative script resubmitted",
    body: `${updated.script_submitted_by_name || "A Creative"} resubmitted the script for ${updated.assigned_creator_name || "a model"} after rejection.`,
    entity_type: NOTIFICATION_ENTITY.CREATIVE_SCRIPT,
    entity_id: id,
    actor_user_id: data.script_submitted_by_id.trim() || undefined,
    excludeUserId: data.script_submitted_by_id.trim() || undefined,
    triggerSource: "resubmit_creative_script",
  });

  return updated;
}

export type ReviewCreativeScriptInput = {
  script_text: string;
  text_on_screen_suggestion?: string;
  script_brief?: string;
  reviewed_by_name: string;
  script_rejection_reason?: string;
};

export async function approveCreativeScript(
  id: string,
  data: ReviewCreativeScriptInput,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.script_status !== "Pending Review") {
    throw new Error("Script is not pending review");
  }

  const scriptText = data.script_text.trim();
  const tosApprove = (data.text_on_screen_suggestion ?? "").trim() || (existing.text_on_screen_suggestion ?? "").trim();
  assertScriptOrTextOnScreen(scriptText, tosApprove);

  const now = new Date().toISOString();
  const fields: Record<string, unknown> = {
    script_status: "Approved",
    script_text: scriptText,
    script_reviewed_by_name: data.reviewed_by_name.trim(),
    script_reviewed_at: now,
    script_rejection_reason: "",
  };
  if (data.text_on_screen_suggestion !== undefined) {
    fields.text_on_screen_suggestion = data.text_on_screen_suggestion.trim();
  }
  if (data.script_brief !== undefined) {
    fields.script_brief = data.script_brief.trim();
  }
  await persistWinnerVideoFields(id, fields);

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after script approval");
  await syncSourcingSlotStatus(id, "Approved");

  if (existing.script_submitted_by_id) {
    await notify({
      user_id: existing.script_submitted_by_id,
      event_type: NOTIFICATION_EVENT.CREATIVE_SCRIPT_APPROVED,
      priority: NOTIFICATION_PRIORITY.NORMAL,
      title: "✅ Creative script approved",
      body: `Your script for ${existing.assigned_creator_name || "a model"} was approved.`,
      entity_type: NOTIFICATION_ENTITY.CREATIVE_SCRIPT,
      entity_id: id,
      _triggerSource: "approve_creative_script",
    }).catch((err) => console.error("[creative_script_approved] notify failed", err));
  }

  return updated;
}

export async function rejectCreativeScript(
  id: string,
  data: ReviewCreativeScriptInput,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.script_status !== "Pending Review") {
    throw new Error("Script is not pending review");
  }

  const reason = (data.script_rejection_reason ?? "").trim();
  if (!reason) throw new Error("Rejection reason is required");

  const scriptText = data.script_text.trim();
  const tosReject = (data.text_on_screen_suggestion ?? "").trim() || (existing.text_on_screen_suggestion ?? "").trim();
  assertScriptOrTextOnScreen(scriptText, tosReject);

  const now = new Date().toISOString();
  const fields: Record<string, unknown> = {
    script_status: "Rejected",
    script_text: scriptText,
    script_rejection_reason: reason,
    script_reviewed_by_name: data.reviewed_by_name.trim(),
    script_reviewed_at: now,
  };
  if (data.text_on_screen_suggestion !== undefined) {
    fields.text_on_screen_suggestion = data.text_on_screen_suggestion.trim();
  }
  if (data.script_brief !== undefined) {
    fields.script_brief = data.script_brief.trim();
  }
  await persistWinnerVideoFields(id, fields);

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after script rejection");
  await syncSourcingSlotStatus(id, "Rejected");

  if (existing.script_submitted_by_id) {
    await notify({
      user_id: existing.script_submitted_by_id,
      event_type: NOTIFICATION_EVENT.CREATIVE_SCRIPT_REJECTED,
      priority: NOTIFICATION_PRIORITY.HIGH,
      title: "❌ Creative script rejected",
      body: `Your script for ${existing.assigned_creator_name || "a model"} was rejected: ${reason}`,
      entity_type: NOTIFICATION_ENTITY.CREATIVE_SCRIPT,
      entity_id: id,
      _triggerSource: "reject_creative_script",
    }).catch((err) => console.error("[creative_script_rejected] notify failed", err));
  }

  return updated;
}

export async function saveCreativeScriptText(
  id: string,
  script_text: string,
  text_on_screen_suggestion?: string,
  script_brief?: string,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  const text = script_text.trim();
  const tos = text_on_screen_suggestion !== undefined
    ? text_on_screen_suggestion.trim()
    : (existing.text_on_screen_suggestion ?? "").trim();
  assertScriptOrTextOnScreen(text, tos);

  const fields: Record<string, unknown> = { script_text: text };
  if (text_on_screen_suggestion !== undefined) {
    fields.text_on_screen_suggestion = text_on_screen_suggestion.trim();
  }
  if (script_brief !== undefined) {
    fields.script_brief = script_brief.trim();
  }
  await persistWinnerVideoFields(id, fields);

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after save");
  return updated;
}

/** Persist script_brief only (e.g. AI-generated starting brief after approve). */
export async function saveScriptBriefOnly(
  id: string,
  script_brief: string,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  await persistWinnerVideoFields(id, { script_brief: script_brief.trim() });
  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after save");
  return updated;
}

/** Admin: update Fill Bunches / Research video type (and Other custom text). */
export async function updateWinnerVideoSourcingType(
  id: string,
  input: { sourcing_video_type: string; video_type_other?: string },
): Promise<WinnerVideoRecord> {
  const { coerceSlotVideoType, mapSlotTypeToScriptFields } = await import(
    "@/lib/winner-sourcing-helpers"
  );
  const videoType = coerceSlotVideoType(input.sourcing_video_type);
  if (!videoType) throw new Error("Valid video type is required");
  const other =
    videoType === "other" ? String(input.video_type_other ?? "").trim() : "";
  if (videoType === "other" && !other) {
    throw new Error("Custom type text is required when Other is selected");
  }
  const { content_type, script_video_type } = mapSlotTypeToScriptFields(videoType);

  await persistWinnerVideoFields(id, {
    sourcing_video_type: videoType,
    video_type_other: other,
    content_type,
    script_video_type,
  });

  if (isSupabaseBackend()) {
    try {
      const { syncSlotVideoTypeForWinnerVideo } = await import("./winner-sourcing");
      await syncSlotVideoTypeForWinnerVideo(id, videoType, other);
    } catch (err) {
      console.error("[winner-sourcing] slot video type sync failed", err);
    }
  }

  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after type update");
  return updated;
}

export async function updateWinnerVideoAdminInstructions(
  id: string,
  admin_instructions: string,
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  const value = admin_instructions.trim();
  await persistWinnerVideoFields(id, { admin_instructions: value });
  if (isSupabaseBackend()) {
    try {
      const { syncAdminInstructionsForWinnerVideo } = await import("./winner-sourcing");
      await syncAdminInstructionsForWinnerVideo(id, value);
    } catch (err) {
      console.error("[winner-sourcing] admin_instructions sync failed", err);
    }
  }
  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after update");
  return updated;
}

/** Statuses that still block resubmitting the same link for a model. Rejected is excluded. */
export async function findDuplicateVideoLinkForModel(input: {
  model_id: string;
  video_link: string;
  exclude_id?: string;
}): Promise<WinnerVideoRecord | null> {
  const modelId = input.model_id.trim();
  const link = input.video_link.trim();
  if (!modelId || !link) return null;
  if (isSupabaseBackend()) {
    return (await import("./winner-videos-supabase")).findDuplicateVideoLinkForModel({
      model_id: modelId,
      video_link: link,
      exclude_id: input.exclude_id,
    });
  }
  const exclude = input.exclude_id?.trim() || "";
  const all = await getAllWinnerVideos();
  return (
    all.find((v) => {
      if (exclude && v.id === exclude) return false;
      if (v.reference_model_id !== modelId) return false;
      if (!isDuplicateLinkBlockingStatus(v.status)) return false;
      return winnerVideoLinksMatch(v.video_link, link);
    }) ?? null
  );
}

export async function updateOwnPendingWinnerVideo(
  id: string,
  submitterId: string,
  patch: {
    note?: string;
    video_link?: string;
    sourcing_video_type?: string;
    video_type_other?: string;
    force_duplicate?: boolean;
  },
): Promise<WinnerVideoRecord> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.submitted_by_id !== submitterId.trim()) throw new Error("You can only edit your own submissions");
  if (existing.status !== "Pending") throw new Error("Only pending submissions can be edited");
  const fields: Record<string, unknown> = {};
  if (patch.note !== undefined) fields.note = patch.note.trim();
  if (patch.video_link !== undefined) {
    const link = patch.video_link.trim();
    if (!link) throw new Error("Video link is required");
    if (!patch.force_duplicate && existing.reference_model_id) {
      const dup = await findDuplicateVideoLinkForModel({
        model_id: existing.reference_model_id,
        video_link: link,
        exclude_id: id,
      });
      if (dup) {
        const err = new Error(
          `This exact link was already submitted for this model (${dup.status}). Submit anyway to override.`,
        ) as Error & { code?: string; duplicate_id?: string; duplicate_status?: string };
        err.code = "DUPLICATE_LINK";
        err.duplicate_id = dup.id;
        err.duplicate_status = dup.status;
        throw err;
      }
    }
    fields.video_link = link;
  }
  if (patch.sourcing_video_type !== undefined) {
    const { coerceSlotVideoType, mapSlotTypeToScriptFields } = await import("@/lib/winner-sourcing-helpers");
    const videoType = coerceSlotVideoType(patch.sourcing_video_type);
    if (!videoType) throw new Error("Valid video type is required");
    const other = videoType === "other" ? String(patch.video_type_other ?? "").trim() : "";
    if (videoType === "other" && !other) throw new Error("Custom type text is required when Other is selected");
    const mapped = mapSlotTypeToScriptFields(videoType);
    fields.sourcing_video_type = videoType;
    fields.video_type_other = other;
    fields.content_type = mapped.content_type;
    fields.script_video_type = mapped.script_video_type;
  }
  if (!Object.keys(fields).length) throw new Error("No fields to update");
  await persistWinnerVideoFields(id, fields);
  const updated = await getWinnerVideoById(id);
  if (!updated) throw new Error("Winner video not found after edit");
  return updated;
}

export async function deleteOwnPendingWinnerVideo(id: string, submitterId: string): Promise<void> {
  const existing = await getWinnerVideoById(id);
  if (!existing) throw new Error("Winner video not found");
  if (existing.submitted_by_id !== submitterId.trim()) throw new Error("You can only delete your own submissions");
  if (existing.status !== "Pending") throw new Error("Only pending submissions can be deleted");
  if (!isSupabaseBackend()) throw new Error("Delete requires Supabase backend");
  await (await import("./winner-videos-supabase")).deleteWinnerVideoRow(id);
}
