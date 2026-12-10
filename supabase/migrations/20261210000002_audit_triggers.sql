-- Phase 0c part 2 (Records), task 2: AFTER triggers write the audit trail.
-- All trigger functions are SECURITY DEFINER so their writes pass the
-- client-insert discard trigger (current_user is the owner, not authenticated).
-- Junction/link DELETE triggers skip cascades (object or link end already gone).

CREATE OR REPLACE FUNCTION public.trg_ko_audit_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.pks_audit(NEW.user_id, 'object_create', NEW.id,
    jsonb_build_object('title', NEW.title, 'type', NEW.type));
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_ko_audit_trash()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.pks_audit(NEW.user_id,
    CASE WHEN NEW.deleted_at IS NOT NULL THEN 'object_delete' ELSE 'object_restore' END,
    NEW.id, jsonb_build_object('title', NEW.title));
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_link_edges_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  r public.link_edges;
  v_from_id uuid;
  v_from_user uuid;
  v_from_title text;
  v_to_title text;
  v_to_user uuid;
  v_to_exists boolean;
BEGIN
  r := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  SELECT id, user_id, title INTO v_from_id, v_from_user, v_from_title
    FROM public.knowledge_objects WHERE id = r.from_object_id;
  SELECT title, user_id, true INTO v_to_title, v_to_user, v_to_exists
    FROM public.knowledge_objects WHERE id = r.to_object_id;
  -- Cascade from an object delete: either end is gone.
  IF v_from_id IS NULL OR v_to_exists IS NOT TRUE THEN
    RETURN NULL;
  END IF;
  -- An editor may link to their own private object; never leak its title to
  -- the from-object's owner (the renderer falls back to "another object").
  IF v_to_user IS DISTINCT FROM v_from_user THEN
    v_to_title := NULL;
  END IF;
  PERFORM public.pks_audit(v_from_user,
    CASE WHEN TG_OP = 'DELETE' THEN 'link_remove' ELSE 'link_add' END,
    r.from_object_id,
    jsonb_build_object('title', v_from_title, 'to_object_id', r.to_object_id,
                       'to_title', v_to_title, 'relationship_type', r.relationship_type));
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_ko_tags_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  r public.knowledge_object_tags;
  v_obj_id uuid;
  v_obj_user uuid;
  v_obj_title text;
  v_name text;
BEGIN
  r := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  SELECT id, user_id, title INTO v_obj_id, v_obj_user, v_obj_title
    FROM public.knowledge_objects WHERE id = r.knowledge_object_id;
  IF v_obj_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT name INTO v_name FROM public.tags WHERE id = r.tag_id;
  PERFORM public.pks_audit(v_obj_user,
    CASE WHEN TG_OP = 'DELETE' THEN 'tag_remove' ELSE 'tag_add' END,
    v_obj_id, jsonb_build_object('title', v_obj_title, 'tag_id', r.tag_id, 'name', v_name));
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_ko_domains_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  r public.knowledge_object_domains;
  v_obj_id uuid;
  v_obj_user uuid;
  v_obj_title text;
  v_name text;
BEGIN
  r := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  SELECT id, user_id, title INTO v_obj_id, v_obj_user, v_obj_title
    FROM public.knowledge_objects WHERE id = r.knowledge_object_id;
  IF v_obj_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT name INTO v_name FROM public.domains WHERE id = r.domain_id;
  PERFORM public.pks_audit(v_obj_user,
    CASE WHEN TG_OP = 'DELETE' THEN 'domain_remove' ELSE 'domain_add' END,
    v_obj_id, jsonb_build_object('title', v_obj_title, 'domain_id', r.domain_id, 'name', v_name));
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_prompt_runs_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.pks_audit_row(NEW.user_id, NEW.user_id, 'prompt_run', 'knowledge_object',
    NEW.knowledge_object_id,
    jsonb_build_object(
      'title', (SELECT title FROM public.knowledge_objects WHERE id = NEW.knowledge_object_id),
      'prompt_template_id', NEW.prompt_template_id));
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.trg_ko_audit_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_ko_audit_trash() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_link_edges_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_ko_tags_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_ko_domains_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_prompt_runs_audit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_knowledge_objects_audit_insert ON public.knowledge_objects;
CREATE TRIGGER trg_knowledge_objects_audit_insert
  AFTER INSERT ON public.knowledge_objects
  FOR EACH ROW EXECUTE FUNCTION public.trg_ko_audit_insert();

DROP TRIGGER IF EXISTS trg_knowledge_objects_audit_trash ON public.knowledge_objects;
CREATE TRIGGER trg_knowledge_objects_audit_trash
  AFTER UPDATE ON public.knowledge_objects
  FOR EACH ROW WHEN ((OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))
  EXECUTE FUNCTION public.trg_ko_audit_trash();

DROP TRIGGER IF EXISTS trg_link_edges_audit ON public.link_edges;
CREATE TRIGGER trg_link_edges_audit
  AFTER INSERT OR DELETE ON public.link_edges
  FOR EACH ROW EXECUTE FUNCTION public.trg_link_edges_audit();

DROP TRIGGER IF EXISTS trg_knowledge_object_tags_audit ON public.knowledge_object_tags;
CREATE TRIGGER trg_knowledge_object_tags_audit
  AFTER INSERT OR DELETE ON public.knowledge_object_tags
  FOR EACH ROW EXECUTE FUNCTION public.trg_ko_tags_audit();

DROP TRIGGER IF EXISTS trg_knowledge_object_domains_audit ON public.knowledge_object_domains;
CREATE TRIGGER trg_knowledge_object_domains_audit
  AFTER INSERT OR DELETE ON public.knowledge_object_domains
  FOR EACH ROW EXECUTE FUNCTION public.trg_ko_domains_audit();

DROP TRIGGER IF EXISTS trg_prompt_runs_audit ON public.prompt_runs;
CREATE TRIGGER trg_prompt_runs_audit
  AFTER INSERT ON public.prompt_runs
  FOR EACH ROW WHEN (NEW.status = 'completed')
  EXECUTE FUNCTION public.trg_prompt_runs_audit();

-- Runs are recorded by the run-prompt edge function only.
DROP POLICY IF EXISTS "Users can insert own prompt_runs" ON public.prompt_runs;
