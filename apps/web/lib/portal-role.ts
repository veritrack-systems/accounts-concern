/**
 * Client-side mirror of the server role hierarchy
 * (`accounts.models.may_manage`). Kept in a pure module so tests can import it
 * directly rather than duplicating the implementation.
 */
export const ROLE_RANK: Record<string, number> = {
  partner: 3,
  manager: 2,
  staff: 1,
  client: 0,
};

export function mayManage(actorRole: string, targetRole: string): boolean {
  if (actorRole === "partner") return true;
  return (ROLE_RANK[actorRole] ?? -1) > (ROLE_RANK[targetRole] ?? -1);
}
