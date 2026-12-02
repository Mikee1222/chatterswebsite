import { getSessionFromCookies } from "@/lib/auth";
import { canAccessLookalikeModel, resolveLookalikeAccess } from "@/lib/lookalike-access";
import {
  LOOKALIKE_PLATFORMS,
  LOOKALIKE_STATUSES,
} from "@/lib/lookalike-lists-shared";
import { LookalikeListError, updateLookalikeAccount } from "@/services/lookalike-lists";

type Ctx = { params: Promise<{ modelId: string; accountId: string }> };

/**
 * PATCH { status?, note?, username?, platform? } → edit one account.
 * There is no DELETE on purpose: accounts are archived as "dead", never removed.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const session = await getSessionFromCookies();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveLookalikeAccess(session);
  if (!access.canEdit) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { modelId: rawModel, accountId: rawAccount } = await ctx.params;
  const modelId = decodeURIComponent(rawModel ?? "").trim();
  if (!canAccessLookalikeModel(access, modelId)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const accountId = decodeURIComponent(rawAccount ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(accountId)) {
    return Response.json({ error: "Account not found in this list." }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    status?: string;
    note?: string;
    username?: string;
    platform?: string;
  };
  const status = LOOKALIKE_STATUSES.find((s) => s === body.status);
  const platform = LOOKALIKE_PLATFORMS.find((p) => p === body.platform);
  if (body.status !== undefined && !status) {
    return Response.json({ error: "status must be active or dead" }, { status: 400 });
  }
  if (body.platform !== undefined && !platform) {
    return Response.json({ error: "platform must be instagram or tiktok" }, { status: 400 });
  }

  try {
    const account = await updateLookalikeAccount(
      modelId,
      accountId,
      {
        status,
        platform,
        note: typeof body.note === "string" ? body.note : undefined,
        username: typeof body.username === "string" ? body.username : undefined,
      },
      { id: session.airtableUserId ?? session.id, name: session.fullName ?? session.email },
    );
    return Response.json({ account });
  } catch (err) {
    if (err instanceof LookalikeListError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("[lookalike-lists] update failed", err);
    return Response.json({ error: "Could not save the change" }, { status: 500 });
  }
}
