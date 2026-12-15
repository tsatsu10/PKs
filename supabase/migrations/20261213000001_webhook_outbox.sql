-- Phase 0c part 3, task 1: webhook outbox. Events are queued server-side (triggers and
-- record_export) and delivered by a worker (later tasks). Clients can read their own rows only.

CREATE TABLE public.webhook_deliveries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  integration_id  uuid NOT NULL REFERENCES public.integrations ON DELETE CASCADE,
  event           text NOT NULL,
  payload         jsonb NOT NULL DEFAULT '{}',
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'delivering', 'delivered', 'failed', 'cancelled')),
  attempts        int NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claimed_at      timestamptz,
  delivered_at    timestamptz,
  last_status     int,
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhook_deliveries_owner_select ON public.webhook_deliveries
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
REVOKE ALL ON public.webhook_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.webhook_deliveries TO authenticated;

CREATE INDEX webhook_deliveries_due_idx ON public.webhook_deliveries (status, next_attempt_at);
CREATE INDEX webhook_deliveries_integration_idx ON public.webhook_deliveries (integration_id, created_at DESC);

-- Mirrors normalizeWebhookUrl (_shared/webhook.ts) for http(s) URLs. It never normalises more
-- than JS does; skipping userinfo, "..", query re-encoding and punycode only misses a dedupe.
CREATE OR REPLACE FUNCTION public.pks_webhook_url_key(p_url text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  m        text[];
  v_scheme text;
  v_auth   text;
  v_at     int;
  v_user   text;
  v_host   text;
  v_path   text;
  v_query  text;
BEGIN
  IF p_url IS NULL THEN RETURN NULL; END IF;
  m := regexp_match(p_url, '^([A-Za-z][A-Za-z0-9+.-]*)://([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$');
  IF m IS NULL THEN RETURN p_url; END IF;
  v_scheme := lower(m[1]);
  IF v_scheme NOT IN ('http', 'https') THEN RETURN p_url; END IF;
  v_auth := m[2];
  IF v_auth = '' THEN RETURN p_url; END IF;

  -- split userinfo (kept as written) from host[:port]; only the host part is lower-cased
  v_at := length(v_auth) - length(regexp_replace(v_auth, '^.*@', ''));
  v_user := left(v_auth, v_at);
  v_host := lower(substr(v_auth, v_at + 1));
  IF v_host = '' THEN RETURN p_url; END IF;
  IF (v_scheme = 'https' AND v_host ~ ':443$') OR (v_scheme = 'http' AND v_host ~ ':80$') THEN
    v_host := regexp_replace(v_host, ':\d+$', '');
  END IF;

  v_path := m[3];
  IF v_path = '' THEN
    v_path := '/';
  ELSIF length(v_path) > 1 THEN
    v_path := regexp_replace(v_path, '/+$', '');
  END IF;

  v_query := '';
  IF m[4] IS NOT NULL AND length(m[4]) > 1 THEN
    SELECT '?' || string_agg(p.part, '&' ORDER BY split_part(p.part, '=', 1) COLLATE "C", p.ord)
      INTO v_query
      FROM unnest(string_to_array(substr(m[4], 2), '&')) WITH ORDINALITY AS p(part, ord);
  END IF;

  RETURN v_scheme || '://' || v_user || v_host || v_path || v_query;
END;
$$;

-- The one events-matching rule: `events` not an array, or an empty array, means all events;
-- otherwise the array must contain the event. CASE keeps jsonb_array_length off non-arrays.
CREATE OR REPLACE FUNCTION public.pks_webhook_accepts(p_cfg jsonb, p_event text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_cfg->'events') = 'array'
      THEN jsonb_array_length(p_cfg->'events') = 0 OR p_cfg->'events' ? p_event
    ELSE true
  END
$$;
REVOKE ALL ON FUNCTION public.pks_webhook_accepts(jsonb, text) FROM PUBLIC, anon, authenticated;

-- Queues one pending row per matching integration of the user. Not callable by clients.
CREATE OR REPLACE FUNCTION public.enqueue_webhook_event(p_user_id uuid, p_event text, p_payload jsonb)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n int;
BEGIN
  INSERT INTO public.webhook_deliveries (user_id, integration_id, event, payload)
  SELECT p_user_id, m.id, p_event, COALESCE(p_payload, '{}'::jsonb)
  FROM (
    SELECT DISTINCT ON (public.pks_webhook_url_key(c.cfg->>'url')) c.id
    FROM (
      SELECT i.id, i.created_at, COALESCE(i.config, '{}'::jsonb) AS cfg
      FROM public.integrations i
      WHERE i.user_id = p_user_id AND i.type = 'webhook' AND i.enabled
    ) c
    WHERE jsonb_typeof(c.cfg->'url') = 'string' AND c.cfg->>'url' <> ''
      AND public.pks_webhook_accepts(c.cfg, p_event)
    ORDER BY public.pks_webhook_url_key(c.cfg->>'url'), c.created_at, c.id
  ) m;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.enqueue_webhook_event(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_knowledge_objects_webhook_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.integrations i WHERE i.user_id = NEW.user_id AND i.type = 'webhook' AND i.enabled) THEN
    RETURN NULL;
  END IF;
  BEGIN
    PERFORM public.enqueue_webhook_event(NEW.user_id, 'object.created',
      jsonb_build_object('objectId', NEW.id, 'title', NEW.title, 'type', NEW.type));
  EXCEPTION WHEN others THEN
    RAISE WARNING 'webhook enqueue failed (object.created): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_knowledge_objects_webhook_insert() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_knowledge_objects_webhook_insert
  AFTER INSERT ON public.knowledge_objects
  FOR EACH ROW EXECUTE FUNCTION public.trg_knowledge_objects_webhook_insert();

CREATE OR REPLACE FUNCTION public.trg_prompt_runs_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.integrations i WHERE i.user_id = NEW.user_id AND i.type = 'webhook' AND i.enabled) THEN
    RETURN NULL;
  END IF;
  BEGIN
    PERFORM public.enqueue_webhook_event(NEW.user_id, 'prompt_run.completed',
      jsonb_build_object(
        'objectId', NEW.knowledge_object_id,
        'objectTitle', (SELECT o.title FROM public.knowledge_objects o WHERE o.id = NEW.knowledge_object_id),
        'promptTemplateId', NEW.prompt_template_id));
  EXCEPTION WHEN others THEN
    RAISE WARNING 'webhook enqueue failed (prompt_run.completed): %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_prompt_runs_webhook() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_prompt_runs_webhook
  AFTER INSERT ON public.prompt_runs
  FOR EACH ROW WHEN (NEW.status = 'completed')
  EXECUTE FUNCTION public.trg_prompt_runs_webhook();

