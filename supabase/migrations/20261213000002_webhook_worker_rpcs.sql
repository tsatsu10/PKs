-- Phase 0c part 3, task 2: RPCs for the worker (claim/finish deliveries, Storage deletions,
-- retention), the cron kick, and the user-facing "Send test". The worker calls the first five
-- with the service role; clients can only call send_test_webhook.
--
-- Attempts: events get 6, a ping 1 (CASE WHEN event = 'ping' THEN 1 ELSE 6 END, used by claim and
-- finish). A claim older than 5 minutes is stale. Delays after failed attempt n: see finish.

-- Writes the webhook_failing notification unless one exists for this integration in the last
-- 24 hours. The advisory lock makes check-then-insert safe when the worker finishes several rows
-- of one integration in parallel transactions (the second waits, then sees the first's row).
CREATE OR REPLACE FUNCTION public.pks_notify_webhook_failing(p_integration_id uuid, p_event text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_name text;
BEGIN
  -- A failure here must never abort claim/finish: it loses only the notification.
  BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('webhook_failing:' || p_integration_id));
  SELECT i.user_id, i.name INTO v_user, v_name FROM public.integrations i WHERE i.id = p_integration_id;
  IF v_user IS NULL THEN RETURN; END IF;
  IF EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.user_id = v_user AND n.type = 'webhook_failing'
      AND n.related_type = 'integration' AND n.related_id = p_integration_id
      AND n.created_at > now() - interval '24 hours'
  ) THEN
    RETURN;
  END IF;
  INSERT INTO public.notifications (user_id, type, title, body, related_type, related_id)
  SELECT v_user, 'webhook_failing', 'Webhook failing',
         chr(8220) || left(v_name, 60) || chr(8221) || ' could not receive ' || p_event || ' after 6 attempts.',
         'integration', p_integration_id
  WHERE EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_user);
  EXCEPTION WHEN others THEN
    RAISE WARNING 'pks_notify_webhook_failing: %', SQLERRM;
  END;
END;
$$;
REVOKE ALL ON FUNCTION public.pks_notify_webhook_failing(uuid, text) FROM PUBLIC, anon, authenticated, service_role;

