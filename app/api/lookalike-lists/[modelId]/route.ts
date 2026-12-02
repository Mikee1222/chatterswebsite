import { getSessionFromCookies } from "@/lib/auth";
import { canAccessLookalikeModel, resolveLookalikeAccess } from "@/lib/lookalike-access";
import {
  LOOKALIKE_PLATFORMS,
  detectLookalikePlatform,
  type LookalikePlatform,
} from "@/lib/lookalike-lists-shared";
import {
  addLookalikeAccount,
  getLookalikeList,
  isLookalikeModel,
  LookalikeListError,
} from "@/services/lookalike-lists";

type Ctx = { params: Promise<{ modelId: string }> };

/** GET → the creator's full list (active + dead) and the last confirmation. */
export async function GET(_req: Request, ctx: Ctx) {
  const session = await getSessionFromCookies();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveLookalikeAccess(session);
  if (!access.canView) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { modelId: raw } = await ctx.params;
  const modelId = decodeURIComponent(raw ?? "").trim();
  if (!canAccessLookalikeModel(access, modelId)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    if (!(await isLookalikeModel(modelId))) {
      return Response.json({ error: "Creator not found" }, { status: 404 });
    }
    const bundle = await getLookalikeList(modelId);
    return Response.json({ ...bundle, canEdit: access.canEdit });
  } catch (err) {
    console.error("[lookalike-lists] list failed", err);
    return Response.json({ error: "Could not load the list" }, { status: 500 });
  }
}

/** POST { username, platform?, note? } → new account in this creator's list. */
export async function POST(req: Request, ctx: Ctx) {
  const session = await getSessionFromCookies();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveLookalikeAccess(session);
  if (!access.canEdit) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { modelId: raw } = await ctx.params;
  const modelId = decodeURIComponent(raw ?? "").trim();
  if (!canAccessLookalikeModel(access, modelId)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    username?: string;
    platform?: string;
    note?: string;
  };
  const username = typeof body.username === "string" ? body.username : "";
  const platform: LookalikePlatform =
    detectLookalikePlatform(username) ??
    LOOKALIKE_PLATFORMS.find((p) => p === body.platform) ??
    "instagram";

  try {
    if (!(await isLookalikeModel(modelId))) {
      return Response.json({ error: "Creator not found" }, { status: 404 });
    }
    const account = await addLookalikeAccount(
      modelId,
      { platform, username, note: typeof body.note === "string" ? body.note : "" },
      { id: session.airtableUserId ?? session.id, name: session.fullName ?? session.email },
    );
    return Response.json({ account });
  } catch (err) {
    if (err instanceof LookalikeListError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("[lookalike-lists] add failed", err);
    return Response.json({ error: "Could not add the account" }, { status: 500 });
  }
}
