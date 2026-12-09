-- Phase 0c part 1 (Trash): deleted_at alongside is_deleted, kept in sync by a
-- trigger so old and new clients both work. is_deleted is dropped in release 2.

ALTER TABLE public.knowledge_objects ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Backfill: existing trashed rows get now(), never an older time.
UPDATE public.knowledge_objects SET deleted_at = now()
  WHERE is_deleted AND deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.sync_trash_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.deleted_at IS NOT NULL THEN
      NEW.is_deleted := true;
      IF current_user = 'authenticated' THEN
        NEW.deleted_at := now();
      END IF;
    ELSIF NEW.is_deleted THEN
      NEW.deleted_at := now();
    END IF;
  ELSIF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    -- deleted_at wins when both columns are sent
    NEW.is_deleted := (NEW.deleted_at IS NOT NULL);
    IF current_user = 'authenticated' AND NEW.deleted_at IS NOT NULL THEN
      NEW.deleted_at := now();  -- clients cannot backdate the retention clock
    END IF;
  ELSIF NEW.is_deleted IS DISTINCT FROM OLD.is_deleted THEN
    NEW.deleted_at := CASE WHEN NEW.is_deleted THEN now() END;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_trash_columns() FROM PUBLIC, anon, authenticated;

-- Fires after trg_knowledge_objects_guard / _sync_content, before _updated_at.
DROP TRIGGER IF EXISTS trg_knowledge_objects_sync_trash ON public.knowledge_objects;
CREATE TRIGGER trg_knowledge_objects_sync_trash
  BEFORE INSERT OR UPDATE ON public.knowledge_objects
  FOR EACH ROW EXECUTE FUNCTION public.sync_trash_columns();

-- Partial indexes: predicate moves from is_deleted to deleted_at.
DROP INDEX IF EXISTS public.idx_knowledge_objects_last_viewed;
CREATE INDEX idx_knowledge_objects_last_viewed ON public.knowledge_objects
  USING btree (user_id, last_viewed_at DESC NULLS LAST) WHERE deleted_at IS NULL;

DROP INDEX IF EXISTS public.idx_knowledge_objects_due_at;
CREATE INDEX idx_knowledge_objects_due_at ON public.knowledge_objects
  USING btree (user_id, due_at) WHERE due_at IS NOT NULL AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.idx_knowledge_objects_status;
CREATE INDEX idx_knowledge_objects_status ON public.knowledge_objects
  USING btree (user_id, status) WHERE deleted_at IS NULL;

DROP INDEX IF EXISTS public.idx_ko_user_updated_live;
CREATE INDEX idx_ko_user_updated_live ON public.knowledge_objects
  (user_id, updated_at DESC) WHERE deleted_at IS NULL;

DROP INDEX IF EXISTS public.idx_ko_user_pinned_updated_live;
CREATE INDEX idx_ko_user_pinned_updated_live ON public.knowledge_objects
  (user_id, is_pinned DESC, updated_at DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_ko_user_trashed ON public.knowledge_objects
  (user_id, deleted_at DESC, id DESC) WHERE deleted_at IS NOT NULL;
