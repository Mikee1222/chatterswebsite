import { getSessionFromCookies } from "@/lib/auth";
import { canAccessLookalikeModel, resolveLookalikeAccess } from "@/lib/lookalike-access";
import { confirmLookalikeListReviewed, isLookalikeModel } from "@/services/lookalike-lists";

type Ctx = { params: Promise<{ modelId: string }> };

/** POST → "this creator's list is up to date" (weekly confirmation, history kept). */
export async function POST(_req: Request, ctx: Ctx) {
  const session = await getSessionFromCookies();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveLookalikeAccess(session);
  if (!access.canEdit) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { modelId: raw } = await ctx.params;
  const modelId = decodeURIComponent(raw ?? "").trim();
  if (!canAccessLookalikeModel(access, modelId)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    if (!(await isLookalikeModel(modelId))) {
      return Response.json({ error: "Creator not found" }, { status: 404 });
    }
    const review = await confirmLookalikeListReviewed(modelId, {
      id: session.airtableUserId ?? session.id,
      name: session.fullName ?? session.email,
    });
    return Response.json({ review });
  } catch (err) {
    console.error("[lookalike-lists] review failed", err);
    return Response.json({ error: "Could not save the confirmation" }, { status: 500 });
  }
}
