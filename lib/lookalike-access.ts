import "server-only";

import { hasPermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import type { AuthUser } from "@/lib/auth-config";

export type LookalikeAccess = { canView: boolean; canEdit: boolean };

/**
 * Lookalike Lists reuse the sourcing permissions, so no role needs to be touched:
 * - winner_sourcing:submit (researchers) → view + edit
 * - winner_sourcing:manage / experimental_bunch:manage (Head of Marketing, admins) → view + edit
 */
export async function resolveLookalikeAccess(session: AuthUser): Promise<LookalikeAccess> {
  const [canSubmit, canManage, canExperimental] = await Promise.all([
    hasPermission(session, PERMISSIONS.WINNER_SOURCING_SUBMIT),
    hasPermission(session, PERMISSIONS.WINNER_SOURCING_MANAGE),
    hasPermission(session, PERMISSIONS.EXPERIMENTAL_BUNCH_MANAGE),
  ]);
  const allowed = canSubmit || canManage || canExperimental;
  return { canView: allowed, canEdit: allowed };
}
