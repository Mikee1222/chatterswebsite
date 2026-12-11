"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ChevronDown, Copy, Plus, RotateCcw, Send } from "lucide-react";
import { PostingBriefView } from "@/components/posting-brief-view";
import { useToast } from "@/contexts/toast-context";
import { winnerVideoLocalToast } from "@/components/winner-videos-shared";
import {
  matchesBriefSearch,
  postingBriefSearchHaystack,
} from "@/lib/brief-search";
import {
  briefDisplayTitle,
  briefCycleKey,
  compareBriefCycleThenPosition,
  compareBriefPosition,
  parseBriefTitle,
} from "@/lib/brief-title";
import { getPostingBriefMonthInfo } from "@/lib/posting-brief-month";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { PostingBrief } from "@/services/posting-briefs";
import { DAILY_POSTING_TARGET } from "@/lib/winner-sourcing-helpers";
import {
  BriefBoardColumn,
  BriefCard,
  BriefCardSkeleton,
  BriefEmptyState,
  BriefFilterToolbar,
  BriefPageHeader,
  BriefProgressBar,
  BriefStatsRow,
  computeBriefListStats,
  sortBriefsByUrgencyThenDeadline,
  VA_BTN_PRIMARY,
  VA_BTN_SECONDARY,
  VA_FILTER_INPUT,
} from "@/components/briefs/shared";

type ModelOption = { id: string; model_name: string };

type Props = {
  initialBriefs: PostingBrief[];
  canManage: boolean;
  models: ModelOption[];
  modelNameById: Record<string, string>;
  /** Opened from a "Videos ready to post" notification: show only this bunch's briefs. */
  bunchFilter?: { id: string; name: string; slotIds: string[] } | null;
};

type SortMode = "urgency" | "title" | "account";

type BriefGroup = {
  key: string;
  modelName: string;
  cycleLabel: string;
  briefs: PostingBrief[];
  posted: number;
  total: number;
  hasPending: boolean;
};

const COLLAPSE_STORAGE_KEY = "posting-briefs-collapsed-groups";

/** Posts marked posted today (local day), per placement/source — the VA's daily rhythm. */
function todayPostingCounts(briefs: PostingBrief[], modelId: string) {
  const today = new Date().toDateString();
  const c = { grid: 0, grid_proven: 0, grid_experimental: 0, trials: 0, outliers: 0 };
  for (const b of briefs) {
    if (modelId && b.model_id !== modelId) continue;
    for (const p of b.posts) {
      if (!p.posted_at || new Date(p.posted_at).toDateString() !== today) continue;
      if (p.placement === "trial") c.trials += 1;
      else {
        c.grid += 1;
        if (p.content_source === "proven") c.grid_proven += 1;
        if (p.content_source === "experimental") c.grid_experimental += 1;
      }
      if (p.outlier_status === "outlier" || p.outlier_status === "hot") c.outliers += 1;
    }
  }
  return c;
}

function briefProgress(b: PostingBrief): { posted: number; total: number } {
  const total = b.posts.length;
  const posted = b.posts.filter((p) => !!p.posted_at).length;
  return { posted, total };
}

function briefFullyPosted(b: PostingBrief): boolean {
  const { posted, total } = briefProgress(b);
  return total > 0 && posted >= total;
}

function briefHasPendingPosts(b: PostingBrief): boolean {
  const { posted, total } = briefProgress(b);
  return total === 0 || posted < total;
}

