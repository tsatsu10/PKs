import { useQuery } from '@tanstack/react-query';
import { db } from './client';
import { qk } from './keys';

/**
 * Whether the signed-in user's email is confirmed (`email_confirmed_at` on the Supabase auth
 * user). Read from the stored session, so it works offline; false until known, and for a session
 * that isn't `userId`'s.
 */
export function useEmailConfirmed(userId: string | null): boolean {
  const q = useQuery({
    queryKey: qk.settings.emailConfirmed(userId ?? ''),
    enabled: !!userId,
    queryFn: async () => {
      const { data: { session } } = await db.auth.getSession();
      return session?.user?.id === userId && !!session?.user?.email_confirmed_at;
    },
  });
  return q.data ?? false;
}
