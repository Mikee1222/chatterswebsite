"use client";

/**
 * Lookalike Lists — one separate list of reference accounts per creator.
 * The researcher keeps it up to date and confirms it once a week; a new researcher
 * inherits it as is. Accounts are never deleted, only marked dead.
 */

import * as React from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Skull,
  Users,
  X,
} from "lucide-react";
import {
  LOOKALIKE_PLATFORM_LABEL,
  LOOKALIKE_PLATFORMS,
  LOOKALIKE_REVIEW_INTERVAL_DAYS,
  daysSinceLookalikeReview,
  detectLookalikePlatform,
  isLookalikeReviewOverdue,
  normalizeLookalikeUsername,
  type LookalikeAccount,
  type LookalikeListBundle,
  type LookalikeListSummary,
  type LookalikePlatform,
  type LookalikeReview,
  type LookalikeStatus,
} from "@/lib/lookalike-lists-shared";
import {
  ModelAvatar,
  PsEmptyState,
  PsPageHeader,
  VA_BTN_PRIMARY,
  VA_BTN_SECONDARY,
  VA_CARD,
  VA_FILTER_INPUT,
  cn,
} from "@/components/personas-studio/shared";

type Props = {
  initialLists: LookalikeListSummary[];
  canEdit: boolean;
};

type StatusFilter = LookalikeStatus | "all";

const SMALL_BTN =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-white/65 transition hover:border-white/25 hover:text-white disabled:opacity-40";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function reviewLabel(review: LookalikeReview | null): string {
  const days = daysSinceLookalikeReview(review);
  if (days === null) return "Never confirmed";
  const who = review?.reviewed_by_name ? ` by ${review.reviewed_by_name}` : "";
  if (days === 0) return `Confirmed today${who}`;
  if (days === 1) return `Confirmed yesterday${who}`;
  return `Confirmed ${days} days ago${who}`;
}

async function readError(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  return data?.error || fallback;
}

