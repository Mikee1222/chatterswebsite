import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth";
import { ROUTES } from "@/lib/routes";
import { resolveLookalikeAccess } from "@/lib/lookalike-access";
import { listLookalikeSummaries } from "@/services/lookalike-lists";
import { LookalikeListsClient } from "@/components/lookalike-lists-client";

export default async function LookalikeListsPage() {
  const user = await getSessionFromCookies();
  if (!user) redirect(ROUTES.login);
  const access = await resolveLookalikeAccess(user);
  if (!access.canView) redirect(ROUTES.dashboard);

  const lists = await listLookalikeSummaries(access.modelIds).catch(() => []);

  return (
    <div className="w-full max-w-full px-4 py-6 md:px-6">
      <LookalikeListsClient initialLists={lists} canEdit={access.canEdit} />
    </div>
  );
}
