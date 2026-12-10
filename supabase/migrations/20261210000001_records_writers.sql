-- Phase 0c part 2 (Records), task 1: server-side audit/notification writers.
-- Browser inserts into audit_logs / notifications are silently discarded; only
-- SECURITY DEFINER writers (current_user = owner) get rows in.

ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_id uuid;
COMMENT ON COLUMN public.audit_logs.actor_id IS 'Acting user (auth.uid()); NULL means the system.';

-- Mirrors the old client sanitizePayload: object only, max 20 keys, strings cut
-- to 500 chars, scalar values only.
CREATE OR REPLACE FUNCTION public.pks_clean_payload(p jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p IS NULL OR jsonb_typeof(p) <> 'object' THEN '{}'::jsonb
    ELSE coalesce((
      SELECT jsonb_object_agg(
        e.key,
        CASE WHEN jsonb_typeof(e.value) = 'string' THEN to_jsonb(left(e.value #>> '{}', 500)) ELSE e.value END)
      FROM (SELECT key, value FROM jsonb_each(p) LIMIT 20) e
      WHERE jsonb_typeof(e.value) IN ('string', 'number', 'boolean', 'null')
    ), '{}'::jsonb)
  END
$function$;

CREATE OR REPLACE FUNCTION public.pks_audit_row(
  p_user_id uuid, p_actor_id uuid, p_action text,
  p_entity_type text, p_entity_id uuid, p_payload jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  INSERT INTO public.audit_logs (user_id, actor_id, action, entity_type, entity_id, payload)
  SELECT p_user_id, p_actor_id, p_action, p_entity_type, p_entity_id, public.pks_clean_payload(p_payload)
  WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id);
$function$;

CREATE OR REPLACE FUNCTION public.pks_audit(
  p_user_id uuid, p_action text, p_entity_id uuid, p_payload jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.pks_audit_row(p_user_id, auth.uid(), p_action, 'knowledge_object', p_entity_id, p_payload);
$function$;

CREATE OR REPLACE FUNCTION public.pks_notify(
  p_user_id uuid, p_type text, p_title text, p_body text, p_related_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  INSERT INTO public.notifications (user_id, type, title, body, related_type, related_id)
  SELECT p_user_id, p_type, p_title, p_body,
         CASE WHEN p_related_id IS NOT NULL THEN 'knowledge_object' END, p_related_id
  WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id);
$function$;

CREATE OR REPLACE FUNCTION public.pks_discard_client_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- current_user, not auth.uid(): definer writers run as the function owner.
  IF current_user IN ('authenticated', 'anon') THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_audit_logs_discard_client ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_discard_client
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.pks_discard_client_insert();

DROP TRIGGER IF EXISTS trg_notifications_discard_client ON public.notifications;
CREATE TRIGGER trg_notifications_discard_client
  BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.pks_discard_client_insert();

REVOKE ALL ON FUNCTION public.pks_clean_payload(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pks_audit_row(uuid, uuid, text, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pks_audit(uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pks_notify(uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pks_discard_client_insert() FROM PUBLIC, anon, authenticated;