function AccountRow({
  account,
  modelId,
  canEdit,
  onChanged,
}: {
  account: LookalikeAccount;
  modelId: string;
  canEdit: boolean;
  onChanged: (a: LookalikeAccount) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [note, setNote] = React.useState(account.note);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const dead = account.status === "dead";

  async function patch(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/lookalike-lists/${encodeURIComponent(modelId)}/accounts/${encodeURIComponent(account.id)}`,
        { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
      );
      if (!res.ok) {
        setError(await readError(res, "Could not save the change"));
        return false;
      }
      const data = (await res.json()) as { account: LookalikeAccount };
      onChanged(data.account);
      return true;
    } catch {
      setError("Could not save the change");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={cn("px-4 py-3.5 md:px-5", dead && "opacity-60")}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={account.profile_url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-white hover:text-[#FF1493]",
                dead && "line-through decoration-white/30",
              )}
            >
              <span className="truncate">@{account.username}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-white/35" aria-hidden />
            </a>
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50">
              {LOOKALIKE_PLATFORM_LABEL[account.platform]}
            </span>
            {dead ? (
              <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/55">
                Dead
              </span>
            ) : null}
          </div>

          {editing ? (
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={500}
                aria-label={`Note for @${account.username}`}
                className={cn(VA_FILTER_INPUT, "h-auto min-h-[4rem] w-full min-w-0 flex-1 basis-64 py-2")}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className={SMALL_BTN}
                  onClick={async () => {
                    if (await patch({ note })) setEditing(false);
                  }}
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
                  Save
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className={SMALL_BTN}
                  onClick={() => {
                    setNote(account.note);
                    setEditing(false);
                    setError(null);
                  }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Cancel
                </button>
              </div>
            </div>
          ) : account.note ? (
            <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/60">{account.note}</p>
          ) : (
            <p className="mt-1 text-xs text-white/30">No note yet</p>
          )}

          <p className="mt-1.5 text-[11px] text-white/35">
            Added {formatDate(account.created_at)}
            {account.added_by_name ? ` by ${account.added_by_name}` : ""}
          </p>
          {error ? (
            <p role="alert" className="mt-1.5 text-xs text-[#FF6B8A]">
              {error}
            </p>
          ) : null}
        </div>

        {canEdit && !editing ? (
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" disabled={busy} className={SMALL_BTN} onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Note
            </button>
            <button
              type="button"
              disabled={busy}
              className={SMALL_BTN}
              onClick={() => void patch({ status: dead ? "active" : "dead" })}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : dead ? (
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Skull className="h-3.5 w-3.5" aria-hidden />
              )}
              {dead ? "Reactivate" : "Mark dead"}
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function LookalikeListsClient({ initialLists, canEdit }: Props) {
  const [lists, setLists] = React.useState(initialLists);
  const [modelId, setModelId] = React.useState(initialLists[0]?.model_id ?? "");
  const [accounts, setAccounts] = React.useState<LookalikeAccount[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("active");
  const [platformFilter, setPlatformFilter] = React.useState<LookalikePlatform | "all">("all");
  const [query, setQuery] = React.useState("");

  const [newUsername, setNewUsername] = React.useState("");
  const [newPlatform, setNewPlatform] = React.useState<LookalikePlatform>("instagram");
  const [newNote, setNewNote] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [addError, setAddError] = React.useState<string | null>(null);

  const [confirming, setConfirming] = React.useState(false);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  const current = lists.find((l) => l.model_id === modelId) ?? null;

  /** Keep the creator picker's counts in step with the open list. */
  const syncSummary = React.useCallback((id: string, next: LookalikeAccount[], review?: LookalikeReview | null) => {
    setLists((prev) =>
      prev.map((l) =>
        l.model_id === id
          ? {
              ...l,
              active_count: next.filter((a) => a.status === "active").length,
              dead_count: next.filter((a) => a.status === "dead").length,
              last_review: review === undefined ? l.last_review : review,
            }
          : l,
      ),
    );
  }, []);

  React.useEffect(() => {
    if (!modelId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setAccounts([]);
    setAddError(null);
    setConfirmError(null);
    (async () => {
      try {
        const res = await fetch(`/api/lookalike-lists/${encodeURIComponent(modelId)}`, { cache: "no-store" });
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(await readError(res, "Could not load the list"));
          return;
        }
        const data = (await res.json()) as LookalikeListBundle;
        if (cancelled) return;
        setAccounts(data.accounts);
        syncSummary(modelId, data.accounts, data.last_review);
      } catch {
        if (!cancelled) setLoadError("Could not load the list");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modelId, syncSummary]);

  async function addAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!modelId || adding) return;
    if (!normalizeLookalikeUsername(newUsername)) {
      setAddError("Enter a username or a profile link (not a link to a single video).");
      return;
    }
    setAdding(true);
    setAddError(null);
    try {
      const res = await fetch(`/api/lookalike-lists/${encodeURIComponent(modelId)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: newUsername, platform: newPlatform, note: newNote }),
      });
      if (!res.ok) {
        setAddError(await readError(res, "Could not add the account"));
        return;
      }
      const data = (await res.json()) as { account: LookalikeAccount };
      const next = [data.account, ...accounts];
      setAccounts(next);
      syncSummary(modelId, next);
      setNewUsername("");
      setNewNote("");
      // Make sure the new row is visible.
      if (statusFilter === "dead") setStatusFilter("active");
      if (platformFilter !== "all" && platformFilter !== data.account.platform) setPlatformFilter("all");
      setQuery("");
    } catch {
      setAddError("Could not add the account");
    } finally {
      setAdding(false);
    }
  }

  async function confirmReviewed() {
    if (!modelId || confirming) return;
    setConfirming(true);
    setConfirmError(null);
    try {
      const res = await fetch(`/api/lookalike-lists/${encodeURIComponent(modelId)}/review`, { method: "POST" });
      if (!res.ok) {
        setConfirmError(await readError(res, "Could not save the confirmation"));
        return;
      }
      const data = (await res.json()) as { review: LookalikeReview };
      syncSummary(modelId, accounts, data.review);
    } catch {
      setConfirmError("Could not save the confirmation");
    } finally {
      setConfirming(false);
    }
  }

  function onAccountChanged(updated: LookalikeAccount) {
    const next = accounts.map((a) => (a.id === updated.id ? updated : a));
    setAccounts(next);
    syncSummary(modelId, next);
  }

  const q = query.trim().toLowerCase().replace(/^@/, "");
  const visible = accounts.filter(
    (a) =>
      (statusFilter === "all" || a.status === statusFilter) &&
      (platformFilter === "all" || a.platform === platformFilter) &&
      (!q || a.username.includes(q) || a.note.toLowerCase().includes(q)),
  );

  const overdue = current ? isLookalikeReviewOverdue(current.last_review) : false;
  const confirmedToday = current ? daysSinceLookalikeReview(current.last_review) === 0 : false;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PsPageHeader
        eyebrow="Content pipeline"
        title="Lookalike Lists"
        description={`One list per creator with the accounts the researcher watches for winner videos. Keep it current and confirm it every ${LOOKALIKE_REVIEW_INTERVAL_DAYS} days — a new researcher picks it up exactly as it is.`}
        icon={Users}
      />

      {lists.length === 0 ? (
        <PsEmptyState
          icon={Users}
          title="No creators yet"
          description="You see the lists of the creators whose bunches are assigned to you. Ask the Head of Marketing to assign you a bunch."
        />
      ) : (
        <>
          <div role="tablist" aria-label="Creators" className="mb-5 flex flex-wrap gap-2">
            {lists.map((l) => {
              const selected = l.model_id === modelId;
              const late = isLookalikeReviewOverdue(l.last_review);
              return (
                <button
                  key={l.model_id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setModelId(l.model_id)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-medium transition active:scale-[0.98]",
                    selected
                      ? "border-[#FF1493]/50 bg-[#FF1493]/15 text-white"
                      : "border-white/10 text-white/60 hover:border-white/25",
                  )}
                >
                  <span className="max-w-[10rem] truncate">{l.model_name}</span>
                  <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[11px] tabular-nums text-white/60">
                    {l.active_count}
                  </span>
                  {late ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#E8B86D]" aria-label="Weekly confirmation is due" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {current ? (
            <section className={cn(VA_CARD, "mb-5 hover:translate-y-0")}>
              <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <ModelAvatar name={current.model_name} size={44} />
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-white">{current.model_name}</h2>
                    <p className="text-xs text-white/50">
                      {current.active_count} active · {current.dead_count} dead
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <p
                    className={cn(
                      "inline-flex items-center gap-1.5 text-xs",
                      overdue ? "text-[#E8B86D]" : "text-white/55",
                    )}
                  >
                    {overdue ? (
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7CD4A0]" aria-hidden />
                    )}
                    {reviewLabel(current.last_review)}
                    {overdue && current.last_review ? " — confirmation is due" : ""}
                  </p>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => void confirmReviewed()}
                      disabled={confirming || loading || confirmedToday}
                      className={cn(VA_BTN_SECONDARY, "inline-flex items-center gap-2 px-4 py-2.5 disabled:opacity-40")}
                    >
                      {confirming ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <Check className="h-4 w-4" aria-hidden />
                      )}
                      {confirmedToday ? "Confirmed today" : "List is up to date"}
                    </button>
                  ) : null}
                </div>
              </div>
              {confirmError ? (
                <p role="alert" className="px-4 pb-3 text-xs text-[#FF6B8A] md:px-5">
                  {confirmError}
                </p>
              ) : null}

              {canEdit ? (
                <form onSubmit={addAccount} className="border-t border-white/[0.06] px-4 py-4 md:px-5">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="min-w-0 flex-1 basis-56">
                      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">
                        Username or profile link
                      </span>
                      <input
                        value={newUsername}
                        onChange={(e) => {
                          const v = e.target.value;
                          setNewUsername(v);
                          const detected = detectLookalikePlatform(v);
                          if (detected) setNewPlatform(detected);
                        }}
                        placeholder="@username"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className={cn(VA_FILTER_INPUT, "w-full")}
                      />
                    </label>
                    <label className="basis-36">
                      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">
                        Platform
                      </span>
                      <select
                        value={newPlatform}
                        onChange={(e) => setNewPlatform(e.target.value === "tiktok" ? "tiktok" : "instagram")}
                        className={cn(VA_FILTER_INPUT, "w-full")}
                      >
                        {LOOKALIKE_PLATFORMS.map((p) => (
                          <option key={p} value={p}>
                            {LOOKALIKE_PLATFORM_LABEL[p]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="min-w-0 flex-[2] basis-64">
                      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">
                        Note — what she posts, why she fits
                      </span>
                      <input
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        maxLength={500}
                        placeholder="Couch skits, same body type, posts daily"
                        className={cn(VA_FILTER_INPUT, "w-full")}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={adding || !newUsername.trim()}
                      className={cn(VA_BTN_PRIMARY, "inline-flex h-10 items-center gap-2 px-4 py-0")}
                    >
                      {adding ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
                      Add account
                    </button>
                  </div>
                  {addError ? (
                    <p role="alert" className="mt-2 text-xs text-[#FF6B8A]">
                      {addError}
                    </p>
                  ) : null}
                </form>
              ) : null}
            </section>
          ) : null}

          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(["active", "dead", "all"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={statusFilter === s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  "min-h-9 rounded-lg border px-3 text-xs font-medium capitalize transition",
                  statusFilter === s
                    ? "border-[#D4AF8C]/50 bg-[#D4AF8C]/10 text-[#D4AF8C]"
                    : "border-white/10 text-white/55 hover:border-white/25",
                )}
              >
                {s}
              </button>
            ))}
            <select
              value={platformFilter}
              onChange={(e) =>
                setPlatformFilter(
                  e.target.value === "tiktok" ? "tiktok" : e.target.value === "instagram" ? "instagram" : "all",
                )
              }
              aria-label="Filter by platform"
              className={cn(VA_FILTER_INPUT, "h-9 text-xs")}
            >
              <option value="all">All platforms</option>
              {LOOKALIKE_PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {LOOKALIKE_PLATFORM_LABEL[p]}
                </option>
              ))}
            </select>
            <label className="relative ml-auto min-w-0 flex-1 basis-48 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search username or note"
                aria-label="Search this list"
                className={cn(VA_FILTER_INPUT, "h-9 w-full pl-9 text-xs")}
              />
            </label>
          </div>

          {loading ? (
            <div className={cn(VA_CARD, "flex items-center justify-center gap-2 px-6 py-14 text-sm text-white/50 hover:translate-y-0")}>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading list…
            </div>
          ) : loadError ? (
            <div role="alert" className={cn(VA_CARD, "px-6 py-10 text-center text-sm text-[#FF6B8A] hover:translate-y-0")}>
              {loadError}
            </div>
          ) : visible.length === 0 ? (
            <PsEmptyState
              icon={Users}
              title={accounts.length === 0 ? "This list is empty" : "Nothing matches these filters"}
              description={
                accounts.length === 0
                  ? canEdit
                    ? "Add the first lookalike account above."
                    : "The researcher has not added any accounts yet."
                  : "Change the status or platform filter, or clear the search."
              }
            />
          ) : (
            <ul className={cn(VA_CARD, "divide-y divide-white/[0.06] hover:translate-y-0")}>
              {visible.map((a) => (
                <AccountRow key={a.id} account={a} modelId={modelId} canEdit={canEdit} onChanged={onAccountChanged} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
