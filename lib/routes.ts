import { getThisWeekMonday } from "@/lib/weekly-program";

/**
 * Central route map — single source of truth for all app paths.
 * Use ROUTES (and the helper functions below) everywhere: sidebar, redirects,
 * router.push, revalidatePath, href, Link. Do not hardcode page paths in components.
 *
 * REAL ROUTE MAP (must match app/(dashboard)/... and app/login/... page.tsx):
 *
 *   Auth:        /login, /dashboard
 *   Chatter:     /home, /shift, /weekly-program, /weekly-availability, /request-custom,
 *                /my-whales, /my-whales/new, /my-rebills, /log-transaction, /rewards, /spin-wheel, /challenges, /mistakes, /fines-bonuses, /admin/spin-results
 *   VA:          /va-home, /va-tasks, /va/schedule, /va/schedule-overview, /va/whales, /va/content-assignments, /va/custom-requests, /va/mistakes, /fines-bonuses, /va/blur-tool, /va-shift, /va-weekly-program, /va-weekly-availability, /live-shifts, /models
 *   Admin:       /admin, /admin/va-tasks, /admin/weekly-program, /admin/weekly-program-va, /admin/live-shifts, /admin/models, /admin/mistakes, /admin/mistake-reasons,
 *                /admin/shift-activity, /admin/earnings, /admin/earnings-config, /admin/rewards, /admin/challenges, /admin/spin-results, /admin/whales, /admin/whales/[id], /admin/customs, /admin/custom-requests, /admin/accounts, /admin/accounts/[id], /admin/rewards-config,
 *                /admin/model-schedules/overview, /admin/va-content-assignments, /admin/rebills-tips, /admin/fines-bonuses,
 *                /admin/test-notifications, /admin/notification-diagnostic
 *   Accounts:    /accounts, /accounts/new, /accounts/[id]/edit, /accounts/[id]/reset-password,
 *                /accounts/modelss/new, /accounts/modelss/[id]/edit
 *   Model:        /model, /model/earnings, /model/content-calendar, /model/content-assignments, /model/availability, /model/schedule, /model/custom-requests, /settings (shared)
 *   Other:       /settings, /hours, /fines-bonuses, /active-shifts, /task-shifts, /free-modelss, /whales, /whales/[id]
 */

