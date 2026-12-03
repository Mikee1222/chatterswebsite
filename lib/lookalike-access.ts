import "server-only";

import { hasPermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import type { AuthUser } from "@/lib/auth-config";
import { listModelIdsVisibleToResearcher } from "@/services/winner-sourcing";

export type LookalikeAccess = {
  canView: boolean;
  canEdit: boolean;
  /**
   * null = every creator (Head of Marketing, admins).
   * Otherwise the creators this researcher works on: the ones with a bunch assigned to
   * them, plus creators whose open bunch has no researcher yet (same rule as Fill Bunches).
   */
  modelIds: string[] | null;
};

/**
 * Lookalike Lists reuse the sourcing permissions, so no role needs to be touched:
 * - winner_sourcing:manage / experimental_bunch:manage → all creators, view + edit
 * - winner_sourcing:submit (researchers) → view + edit, scoped to their bunches' creators
 */
export async function resolveLookalikeAccess(session: AuthUser): Promise<LookalikeAccess> {
  const [canSubmit, canManage, canExperimental] = await Promise.all([
    hasPermission(session, PERMISSIONS.WINNER_SOURCING_SUBMIT),
    hasPermission(session, PERMISSIONS.WINNER_SOURCING_MANAGE),
    hasPermission(session, PERMISSIONS.EXPERIMENTAL_BUNCH_MANAGE),
  ]);
  if (canManage || canExperimental) return { canView: true, canEdit: true, modelIds: null };
  if (!canSubmit) return { canView: false, canEdit: false, modelIds: [] };
  const modelIds = await listModelIdsVisibleToResearcher(session.airtableUserId ?? session.id);
  return { canView: true, canEdit: true, modelIds };
}

/** True when this access may open the given creator's list. */
export function canAccessLookalikeModel(access: LookalikeAccess, modelId: string): boolean {
  if (!access.canView) return false;
  return access.modelIds === null || access.modelIds.includes(modelId);
}
