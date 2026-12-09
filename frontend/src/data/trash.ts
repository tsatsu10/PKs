import { db } from './client';
import { unwrap } from './unwrap';
import { qk } from './keys';
import { afterCursorDesc, KEYSET_PAGE_SIZE, type Cursor } from './keyset';
import { useKeysetList } from './useKeysetList';
import { useQuery } from '@tanstack/react-query';

export type TrashRow = { id: string; type: string; title: string; deleted_at: string };

/** A stored file an object left behind (from `delete_object_permanently` / `empty_trash`). */
export type OrphanFile = { id: string; filename: string; storage_key: string | null };

export function useTrashList(userId: string | null) {
  return useKeysetList<TrashRow>({
    queryKey: qk.trash.list(),
    column: 'deleted_at',
    enabled: !!userId,
    fetchPage: async (cursor: Cursor | null) => {
      let q = db.from('knowledge_objects').select('id, type, title, deleted_at')
        .eq('user_id', userId as string).not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false }).order('id', { ascending: false })
        .limit(KEYSET_PAGE_SIZE);
      if (cursor) q = q.or(afterCursorDesc('deleted_at', cursor));
      return (unwrap(await q) ?? []) as TrashRow[];
    },
  });
}

export function useTrashCount(userId: string | null) {
  return useQuery({
    queryKey: qk.trash.count(),
    queryFn: async () => {
      const { count, error } = await db.from('knowledge_objects')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId as string).not('deleted_at', 'is', null);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!userId,
  });
}

/** Delete everything in Trash for good. The caller removes the returned files from Storage. */
export async function emptyTrash(): Promise<{ deleted: number; files: OrphanFile[] }> {
  const data = unwrap(await db.rpc('empty_trash')) as unknown as { deleted: number; files: OrphanFile[] };
  return { deleted: data?.deleted ?? 0, files: data?.files ?? [] };
}

/** Take an object out of Trash (Trash page Restore, and Undo after Move to Trash). */
export async function restoreFromTrash(id: string, userId: string): Promise<void> {
  unwrap(await db.from('knowledge_objects').update({ deleted_at: null }).eq('id', id).eq('user_id', userId));
}

/** Move objects into Trash (`trashed`) or take them out: bulk Restore, and Undo after a Restore. */
export async function setTrashed(ids: string[], userId: string, trashed: boolean): Promise<void> {
  unwrap(await db.from('knowledge_objects').update({ deleted_at: trashed ? new Date().toISOString() : null }).in('id', ids).eq('user_id', userId));
}
