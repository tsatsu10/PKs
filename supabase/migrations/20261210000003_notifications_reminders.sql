-- Phase 0c part 2 (Records): reminder_due notifications, prompt_saved, Realtime for notifications.

ALTER TABLE public.knowledge_objects ADD COLUMN IF NOT EXISTS reminder_notified_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_ko_reminders_due ON public.knowledge_objects (remind_at)
  WHERE remind_at IS NOT NULL AND reminder_notified_at IS NULL AND deleted_at IS NULL;

-- touch_knowledge_object: stamping reminder_notified_at is not a user edit.
CREATE OR REPLACE FUNCTION public.touch_knowledge_object()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  -- Columns whose changes are not user edits. fts is generated (not yet computed in BEFORE
  -- triggers); current_version is maintained by the version trigger; content_text is derived.
  ignored text[] := ARRAY['last_viewed_at', 'is_pinned', 'updated_at', 'revision', 'current_version',
                          'fts', 'content_text', 'reminder_notified_at'];
BEGIN
  IF current_setting('pks.backfill', true) = 'on' AND auth.uid() IS NULL THEN
    -- backfill_object_content_json: not an edit, so open editors see no false conflict.
    NEW.updated_at := OLD.updated_at;
    NEW.revision := OLD.revision;
  ELSIF (to_jsonb(NEW) - ignored) IS DISTINCT FROM (to_jsonb(OLD) - ignored) THEN
    NEW.updated_at := now();
    NEW.revision := OLD.revision + 1;
  ELSE
    NEW.updated_at := OLD.updated_at;
    NEW.revision := OLD.revision;
  END IF;
  RETURN NEW;
END;
$$;

-- Reminder state: a reminder already past at insert is never sent; changing remind_at re-arms it.
CREATE OR REPLACE FUNCTION public.pks_reminder_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.remind_at IS NOT NULL AND NEW.remind_at <= now() THEN
      NEW.reminder_notified_at := now();
    END IF;
  ELSIF NEW.remind_at IS DISTINCT FROM OLD.remind_at THEN
    NEW.reminder_notified_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_knowledge_objects_reminder ON public.knowledge_objects;
CREATE TRIGGER trg_knowledge_objects_reminder
  BEFORE INSERT OR UPDATE ON public.knowledge_objects
  FOR EACH ROW EXECUTE FUNCTION public.pks_reminder_state();

REVOKE EXECUTE ON FUNCTION public.pks_reminder_state() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.send_due_reminders(p_limit int DEFAULT 500)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r record;
  n int := 0;
BEGIN
  FOR r IN
    WITH due AS (
      SELECT id FROM public.knowledge_objects
      WHERE remind_at IS NOT NULL
        AND remind_at <= now()
        AND remind_at > now() - interval '7 days'
        AND reminder_notified_at IS NULL
        AND deleted_at IS NULL
      ORDER BY remind_at
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
    )
    UPDATE public.knowledge_objects ko
    SET reminder_notified_at = now()
    FROM due
    WHERE ko.id = due.id
    RETURNING ko.id, ko.user_id, ko.title
  LOOP
    PERFORM public.pks_notify(r.user_id, 'reminder_due', 'Reminder',
      chr(8220) || left(r.title, 60) || CASE WHEN length(r.title) > 60 THEN chr(8230) ELSE '' END || chr(8221),
      r.id);
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$function$;

REVOKE ALL ON FUNCTION public.send_due_reminders(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_due_reminders(int) TO service_role;

-- save_prompt_output_as_object: now also notifies when it creates the object.
CREATE OR REPLACE FUNCTION public.save_prompt_output_as_object(p_run_id uuid, p_title text, p_content text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_run public.prompt_runs;
  v_new uuid;
  v_title text;
BEGIN
  SELECT * INTO v_run FROM public.prompt_runs WHERE id = p_run_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Run not found' USING ERRCODE = '42501';
  END IF;
  IF v_run.saved_object_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.knowledge_objects WHERE id = v_run.saved_object_id AND deleted_at IS NULL) THEN
    RETURN v_run.saved_object_id;
  END IF;

  v_title := left(coalesce(nullif(trim(p_title), ''), 'Prompt output'), 500);
  INSERT INTO public.knowledge_objects (user_id, type, title, content)
  VALUES (v_uid, 'prompt', v_title, nullif(trim(p_content), ''))
  RETURNING id INTO v_new;

  IF public.can_edit_object(v_run.knowledge_object_id) THEN
    INSERT INTO public.link_edges (from_object_id, to_object_id, relationship_type)
    VALUES (v_run.knowledge_object_id, v_new, 'references')
    ON CONFLICT DO NOTHING;
  END IF;

  UPDATE public.prompt_runs SET saved_object_id = v_new WHERE id = p_run_id;

  PERFORM public.pks_notify(v_uid, 'prompt_saved', 'Prompt output saved',
    'Created ' || chr(8220) || left(v_title, 60) || chr(8221), v_new);
  RETURN v_new;
END;
$function$;

-- Realtime: the bell subscribes to notifications.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables
                     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END
$$;