-- Three separate statements, in order, so each sees the previous one's changes.
CREATE OR REPLACE FUNCTION public.claim_webhook_deliveries(p_limit int DEFAULT 50)
RETURNS TABLE (id uuid, event text, payload jsonb, attempts int, url text, secret text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_n int;
BEGIN
  -- 1. Cancel rows whose webhook was turned off, is no longer a webhook, has no url, or (for
  --    events other than ping) no longer subscribes. Same events rule as enqueue_webhook_event (pks_webhook_accepts).
  UPDATE public.webhook_deliveries d
  SET status = 'cancelled',
      last_error = CASE
        WHEN (i.type = 'webhook' AND i.enabled AND jsonb_typeof(COALESCE(i.config, '{}'::jsonb)->'url') = 'string'
                  AND COALESCE(i.config, '{}'::jsonb)->>'url' <> '') IS NOT TRUE
          THEN 'Webhook turned off'
        ELSE 'No longer subscribed'
      END
  FROM public.integrations i
  WHERE i.id = d.integration_id
    AND (d.status = 'pending'
         OR (d.status = 'delivering' AND COALESCE(d.claimed_at, d.created_at) < now() - interval '5 minutes'))
    AND (
      (i.type = 'webhook' AND i.enabled AND jsonb_typeof(COALESCE(i.config, '{}'::jsonb)->'url') = 'string'
           AND COALESCE(i.config, '{}'::jsonb)->>'url' <> '') IS NOT TRUE
      OR (d.event <> 'ping' AND NOT public.pks_webhook_accepts(COALESCE(i.config, '{}'::jsonb), d.event))
    );

  -- 2. Stale claims already on their last attempt: the worker died, give up.
  WITH f AS (
    UPDATE public.webhook_deliveries d
    SET status = 'failed', last_error = 'Worker stopped before finishing'
    WHERE d.status = 'delivering'
      AND COALESCE(d.claimed_at, d.created_at) < now() - interval '5 minutes'
      AND d.attempts >= CASE WHEN d.event = 'ping' THEN 1 ELSE 6 END
    RETURNING d.integration_id, d.event
  )
  SELECT count(public.pks_notify_webhook_failing(f.integration_id, f.event)) INTO v_n
  FROM f
  WHERE f.event <> 'ping';

  -- 3. Claim due rows (pending and due, or stale): pings first, then oldest first.
  RETURN QUERY
  WITH c AS (
    SELECT d.id
    FROM public.webhook_deliveries d
    WHERE (d.status = 'pending' AND d.next_attempt_at <= now())
       OR (d.status = 'delivering' AND COALESCE(d.claimed_at, d.created_at) < now() - interval '5 minutes')
    ORDER BY (d.event = 'ping') DESC, d.next_attempt_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ), u AS (
    UPDATE public.webhook_deliveries d
    SET status = 'delivering', claimed_at = now(), attempts = d.attempts + 1
    FROM c
    WHERE d.id = c.id
    RETURNING d.id, d.event, d.payload, d.attempts, d.integration_id
  )
  SELECT u.id, u.event, u.payload, u.attempts, i.config->>'url', i.webhook_secret
  FROM u JOIN public.integrations i ON i.id = u.integration_id
  ORDER BY u.id;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_webhook_deliveries(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_webhook_deliveries(int) TO service_role;

-- Acts only on the attempt it names: a late report from a worker that was already replaced
-- (stale reclaim) changes nothing. Returns the new status, or the current one when ignored.
CREATE OR REPLACE FUNCTION public.finish_webhook_delivery(p_id uuid, p_attempt int, p_http_status int, p_error text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r       public.webhook_deliveries%ROWTYPE;
  v_max   int;
  v_error text;
  v_status text;
BEGIN
  SELECT * INTO r FROM public.webhook_deliveries d WHERE d.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.status <> 'delivering' OR r.attempts IS DISTINCT FROM p_attempt THEN RETURN r.status; END IF;

  IF p_error IS NULL AND p_http_status BETWEEN 200 AND 299 THEN
    UPDATE public.webhook_deliveries
    SET status = 'delivered', delivered_at = now(), last_status = p_http_status, last_error = NULL
    WHERE id = p_id;
    RETURN 'delivered';
  END IF;

  v_error := left(COALESCE(p_error, 'HTTP ' || COALESCE(p_http_status::text, 'unknown')), 500);
  v_max := CASE WHEN r.event = 'ping' THEN 1 ELSE 6 END;
  IF r.attempts >= v_max THEN
    v_status := 'failed';
    UPDATE public.webhook_deliveries
    SET status = 'failed', last_status = p_http_status, last_error = v_error
    WHERE id = p_id;
    IF r.event <> 'ping' THEN
      PERFORM public.pks_notify_webhook_failing(r.integration_id, r.event);
    END IF;
  ELSE
    v_status := 'pending';
    UPDATE public.webhook_deliveries
    SET status = 'pending', last_status = p_http_status, last_error = v_error,
        next_attempt_at = now() + CASE r.attempts
          WHEN 1 THEN interval '1 minute'
          WHEN 2 THEN interval '5 minutes'
          WHEN 3 THEN interval '30 minutes'
          WHEN 4 THEN interval '2 hours'
          ELSE interval '12 hours'
        END
    WHERE id = p_id;
  END IF;
  RETURN v_status;
END;
$$;
REVOKE ALL ON FUNCTION public.finish_webhook_delivery(uuid, int, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_webhook_delivery(uuid, int, int, text) TO service_role;

-- Storage deletions: rows whose path leaves the owner's folder are parked (attempts = 10) so the
-- worker never removes someone else's file.
CREATE OR REPLACE FUNCTION public.list_storage_deletions(p_limit int DEFAULT 100)
RETURNS TABLE (id uuid, bucket text, path text, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  UPDATE public.storage_deletions s
  SET attempts = 10, last_error = 'Path outside the owner folder'
  WHERE s.attempts < 10
    AND left(s.path, length(s.user_id::text) + 1) <> s.user_id::text || '/';

  RETURN QUERY
  SELECT s.id, s.bucket, s.path, s.user_id
  FROM public.storage_deletions s
  WHERE s.attempts < 10
  ORDER BY s.enqueued_at, s.id
  LIMIT p_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.list_storage_deletions(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_storage_deletions(int) TO service_role;

CREATE OR REPLACE FUNCTION public.finish_storage_deletion(p_id uuid, p_error text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_error IS NULL THEN
    DELETE FROM public.storage_deletions WHERE id = p_id;
  ELSE
    UPDATE public.storage_deletions SET attempts = attempts + 1, last_error = left(p_error, 500) WHERE id = p_id;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.finish_storage_deletion(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_storage_deletion(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.prune_webhook_deliveries()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n int;
BEGIN
  DELETE FROM public.webhook_deliveries WHERE status = 'delivered' AND delivered_at < now() - interval '30 days';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.prune_webhook_deliveries() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_webhook_deliveries() TO service_role;

-- Called by pg_cron (as postgres) and by send_test_webhook. Wakes the worker edge function when
-- there is work. net and vault are reached only through EXECUTE so this compiles on clusters that
-- have neither. Returns idle | unavailable | unconfigured | queued | error; never raises (except
-- for an unknown task) so it can't fail a caller's transaction.
CREATE OR REPLACE FUNCTION public.pks_kick_worker(p_task text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_work   boolean;
  v_url    text;
  v_secret text;
BEGIN
  IF p_task = 'webhooks' THEN
    v_work := EXISTS (
      SELECT 1 FROM public.webhook_deliveries d
      WHERE (d.status = 'pending' AND d.next_attempt_at <= now())
         OR (d.status = 'delivering' AND COALESCE(d.claimed_at, d.created_at) < now() - interval '5 minutes'));
  ELSIF p_task = 'storage' THEN
    v_work := EXISTS (SELECT 1 FROM public.storage_deletions s WHERE s.attempts < 10);
  ELSE
    RAISE EXCEPTION 'Unknown worker task' USING ERRCODE = '22023';
  END IF;
  IF NOT v_work THEN RETURN 'idle'; END IF;
  IF to_regnamespace('net') IS NULL THEN RETURN 'unavailable'; END IF;

  BEGIN
    IF to_regnamespace('vault') IS NULL THEN RETURN 'unconfigured'; END IF;
    EXECUTE $q$SELECT
        max(decrypted_secret) FILTER (WHERE name = 'pks_worker_url'),
        max(decrypted_secret) FILTER (WHERE name = 'pks_worker_secret')
      FROM vault.decrypted_secrets WHERE name IN ('pks_worker_url', 'pks_worker_secret')$q$
      INTO v_url, v_secret;
    IF COALESCE(v_url, '') = '' OR COALESCE(v_secret, '') = '' THEN RETURN 'unconfigured'; END IF;
    EXECUTE 'SELECT net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 60000)'
      USING v_url || '?task=' || p_task,
            jsonb_build_object('Content-Type', 'application/json', 'x-pks-worker-secret', v_secret),
            '{}'::jsonb;
    RETURN 'queued';
  EXCEPTION WHEN others THEN
    RAISE WARNING 'pks_kick_worker(%): %', p_task, SQLERRM;
    RETURN 'error';
  END;
END;
$$;
REVOKE ALL ON FUNCTION public.pks_kick_worker(text) FROM PUBLIC, anon, authenticated, service_role;

-- "Send test": one ping row for the caller's own enabled webhook, then wake the worker so it goes
-- out within seconds (the every-minute job picks it up anyway if the kick can't run).
CREATE OR REPLACE FUNCTION public.send_test_webhook(p_integration_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_enabled boolean;
  v_rl      jsonb;
  v_id      uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT i.enabled INTO v_enabled
  FROM public.integrations i
  WHERE i.id = p_integration_id AND i.user_id = v_uid AND i.type = 'webhook';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Webhook not found' USING ERRCODE = '42501';
  END IF;
  IF NOT v_enabled THEN
    RAISE EXCEPTION 'Turn this webhook on to send a test.' USING ERRCODE = '22023';
  END IF;

  v_rl := public.consume_usage(v_uid, 'send_test_webhook', 10, 60);
  IF (v_rl->>'limited')::boolean THEN
    RAISE EXCEPTION 'Too many tests. Try again in a minute.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.webhook_deliveries (user_id, integration_id, event, payload)
  VALUES (v_uid, p_integration_id, 'ping',
          jsonb_build_object('integrationId', p_integration_id, 'message', 'This is a test event from PKS.'))
  RETURNING id INTO v_id;

  BEGIN
    PERFORM public.pks_kick_worker('webhooks');
  EXCEPTION WHEN others THEN
    RAISE WARNING 'send_test_webhook: kick failed: %', SQLERRM;
  END;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.send_test_webhook(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_test_webhook(uuid) TO authenticated;