-- record_export: unchanged except the webhook enqueue after each notification.
-- Called by the client after a successful download: validates, rate-limits, then writes one
-- export_run audit row and (except for pdf) one export_completed notification.
-- SECURITY DEFINER so the writes get past the discard triggers that drop client inserts.
CREATE OR REPLACE FUNCTION public.record_export(p_object_ids uuid[], p_format text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_ids   uuid[];
  v_count int;
  v_label text;
  v_title text;
  v_rl    jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  v_label := CASE p_format
    WHEN 'md' THEN 'Markdown' WHEN 'html' THEN 'HTML' WHEN 'pdf' THEN 'PDF'
    WHEN 'docx' THEN 'DOCX' WHEN 'json' THEN 'JSON' WHEN 'txt' THEN 'TXT'
  END;
  IF v_label IS NULL THEN
    RAISE EXCEPTION 'Unknown export format' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT x), '{}') INTO v_ids FROM unnest(p_object_ids) AS x WHERE x IS NOT NULL;
  v_count := cardinality(v_ids);
  IF v_count < 1 OR v_count > 10000 THEN
    RAISE EXCEPTION 'Export must include between 1 and 10000 objects' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM unnest(v_ids) AS i WHERE NOT public.can_read_object(i)) THEN
    RAISE EXCEPTION 'Object not found' USING ERRCODE = '42501';
  END IF;

  v_rl := public.consume_usage(v_uid, 'record_export', 60, 60);
  IF (v_rl->>'limited')::boolean THEN
    RAISE EXCEPTION 'Too many exports. Try again in a minute.' USING ERRCODE = 'P0001';
  END IF;

  IF v_count = 1 THEN
    SELECT COALESCE(title, '') INTO v_title FROM public.knowledge_objects WHERE id = v_ids[1];
    PERFORM public.pks_audit_row(v_uid, v_uid, 'export_run', 'knowledge_object', v_ids[1],
      jsonb_build_object('format', p_format, 'objectCount', 1, 'title', v_title));
    IF p_format <> 'pdf' THEN
      PERFORM public.pks_notify(v_uid, 'export_completed', 'Export completed',
        chr(8220) || left(v_title, 50) || CASE WHEN length(v_title) > 50 THEN chr(8230) ELSE '' END || chr(8221)
          || ' as ' || v_label,
        v_ids[1]);
      BEGIN
        PERFORM public.enqueue_webhook_event(v_uid, 'export.completed',
          jsonb_build_object('objectId', v_ids[1], 'title', v_title, 'format', p_format));
      EXCEPTION WHEN others THEN
        RAISE WARNING 'record_export: webhook enqueue failed: %', SQLERRM;
      END;
    END IF;
  ELSE
    PERFORM public.pks_audit_row(v_uid, v_uid, 'export_run', 'export_job', NULL,
      jsonb_build_object('format', p_format, 'objectCount', v_count));
    IF p_format <> 'pdf' THEN
      PERFORM public.pks_notify(v_uid, 'export_completed', 'Bundle export completed',
        v_count || ' objects exported as ' || v_label, NULL);
      BEGIN
        PERFORM public.enqueue_webhook_event(v_uid, 'export.completed',
          jsonb_build_object('count', v_count, 'format', p_format)
            || CASE WHEN v_count <= 500 THEN jsonb_build_object('objectIds', to_jsonb(v_ids)) ELSE '{}'::jsonb END);
      EXCEPTION WHEN others THEN
        RAISE WARNING 'record_export: webhook enqueue failed: %', SQLERRM;
      END;
    END IF;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_export(uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_export(uuid[], text) TO authenticated;