export const ROUTES = {
  login: "/login",
  dashboard: "/dashboard",

  /** Chatter (role: chatter) */
  chatter: {
    home: "/home",
    shift: "/shift",
    weeklyProgram: "/weekly-program",
    weeklyAvailability: "/weekly-availability",
    requestCustom: "/request-custom",
    myWhales: "/my-whales",
    myWhalesNew: "/my-whales/new",
    myRebills: "/my-rebills",
    myWhaleEdit: (id: string) => `/my-whales/${id}/edit`,
    logTransaction: "/log-transaction",
    rewards: "/rewards",
    spinWheel: "/spin-wheel",
    challenges: "/challenges",
    mistakes: "/mistakes",
    informations: "/informations",
    sops: "/sops",
    /** Personal Infloww sales/chat performance. */
    myPerformance: "/my-performance",
  },

  /** Virtual assistant (role: virtual_assistant) */
  va: {
    home: "/va-home",
    tasks: "/va-tasks",
    /** Personal week/month view: VA program shifts, tasks, active shift. */
    schedule: "/va/schedule",
    /** Read-only multi-model schedule (models inferred from VA content assignments). */
    scheduleOverview: "/va/schedule-overview",
    /** Read-only agency whales list (same filters as admin). */
    whales: "/va/whales",
    /** Create & list VA → model content assignments */
    contentAssignments: "/va/content-assignments",
    /** Agency queue for customs (Airtable admin_status pending/accepted/rejected). */
    customRequests: "/va/custom-requests",
    /** Client-side photo blur utility (VA + admin nav). */
    blurTool: "/va/blur-tool",
    shift: "/va-shift",
    weeklyProgram: "/va-weekly-program",
    weeklyAvailability: "/va-weekly-availability",
    liveShifts: "/live-shifts",
    models: "/models",
    mistakes: "/va/mistakes",
    marketingAccounts: "/va/marketing",
  },

  /** Admin / manager (role: admin | manager) */
  admin: {
    home: "/admin",
    customRoleHome: "/admin/custom-role-home",
    weeklyProgram: "/admin/weekly-program",
    weeklyProgramVa: "/admin/weekly-program-va",
    liveShifts: "/admin/live-shifts",
    models: "/admin/models",
    /** Admin model detail (settings / period toggle). */
    modelDetail: (id: string) => `/admin/models/${encodeURIComponent(id)}`,
    customRequests: "/admin/custom-requests",
    rebillsTips: "/admin/rebills-tips",
    finesBonuses: "/admin/fines-bonuses",
    shiftActivity: "/admin/shift-activity",
    earnings: "/admin/earnings",
    earningsConfig: "/admin/earnings-config",
    /** All-chatters Infloww sales/chat performance leaderboard. */
    inflowwPerformance: "/admin/infloww-performance",
    /** Infloww monthly billing invoices. */
    inflowwInvoices: "/admin/infloww-invoices",
    /** Infloww manual sales reassignment audit log. */
    inflowwReassignments: "/admin/infloww-reassignments",
    creatorStatusLog: "/admin/creator-status-log",
    integrations: "/admin/integrations",
    whales: "/admin/whales",
    /** Admin whale profile (Airtable whales record id). */
    whaleDetail: (id: string) => `/admin/whales/${encodeURIComponent(id)}`,
    /** Deep link → redirects to account edit (Airtable users record id). */
    accountDetail: (id: string) => `/admin/accounts/${encodeURIComponent(id)}`,
    customs: "/admin/customs",
    accounts: "/admin/accounts",
    clients: "/admin/clients",
    billing: "/admin/billing",
    paymentMethods: "/admin/payment-methods",
    submissions: "/admin/submissions",
    partnership: "/admin/partnership",
    /** Model operations (modelss) */
    modelAvailability: "/admin/model-availability",
    modelSchedules: "/admin/model-schedules",
    /** Read-only multi-model schedule overview (±8 weeks from selected week). */
    modelSchedulesOverview: "/admin/model-schedules/overview",
    vaContentAssignments: "/admin/va-content-assignments",
    modelTasks: "/admin/model-tasks",
    modelLiveStreams: "/admin/model-live-streams",
    modelCustoms: "/admin/model-customs",
    modelContentRequests: "/admin/model-content-requests",
    expenseRequests: "/admin/expense-requests",
    marketing: "/admin/marketing",
    /** ClarioSuite Instagram Insights (admin Marketing section). */
    instagramInsights: "/admin/instagram-insights",
    /** Instagram vs OnlyFans per-creator comparison (batch). */
    creatorsComparison: "/admin/creators-comparison",
    spotChecks: "/admin/spot-checks",
    dailyReview: "/admin/daily-review",
    informations: "/admin/informations",
    sopLibrary: "/admin/sop-library",
    pdfMaker: "/admin/pdf-maker",
    vaTasks: "/admin/va-tasks",
    taskTemplates: "/admin/task-templates",
    taskTimerConfig: "/admin/task-templates?tab=timer-config",
    vaStatistics: "/admin/va-statistics",
    winnerVideos: "/admin/winner-videos",
    /** Winner/Super Winner sourcing hub (distinct from Research `/admin/winner-videos`). */
    winnerVideosHub: "/admin/winner-videos-hub",
    /** Dedicated video bunches flagship (assign creative/filmer, filters, pagination). */
    bunches: "/admin/bunches",
    contentCycles: "/admin/content-cycles",
    rewardsConfig: "/admin/rewards-config",
    rewards: "/admin/rewards",
    challenges: "/admin/challenges",
    mistakes: "/admin/mistakes",
    mistakeReasons: "/admin/mistake-reasons",
    feedback: "/admin/feedback",
    spinResults: "/admin/spin-results",
    /** Admin-only notification lab (`ENABLE_NOTIFICATION_TESTING` in production). */
    testNotifications: "/admin/test-notifications",
    /** Admin-only full notification pipeline diagnostic (same env gate as test notifications). */
    notificationDiagnostic: "/admin/notification-diagnostic",
    roles: "/admin/roles",
    /** Hermes agent Bearer tokens (owner/admin only). */
    agentTokens: "/admin/agent-tokens",
    linkPages: "/admin/link-pages",
    credentialsVault: "/admin/credentials-vault",
    /** Recruitment form builder + response dashboard */
    applicationForms: "/admin/application-forms",
    applicationFormDetail: (id: string) =>
      `/admin/application-forms/${encodeURIComponent(id)}`,
    applicationFormResponses: (id: string) =>
      `/admin/application-forms/${encodeURIComponent(id)}/responses`,
    applicationFormAnalytics: (id: string) =>
      `/admin/application-forms/${encodeURIComponent(id)}/analytics`,
    applicationFormResponseDetail: (formId: string, responseId: string) =>
      `/admin/application-forms/${encodeURIComponent(formId)}/responses/${encodeURIComponent(responseId)}`,
  },

  /** Public link-in-bio pages */
  linkPage: (slug: string) => `/l/${encodeURIComponent(slug)}`,

  /** Public recruitment / application form (no login) */
  applyForm: (slug: string) => `/apply/${encodeURIComponent(slug)}`,

  /** Model (role: model) – modelss-linked user */
  model: {
    home: "/model",
    dashboard: "/model",
    myEarnings: "/model/earnings",
    contentCalendar: "/model/content-calendar",
    contentAssignments: "/model/content-assignments",
    weeklyAvailability: "/model/availability",
    schedule: "/model/schedule",
    tasks: "/model/tasks",
    liveStreams: "/model/live-streams",
    /** Model workflow for assigned customs (canonical path). */
    customs: "/model/custom-requests",
    settings: "/settings",
  },

  client: {
    home: "/client",
    payChatting: "/client/pay-chatting",
    payCrm: "/client/pay-crm",
    gunzoPartnership: "/client/gunzo-partnership",
    weeklyPayments: "/client/weekly-payments",
    payments: "/client/payments",
    paymentHistory: "/client/payment-history",
    invoices: "/client/invoices",
    content: "/client/content",
    models: "/client/models",
    calendar: "/client/calendar",
    settings: "/client/settings",
  },

  /** Shared: accounts (admin-only UI) */
  accounts: "/accounts",
  accountsNew: "/accounts/new",
  accountsModelss: "/accounts?section=modelss",
  accountsModelssNew: "/accounts/modelss/new",
  accountsModelssOnboarding: "/accounts/modelss/onboarding",
  accountsModelssOnboardingResume: (id: string) =>
    `/accounts/modelss/onboarding/${encodeURIComponent(id)}`,
  accountEdit: (id: string) => `/accounts/${id}/edit`,
  accountResetPassword: (id: string) => `/accounts/${id}/reset-password`,
  modelEdit: (id: string) => `/accounts/modelss/${id}/edit`,

  /** Other dashboard pages */
  /** Supervisor spot-check submissions (permission-gated, not under /admin). */
  spotChecks: "/spot-checks",
  /** Supervisor daily review submissions (permission-gated, not under /admin). */
  dailyReview: "/daily-review",
  /** @deprecated Prefer Fill Bunches (`winnerRecreates`). Legacy URL redirects. */
  winners: "/winners",
  /** Researcher: submit recreate finds into open bunches (reviewed in Research Manage). */
  winnerRecreates: "/winner-recreates",
  /** Per-creator lookalike (reference) account lists — researcher archive (permission-gated). */
  lookalikeLists: "/lookalike-lists",
  /** Creative script queue — write scripts for approved winner videos (History tab for past work). */
  creativeScripts: "/creative-scripts",
  /** @deprecated Redirects to creativeScripts. Resubmit lives in Scripts to Write. */
  myScripts: "/my-scripts",
  /** Filmer: bunches assigned for shooting (permission-gated). */
  shootAssignments: "/shoot-assignments",
  /** Filming calendar — filmer read-only; admin manage via filming:manage. */
  filmingCalendar: "/filming-calendar",
  /** Editor: bunches assigned for editing after filming upload (permission-gated). */
  editAssignments: "/edit-assignments",
  /** iCloud manager: organize folders after editing upload (permission-gated). */
  icloudOrganization: "/icloud-organization",
  /** Model Personas — structured profile per model (permission-gated). */
  personas: "/personas",
  persona: (modelId: string) => `/personas/${encodeURIComponent(modelId)}`,
  personaWardrobe: (modelId: string) => `/personas/${encodeURIComponent(modelId)}/wardrobe`,
  /** AI Creative Studio — captions / text-on-screen / video analyzer. */
  creativeStudio: "/creative-studio",
  /** Posting briefs — Creative Director manage / Marketing Executive view (permission-gated). */
  postingBriefs: "/posting-briefs",
  postingBriefsForBunch: (bunchId: string) => `/posting-briefs?bunch=${encodeURIComponent(bunchId)}`,
  reuploads: "/reuploads",
  postingBriefNew: "/posting-briefs/new",
  postingBrief: (id: string) => `/posting-briefs/${encodeURIComponent(id)}`,
  postingBriefEdit: (id: string) => `/posting-briefs/${encodeURIComponent(id)}/edit`,
  /** Recording briefs — CD manage / creator view_own (permission-gated). */
  recordingBriefs: "/recording-briefs",
  recordingBriefNew: "/recording-briefs/new",
  recordingBrief: (id: string) => `/recording-briefs/${encodeURIComponent(id)}`,
  recordingBriefEdit: (id: string) => `/recording-briefs/${encodeURIComponent(id)}/edit`,
  /** Editing briefs — CD manage / editor view_assigned / manager review (distinct from Edit Assignments). */
  editingBriefs: "/editing-briefs",
  editingBriefNew: "/editing-briefs/new",
  editingBrief: (id: string) => `/editing-briefs/${encodeURIComponent(id)}`,
  editingBriefEdit: (id: string) => `/editing-briefs/${encodeURIComponent(id)}/edit`,
  /** Standalone video transcription tool (permission-gated). */
  transcriptVideos: "/transcript-videos",
  /** VA assigned models, social accounts, and phones. */
  myProfiles: "/my-profiles",
  /** Fines & bonuses (chatter + VA shared). */
  finesBonuses: "/fines-bonuses",
  /** SOP Library member view (chatter + VA shared). */
  sops: "/sops",
  settings: "/settings",
  /** Hours / time summary (VA, chatter, admin). */
  hours: "/hours",
  activityLogs: "/activity-logs",
  activeShifts: "/active-shifts",
  taskShifts: "/task-shifts",
  freeModelss: "/free-modelss",
  whales: "/whales",
  whaleDetail: (id: string) => `/whales/${id}`,
} as const;

