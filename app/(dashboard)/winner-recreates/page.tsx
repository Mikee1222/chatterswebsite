import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ROUTES } from "@/lib/routes";
import {
  getResearcherIdentityIds,
  isBunchVisibleToResearcher,
  listVideoBunches,
} from "@/services/winner-sourcing";
import { getWinnerVideosBySubmitter } from "@/services/winner-videos";
import { WinnerRecreatesClient } from "@/components/winner-recreates-client";

export default async function WinnerRecreatesPage() {
  const user = await getSessionFromCookies();
  if (!user) redirect(ROUTES.login);
  if (!(await hasPermission(user, PERMISSIONS.WINNER_SOURCING_SUBMIT))) {
    redirect(ROUTES.dashboard);
  }
  // Managers use the hub instead.
  if (await hasPermission(user, PERMISSIONS.WINNER_SOURCING_MANAGE)) {
    redirect(ROUTES.admin.winnerVideosHub);
  }

  const submitterId = user.airtableUserId ?? user.id;
  const [openBunches, mySubmissions, identityIds] = await Promise.all([
    listVideoBunches({ status: "open" }).catch(() => []),
    getWinnerVideosBySubmitter(submitterId).catch(() => []),
    getResearcherIdentityIds(submitterId),
  ]);
  // Only the bunches assigned to this researcher, plus bunches nobody is assigned to yet.
  // Head of Marketing (experimental_bunch:manage) keeps the full overview.
  const seesAll = await hasPermission(user, PERMISSIONS.EXPERIMENTAL_BUNCH_MANAGE);
  const bunches = seesAll
    ? openBunches
    : openBunches.filter((b) => isBunchVisibleToResearcher(b, identityIds));

  return (
    <div className="w-full max-w-full px-4 py-6 md:px-6">
      <WinnerRecreatesClient initialBunches={bunches} initialSubmissions={mySubmissions} />
    </div>
  );
}
