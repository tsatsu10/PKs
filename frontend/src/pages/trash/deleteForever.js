import { supabase } from '../../lib/supabase';
import { FILES_BUCKET, getStoragePath } from '../../lib/storage';

/**
 * Delete each object for good, one at a time, then remove the stored files it leaves behind.
 * A failure doesn't stop the rest: the result says which ids went, which didn't, and whether
 * any file cleanup failed (the objects themselves are gone by then). `onDeleted(id)` runs per success.
 * @returns {Promise<{ deleted: string[], failed: string[], firstError: unknown, filesLeft: boolean }>}
 */
export async function deleteObjectsForever(ids, userId, onDeleted) {
  const result = { deleted: [], failed: [], firstError: null, filesLeft: false };
  for (const id of ids) {
    let orphans;
    try {
      const { data, error } = await supabase.rpc('delete_object_permanently', { p_object_id: id });
      if (error) throw error;
      orphans = data || [];
    } catch (err) {
      result.failed.push(id);
      result.firstError ??= err;
      continue;
    }
    result.deleted.push(id);
    onDeleted(id);
    if (await removeOrphanFiles(orphans, userId)) result.filesLeft = true;
  }
  return result;
}

/**
 * Remove the stored files an object left behind.
 * @param {Array<{ id: string, filename: string, storage_key: string | null }>} orphans
 * @returns {Promise<boolean>} true when some files were left
 */
export async function removeOrphanFiles(orphans, userId) {
  const paths = orphans.map((f) => f.storage_key || getStoragePath(userId, f.id, f.filename));
  if (!paths.length) return false;
  try {
    const { error } = await supabase.storage.from(FILES_BUCKET).remove(paths);
    if (error) throw error;
    return false;
  } catch {
    return true;
  }
}
