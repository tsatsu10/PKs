-- Phase 0c part 1 (Trash), task 3: one hard-delete path shared by
-- Delete forever, Empty trash and the 30-day purge. Orphaned Storage paths
-- are queued in storage_deletions for a later worker (part 2).

CREATE TABLE IF NOT EXISTS public.storage_deletions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket      text NOT NULL DEFAULT 'pks-files',
  path        text NOT NULL,
  -- Owner of the path's prefix. No FK: the row must outlive the user's files.
  user_id     uuid NOT NULL,
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  attempts    int NOT NULL DEFAULT 0,
  last_error  text
);
ALTER TABLE public.storage_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.storage_deletions FROM PUBLIC, anon, authenticated;

-- Mirrors getStoragePath in frontend/src/lib/storage.js.
CREATE OR REPLACE FUNCTION public.pks_storage_path(
  p_user_id uuid, p_file_id uuid, p_filename text, p_storage_key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    -- Only trust a client-writable key if it sits in the owner's folder (matches
    -- the Storage insert policy) and has no ".." segment; otherwise fall back.
    WHEN p_storage_key IS NOT NULL AND p_storage_key <> ''
         AND split_part(p_storage_key, '/', 1) = p_user_id::text
         AND p_storage_key !~ '(^|/)\.\.(/|$)' THEN p_storage_key
    ELSE p_user_id::text || '/' || p_file_id::text || '/'
         || translate(coalesce(nullif(p_filename, ''), 'file'), '/\', '__')
  END
$function$;

CREATE OR REPLACE FUNCTION public.pks_audit(
  p_user_id uuid, p_action text, p_entity_id uuid, p_payload jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, payload)
  VALUES (p_user_id, p_action, 'knowledge_object', p_entity_id, coalesce(p_payload, '{}'::jsonb));
$function$;

CREATE OR REPLACE FUNCTION public.pks_hard_delete_objects(p_ids uuid[], p_action text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_orphans jsonb;
  v_ids uuid[];
BEGIN
  -- Lock and narrow to objects still in Trash, so a concurrent Restore wins.
  SELECT array_agg(id) INTO v_ids FROM (
    SELECT id FROM public.knowledge_objects
    WHERE id = ANY(p_ids) AND deleted_at IS NOT NULL
    ORDER BY id FOR UPDATE
  ) s;
  IF v_ids IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  -- Orphans: owned by the object's owner and linked to no object outside the set.
  WITH orphan AS (
    SELECT DISTINCT ON (f.id) f.id, f.user_id, f.filename, f.storage_key
    FROM public.knowledge_object_files kof
    JOIN public.knowledge_objects ko ON ko.id = kof.knowledge_object_id
    JOIN public.files f ON f.id = kof.file_id AND f.user_id = ko.user_id
    WHERE kof.knowledge_object_id = ANY(v_ids)
      AND NOT EXISTS (
        SELECT 1 FROM public.knowledge_object_files other
        WHERE other.file_id = f.id AND other.knowledge_object_id <> ALL(v_ids)
      )
  ), queued AS (
    INSERT INTO public.storage_deletions (path, user_id)
    SELECT public.pks_storage_path(o.user_id, o.id, o.filename, o.storage_key), o.user_id FROM orphan o
    RETURNING 1
  ), deleted AS (
    DELETE FROM public.files f USING orphan o WHERE f.id = o.id
    RETURNING o.id, o.filename, o.storage_key
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'filename', filename, 'storage_key', storage_key)
                            ORDER BY id), '[]'::jsonb)
  INTO v_orphans FROM deleted;

  PERFORM public.pks_audit(ko.user_id, p_action, ko.id, jsonb_build_object('title', left(ko.title, 500)))
  FROM public.knowledge_objects ko WHERE ko.id = ANY(v_ids);

  DELETE FROM public.knowledge_objects WHERE id = ANY(v_ids);
  RETURN v_orphans;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_object_permanently(p_object_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.knowledge_objects
    WHERE id = p_object_id AND user_id = auth.uid() AND deleted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Only objects you own that are in Trash can be permanently deleted'
      USING ERRCODE = '42501';
  END IF;
  RETURN public.pks_hard_delete_objects(ARRAY[p_object_id], 'object_delete_permanent');
END;
$function$;

CREATE OR REPLACE FUNCTION public.empty_trash()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ids uuid[];
  v_files jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT coalesce(array_agg(id), ARRAY[]::uuid[]) INTO v_ids FROM (
    SELECT id FROM public.knowledge_objects
    WHERE user_id = auth.uid() AND deleted_at IS NOT NULL
    FOR UPDATE
  ) t;
  v_files := public.pks_hard_delete_objects(v_ids, 'object_delete_permanent');
  RETURN jsonb_build_object('deleted', coalesce(cardinality(v_ids), 0), 'files', v_files);
END;
$function$;

CREATE OR REPLACE FUNCTION public.purge_trash(p_limit int DEFAULT 500)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ids uuid[];
BEGIN
  SELECT coalesce(array_agg(id), ARRAY[]::uuid[]) INTO v_ids FROM (
    SELECT id FROM public.knowledge_objects
    WHERE deleted_at < now() - interval '30 days'
    ORDER BY deleted_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ) t;
  PERFORM public.pks_hard_delete_objects(v_ids, 'object_purged');
  RETURN coalesce(cardinality(v_ids), 0);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.pks_audit(uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pks_hard_delete_objects(uuid[], text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_object_permanently(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_object_permanently(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.empty_trash() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.empty_trash() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.purge_trash(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_trash(int) TO service_role;