function readCollapsedMap(): Record<string, boolean> {
  try {
    const raw = sessionStorage.getItem(COLLAPSE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, boolean>;
  } catch {
    return {};
  }
}

function writeCollapsedMap(map: Record<string, boolean>) {
  try {
    sessionStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota / private mode */
  }
}

function sortWithinGroup(briefs: PostingBrief[]): PostingBrief[] {
  return [...briefs].sort((a, b) => compareBriefPosition(a.title, b.title));
}

function buildModelCycleGroups(
  list: PostingBrief[],
  modelNameById: Record<string, string>,
): BriefGroup[] {
  const map = new Map<string, BriefGroup>();

  for (const b of list) {
    const modelName = modelNameById[b.model_id] || b.model_id || "Unknown";
    const cycle = briefCycleKey(b.title) || "Other";
    const key = `${b.model_id}::${cycle}`;
    const existing = map.get(key);
    const { posted, total } = briefProgress(b);
    if (existing) {
      existing.briefs.push(b);
      existing.posted += posted;
      existing.total += total;
      if (briefHasPendingPosts(b)) existing.hasPending = true;
    } else {
      map.set(key, {
        key,
        modelName,
        cycleLabel: cycle,
        briefs: [b],
        posted,
        total,
        hasPending: briefHasPendingPosts(b),
      });
    }
  }

  const groups = [...map.values()].map((g) => ({
    ...g,
    briefs: sortWithinGroup(g.briefs),
  }));

  groups.sort((a, b) => {
    const modelCmp = a.modelName.localeCompare(b.modelName);
    if (modelCmp !== 0) return modelCmp;
    const aCycle = a.briefs[0] ? parseBriefTitle(a.briefs[0].title) : null;
    const bCycle = b.briefs[0] ? parseBriefTitle(b.briefs[0].title) : null;
    const an = aCycle?.matched ? aCycle.cycleNumber : Number.POSITIVE_INFINITY;
    const bn = bCycle?.matched ? bCycle.cycleNumber : Number.POSITIVE_INFINITY;
    if (an !== bn) return an - bn;
    return a.cycleLabel.localeCompare(b.cycleLabel);
  });

  return groups;
}

function PostingListCard({
  brief,
  selected,
  onSelect,
  modelName,
}: {
  brief: PostingBrief;
  selected: boolean;
  onSelect: () => void;
  modelName?: string;
}) {
  const parts = parseBriefTitle(brief.title);
  const monthMeta = getPostingBriefMonthInfo(brief.created_at);
  const progress = briefProgress(brief);
  const faded = briefFullyPosted(brief);

  return (
    <BriefCard
      selected={selected}
      onClick={onSelect}
      title={briefDisplayTitle(brief.title)}
      modelName={parts.matched ? undefined : modelName}
      priority={brief.priority}
      status={brief.status}
      monthMeta={monthMeta}
      titleChips={
        parts.matched
          ? { cycle: parts.cycle, position: parts.position }
          : null
      }
      accountHandle={brief.account_handle}
      progress={progress.total > 0 ? progress : null}
      faded={faded}
      compactBadges
    />
  );
}

export function PostingBriefsClient({
  initialBriefs,
  canManage,
  models,
  modelNameById,
  bunchFilter = null,
}: Props) {
  const router = useRouter();
  const { addToast } = useToast();
  const [briefs, setBriefs] = React.useState(initialBriefs);
  const [status, setStatus] = React.useState<"active" | "draft" | "archived" | "all">("active");
  const [modelFilter, setModelFilter] = React.useState("");
  const [monthFilter, setMonthFilter] = React.useState("");
  const [accountFilter, setAccountFilter] = React.useState("");
  const [urgentOnly, setUrgentOnly] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [sortMode, setSortMode] = React.useState<SortMode>("urgency");
  const [viewMode, setViewMode] = React.useState<"list" | "board">("list");
  const [loading, setLoading] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialBriefs[0]?.id ?? null,
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [bunch, setBunch] = React.useState(bunchFilter);
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const [mobileShowDetail, setMobileShowDetail] = React.useState(false);

  const selected = briefs.find((b) => b.id === selectedId) ?? null;

  React.useEffect(() => {
    setCollapsed(readCollapsedMap());
  }, []);

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("status", status);
      if (modelFilter) params.set("model_id", modelFilter);
      if (accountFilter.trim()) params.set("account", accountFilter.trim());
      if (urgentOnly) params.set("priority", "urgent");
      const res = await fetch(`/api/posting-briefs?${params.toString()}`);
      const data = (await res.json()) as { briefs?: PostingBrief[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setBriefs(data.briefs ?? []);
      setSelectedId((prev) => {
        const list = data.briefs ?? [];
        if (prev && list.some((b) => b.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (e) {
      addToast(
        winnerVideoLocalToast(
          `pb-load-${Date.now()}`,
          "Could not load briefs",
          e instanceof Error ? e.message : "Try again",
          "high",
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [status, modelFilter, accountFilter, urgentOnly, addToast]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const monthOptions = React.useMemo(() => {
    const byKey = new Map<string, string>();
    for (const b of briefs) {
      const info = getPostingBriefMonthInfo(b.created_at);
      if (!info) continue;
      if (!byKey.has(info.monthKey)) byKey.set(info.monthKey, info.monthLabel);
    }
    return [...byKey.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, label]) => ({ key, label }));
  }, [briefs]);

  const filtered = React.useMemo(() => {
    let list = briefs;
    if (bunch) {
      const ids = new Set(bunch.slotIds);
      list = list.filter((b) => Boolean(b.winner_video_id) && ids.has(b.winner_video_id as string));
    }
    if (monthFilter) {
      list = list.filter((b) => getPostingBriefMonthInfo(b.created_at)?.monthKey === monthFilter);
    }
    if (search.trim()) {
      list = list.filter((b) => {
        const monthLabel = getPostingBriefMonthInfo(b.created_at)?.monthLabel ?? "";
        const haystack = postingBriefSearchHaystack({
          title: b.title,
          accountHandle: b.account_handle,
          modelName: modelNameById[b.model_id],
          monthLabel,
          videoNames: b.posts?.map((p) => p.video_name) ?? [],
        });
        return matchesBriefSearch(haystack, search);
      });
    }
    if (sortMode === "urgency") {
      list = sortBriefsByUrgencyThenDeadline(
        list.map((b) => ({ ...b, deadline_at: null })),
      );
    } else if (sortMode === "title") {
      list = [...list].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    } else {
      list = [...list].sort((a, b) =>
        (a.account_handle || "").localeCompare(b.account_handle || ""),
      );
    }
    return list;
  }, [briefs, search, sortMode, bunch, monthFilter, modelNameById]);

  const useGroupedList = sortMode === "urgency";

  const listStructure = React.useMemo(() => {
    if (!useGroupedList) {
      return { mode: "flat" as const, groups: [] as BriefGroup[], flat: filtered, urgent: [] as PostingBrief[] };
    }

    const urgent = filtered.filter((b) => b.priority === "urgent");
    const rest = filtered.filter((b) => b.priority !== "urgent");
    const groups = buildModelCycleGroups(rest, modelNameById);

    // Within urgent, still sort by cycle/position for readability
    const urgentSorted = [...urgent].sort((a, b) =>
      compareBriefCycleThenPosition(a.title, b.title),
    );

    return { mode: "grouped" as const, groups, flat: [], urgent: urgentSorted };
  }, [filtered, useGroupedList, modelNameById]);

  const isGroupOpen = React.useCallback(
    (group: BriefGroup) => {
      if (Object.prototype.hasOwnProperty.call(collapsed, group.key)) {
        return !collapsed[group.key];
      }
      return group.hasPending;
    },
    [collapsed],
  );

  const toggleGroup = (key: string, currentlyOpen: boolean) => {
    setCollapsed((prev) => {
      const next = { ...prev, [key]: currentlyOpen };
      writeCollapsedMap(next);
      return next;
    });
  };

  const today = React.useMemo(() => todayPostingCounts(briefs, modelFilter), [briefs, modelFilter]);

  const stats = React.useMemo(() => {
    const base = computeBriefListStats(
      briefs.map((b) => ({
        ...b,
        deadline_at: null as string | null,
      })),
      {
        isActive: (b) => b.status === "active",
      },
    );
    return {
      ...base,
      active: briefs.filter((b) => b.status === "active").length,
      urgent: briefs.filter((b) => b.status === "active" && b.priority === "urgent").length,
    };
  }, [briefs]);

  const vaStats = [
    {
      label: `Grid today / ${DAILY_POSTING_TARGET.grid}`,
      value: today.grid,
      accent: "champagne" as const,
      tooltip: `Originals posted to the grid today${modelFilter ? "" : " (all models — pick a model for the per-model rhythm)"}: ${today.grid_proven} proven / ${DAILY_POSTING_TARGET.grid_proven}, ${today.grid_experimental} experimental / ${DAILY_POSTING_TARGET.grid_experimental}`,
    },
    {
      label: `Trials today / ${DAILY_POSTING_TARGET.trials}`,
      value: today.trials,
      accent: "pink" as const,
      tooltip: "Variations posted to trials today (2 per original)",
    },
    {
      label: "Active",
      value: stats.active,
      accent: "emerald" as const,
    },
  ];

  const managerStats = [
    ...vaStats,
    { label: "Urgent", value: stats.urgent, accent: "pink" as const },
    {
      label: "Total shown",
      value: filtered.length,
      accent: "champagne" as const,
      tooltip: "Briefs matching current filters",
    },
    {
      label: "Outliers today",
      value: today.outliers,
      accent: "emerald" as const,
      tooltip: "Posts whose 24h check came back ≥ 2.5× the feed average",
    },
  ];

  const setStatusFor = async (id: string, next: "active" | "archived", from?: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/posting-briefs/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed");
      const published = next === "active" && from === "draft";
      addToast(
        winnerVideoLocalToast(
          `pb-status-${Date.now()}`,
          next === "archived" ? "Archived" : published ? "Published" : "Restored",
          next === "archived"
            ? "Brief archived"
            : published
              ? "Brief published — assigned VAs notified"
              : "Brief set to active",
          "normal",
        ),
      );
      await reload();
    } catch (e) {
      addToast(
        winnerVideoLocalToast(
          `pb-status-e-${Date.now()}`,
          "Update failed",
          e instanceof Error ? e.message : "Try again",
          "high",
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const duplicate = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/posting-briefs/${encodeURIComponent(id)}/duplicate`, {
        method: "POST",
      });
      const data = (await res.json()) as { brief?: PostingBrief; error?: string };
      if (!res.ok || !data.brief) throw new Error(data.error || "Failed");
      addToast(
        winnerVideoLocalToast(`pb-dup-${Date.now()}`, "Duplicated", "Brief copied", "normal"),
      );
      router.push(ROUTES.postingBriefEdit(data.brief.id));
    } catch (e) {
      addToast(
        winnerVideoLocalToast(
          `pb-dup-e-${Date.now()}`,
          "Duplicate failed",
          e instanceof Error ? e.message : "Try again",
          "high",
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const selectBrief = (id: string) => {
    setSelectedId(id);
    setMobileShowDetail(true);
  };

  const chips = [
    bunch
      ? {
          key: "bunch",
          label: `Bunch: ${bunch.name}`,
          clear: () => {
            setBunch(null);
            router.replace(ROUTES.postingBriefs);
          },
        }
      : null,
    modelFilter
      ? {
          key: "model",
          label: models.find((m) => m.id === modelFilter)?.model_name || "Model",
          clear: () => setModelFilter(""),
        }
      : null,
    monthFilter
      ? {
          key: "month",
          label:
            monthOptions.find((m) => m.key === monthFilter)?.label ||
            `Month: ${monthFilter}`,
          clear: () => setMonthFilter(""),
        }
      : null,
    accountFilter.trim()
      ? {
          key: "account",
          label: `Account: ${accountFilter.trim()}`,
          clear: () => setAccountFilter(""),
        }
      : null,
    status !== "active"
      ? { key: "status", label: `Status: ${status}`, clear: () => setStatus("active") }
      : null,
    urgentOnly ? { key: "urgent", label: "Urgent", clear: () => setUrgentOnly(false) } : null,
    search.trim()
      ? { key: "search", label: `“${search.trim()}”`, clear: () => setSearch("") }
      : null,
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  const primaryFilters = (
    <>
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wider text-white/40">
          Model
        </label>
        <select
          value={modelFilter}
          onChange={(e) => setModelFilter(e.target.value)}
          className={cn(VA_FILTER_INPUT, "min-h-11")}
        >
          <option value="">All models</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.model_name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wider text-white/40">
          Month
        </label>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className={cn(VA_FILTER_INPUT, "min-h-11")}
        >
          <option value="">All months</option>
          {monthOptions.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wider text-white/40">
          Status
        </label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className={cn(VA_FILTER_INPUT, "min-h-11")}
        >
          <option value="active">Active</option>
          {canManage ? <option value="draft">Draft</option> : null}
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
      </div>
    </>
  );

  const moreFilters = (
    <>
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wider text-white/40">
          Account
        </label>
        <input
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          placeholder="Account…"
          className={cn(VA_FILTER_INPUT, "min-h-11 min-w-[8rem] w-full")}
        />
      </div>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm text-white/70">
        <input
          type="checkbox"
          checked={urgentOnly}
          onChange={(e) => setUrgentOnly(e.target.checked)}
          className="h-5 w-5 rounded border-white/20"
        />
        Urgent only
      </label>
    </>
  );

  const sortControl = (
    <div>
      <label className="mb-1 block text-[10px] uppercase tracking-wider text-white/40">
        Sort
      </label>
      <select
        value={sortMode}
        onChange={(e) => setSortMode(e.target.value as SortMode)}
        className={cn(VA_FILTER_INPUT, "min-h-11 w-full")}
      >
        <option value="urgency">Urgent first</option>
        <option value="title">Title</option>
        <option value="account">Account</option>
      </select>
    </div>
  );

  const detailActions =
    canManage && selected ? (
      <div className="flex flex-wrap gap-2">
        <Link
          href={ROUTES.postingBriefEdit(selected.id)}
          className={cn(VA_BTN_PRIMARY, "min-h-11 px-4")}
        >
          Edit
        </Link>
        <button
          type="button"
          disabled={busyId === selected.id}
          onClick={() => void duplicate(selected.id)}
          className={cn(VA_BTN_SECONDARY, "inline-flex min-h-11 items-center gap-2 px-4")}
        >
          <Copy className="h-4 w-4" />
          Duplicate
        </button>
        {selected.status === "active" ? (
          <button
            type="button"
            disabled={busyId === selected.id}
            onClick={() => void setStatusFor(selected.id, "archived")}
            className={cn(VA_BTN_SECONDARY, "inline-flex min-h-11 items-center gap-2 px-4")}
          >
            <Archive className="h-4 w-4" />
            Archive
          </button>
        ) : selected.status === "draft" ? (
          <button
            type="button"
            disabled={busyId === selected.id}
            onClick={() => void setStatusFor(selected.id, "active", "draft")}
            className={cn(VA_BTN_PRIMARY, "inline-flex min-h-11 items-center gap-2 px-4")}
            title="Make it visible to the assigned VAs and notify them"
          >
            <Send className="h-4 w-4" />
            Publish
          </button>
        ) : (
          <button
            type="button"
            disabled={busyId === selected.id}
            onClick={() => void setStatusFor(selected.id, "active")}
            className={cn(VA_BTN_SECONDARY, "inline-flex min-h-11 items-center gap-2 px-4")}
          >
            <RotateCcw className="h-4 w-4" />
            Unarchive
          </button>
        )}
        <Link
          href={ROUTES.postingBrief(selected.id)}
          className={cn(VA_BTN_SECONDARY, "min-h-11 px-4")}
        >
          Open
        </Link>
      </div>
    ) : null;

  const renderGroup = (group: BriefGroup) => {
    const open = isGroupOpen(group);
    return (
      <div key={group.key} className="space-y-2">
        <button
          type="button"
          onClick={() => toggleGroup(group.key, open)}
          className={cn(
            "sticky top-[4.5rem] z-10 flex w-full items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121012]/95 px-3 py-2.5 text-left backdrop-blur-md",
          )}
          aria-expanded={open}
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-white/40 transition",
              !open && "-rotate-90",
            )}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white/85">
              {group.modelName}
              <span className="ml-1.5 text-white/40">·</span>
              <span className="ml-1.5 text-[#D4AF8C]/85">{group.cycleLabel}</span>
            </p>
            <p className="text-[10px] text-white/40">
              {group.briefs.length} brief{group.briefs.length === 1 ? "" : "s"}
            </p>
          </div>
          {group.total > 0 ? (
            <BriefProgressBar posted={group.posted} total={group.total} />
          ) : null}
        </button>
        {open ? (
          <div className="space-y-2 pl-1">
            {group.briefs.map((b) => (
              <PostingListCard
                key={b.id}
                brief={b}
                selected={selectedId === b.id}
                onSelect={() => selectBrief(b.id)}
                modelName={modelNameById[b.model_id]}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  };

  const listPanel = (
    <div className="space-y-3">
      {listStructure.mode === "grouped" ? (
        <>
          {listStructure.urgent.length ? (
            <div className="space-y-2">
              <div className="sticky top-[4.5rem] z-10 flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2.5 backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-hidden />
                <p className="text-sm font-semibold text-rose-100">Urgent</p>
                <span className="ml-auto text-[10px] font-semibold text-rose-200/70">
                  {listStructure.urgent.length}
                </span>
              </div>
              <div className="space-y-2">
                {listStructure.urgent.map((b) => (
                  <PostingListCard
                    key={b.id}
                    brief={b}
                    selected={selectedId === b.id}
                    onSelect={() => selectBrief(b.id)}
                    modelName={modelNameById[b.model_id]}
                  />
                ))}
              </div>
            </div>
          ) : null}
          {listStructure.groups.map(renderGroup)}
        </>
      ) : (
        filtered.map((b) => (
          <PostingListCard
            key={b.id}
            brief={b}
            selected={selectedId === b.id}
            onSelect={() => selectBrief(b.id)}
            modelName={modelNameById[b.model_id]}
          />
        ))
      )}
    </div>
  );

  const detailPanel = selected ? (
    <div className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
      <PostingBriefView
        brief={selected}
        modelName={modelNameById[selected.model_id] || selected.model_id}
        headerActions={detailActions}
        onBack={() => setMobileShowDetail(false)}
        showBackOnMobile
        onBriefChange={(fresh) =>
          setBriefs((prev) => prev.map((b) => (b.id === fresh.id ? fresh : b)))
        }
      />
    </div>
  ) : (
    <BriefEmptyState title="Select a brief" />
  );

  return (
    <div className="space-y-6">
      <BriefPageHeader
        eyebrow="Content pipeline"
        title="Posting Briefs"
        description={
          canManage
            ? "Create structured posting instructions for Marketing Executives."
            : "Read-only briefs for your assigned models — copy captions exactly."
        }
        action={
          canManage ? (
            <Link
              href={ROUTES.postingBriefNew}
              className={cn(VA_BTN_PRIMARY, "inline-flex min-h-11 items-center gap-2 px-4")}
            >
              <Plus className="h-4 w-4" />
              New brief
            </Link>
          ) : null
        }
      />

      <BriefStatsRow stats={canManage ? managerStats : vaStats} compact />

      <BriefFilterToolbar
        sticky
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, e.g. Chloe C2 P22"
        searchHint={
          search.trim() && status !== "all"
            ? `Searching in ${status} briefs — switch to All to search everything`
            : undefined
        }
        chips={chips}
        onClearAll={() => {
          setSearch("");
          setModelFilter("");
          setMonthFilter("");
          setAccountFilter("");
          setUrgentOnly(false);
          setStatus("active");
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        showBoard={canManage}
        primaryFilters={primaryFilters}
        moreFilters={moreFilters}
        sortControl={sortControl}
      />

      {loading && !briefs.length ? (
        <BriefCardSkeleton />
      ) : viewMode === "board" && canManage ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {(
            [
              { id: "draft", label: "Draft" },
              { id: "active", label: "Active" },
              { id: "archived", label: "Archived" },
            ] as const
          ).map((col) => {
            const items = filtered.filter((b) => b.status === col.id);
            return (
              <BriefBoardColumn key={col.id} title={col.label} count={items.length}>
                {items.map((b) => (
                  <PostingListCard
                    key={b.id}
                    brief={b}
                    selected={selectedId === b.id}
                    onSelect={() => selectBrief(b.id)}
                    modelName={modelNameById[b.model_id]}
                  />
                ))}
              </BriefBoardColumn>
            );
          })}
        </div>
      ) : !filtered.length ? (
        <BriefEmptyState title="No posting briefs match these filters." />
      ) : (
        <>
          {/* Desktop split */}
          <div className="hidden gap-6 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <div className="min-w-0">{listPanel}</div>
            <div className="min-w-0">{detailPanel}</div>
          </div>

          {/* Mobile stack */}
          <div className="lg:hidden">
            {mobileShowDetail && selected ? detailPanel : listPanel}
          </div>
        </>
      )}
    </div>
  );
}
