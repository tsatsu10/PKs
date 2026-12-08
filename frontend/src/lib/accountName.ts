export type NamedUser = { displayName?: string | null; email?: string } | null | undefined;

/**
 * The name shown for the signed-in person: the display name, or else the email's local part.
 * Every avatar takes its initials from it, so Home, You, Profile and the sidebar agree.
 */
export function accountName(user: NamedUser): string {
  return user?.displayName?.trim() || (user?.email ?? '').split('@')[0];
}
