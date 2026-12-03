import { getSessionFromCookies } from "@/lib/auth";
import { resolveLookalikeAccess } from "@/lib/lookalike-access";
import { listLookalikeSummaries } from "@/services/lookalike-lists";

/** GET → one summary per creator (counts + last weekly confirmation). */
export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveLookalikeAccess(session);
  if (!access.canView) return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const lists = await listLookalikeSummaries(access.modelIds);
    return Response.json({ lists, canEdit: access.canEdit });
  } catch (err) {
    console.error("[lookalike-lists] summaries failed", err);
    return Response.json({ error: "Could not load lookalike lists" }, { status: 500 });
  }
}