/** Build admin weekly program URL with optional week_start query. */
export function adminWeeklyProgramUrl(weekStart?: string): string {
  const base = ROUTES.admin.weeklyProgram;
  if (!weekStart) return base;
  return `${base}?week_start=${encodeURIComponent(weekStart)}`;
}

/** Build admin VA weekly program URL with optional week_start query. */
export function adminWeeklyProgramVaUrl(weekStart?: string): string {
  const base = ROUTES.admin.weeklyProgramVa;
  if (!weekStart) return base;
  return `${base}?week_start=${encodeURIComponent(weekStart)}`;
}

/** Build weekly availability URL with optional week_start query. */
export function weeklyAvailabilityUrl(weekStart?: string): string {
  const base = ROUTES.chatter.weeklyAvailability;
  if (!weekStart) return base;
  return `${base}?week_start=${encodeURIComponent(weekStart)}`;
}

/** Build VA weekly availability URL with optional week_start query. */
export function vaWeeklyAvailabilityUrl(weekStart?: string): string {
  const base = ROUTES.va.weeklyAvailability;
  if (!weekStart) return base;
  return `${base}?week_start=${encodeURIComponent(weekStart)}`;
}

/** Build model weekly availability URL with optional week_start query. */
export function modelWeeklyAvailabilityUrl(weekStart?: string): string {
  const base = ROUTES.model.weeklyAvailability;
  if (!weekStart) return base;
  return `${base}?week_start=${encodeURIComponent(weekStart)}`;
}

/** Build model schedule URL with optional week_start and action (quick actions). */
export function modelScheduleUrl(opts?: { weekStart?: string; action?: "submit" | "request-off" }): string {
  const base = ROUTES.model.schedule;
  const p = new URLSearchParams();
  const monday = opts?.weekStart?.trim();
  if (monday && monday !== getThisWeekMonday()) p.set("week_start", monday);
  if (opts?.action) p.set("action", opts.action);
  const q = p.toString();
  return q ? `${base}?${q}` : base;
}

/** Build admin model-schedules detail URL with model + optional week. */
export function adminModelScheduleUrl(opts: { modelId: string; weekStart?: string }): string {
  const p = new URLSearchParams();
  p.set("model", opts.modelId);
  const monday = opts.weekStart?.trim();
  if (monday && monday !== getThisWeekMonday()) p.set("week", monday);
  return `${ROUTES.admin.modelSchedules}?${p.toString()}`;
}

/** Build admin shift activity URL with optional query string. */
export function adminShiftActivityUrl(params?: Record<string, string>): string {
  const base = ROUTES.admin.shiftActivity;
  if (!params || Object.keys(params).length === 0) return base;
  const q = new URLSearchParams(params);
  return `${base}?${q.toString()}`;
}

/** Build admin home URL with optional query string. */
export function adminHomeUrl(params?: Record<string, string>): string {
  const base = ROUTES.admin.home;
  if (!params || Object.keys(params).length === 0) return base;
  const q = new URLSearchParams(params);
  return `${base}?${q.toString()}`;
}
