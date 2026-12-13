BEGIN;
SELECT plan(2);

-- cron.job only exists where pg_cron is installed, so read it dynamically
CREATE FUNCTION pg_temp.job(p_name text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text;
BEGIN
  EXECUTE $q$SELECT schedule || ' ' || command FROM cron.job WHERE jobname = $1$q$ INTO r USING p_name;
  RETURN r;
END
$f$;

SELECT CASE
  WHEN to_regnamespace('cron') IS NULL THEN skip('pg_cron not available locally', 1)
  ELSE is(pg_temp.job('pks-worker-webhooks'), '* * * * * SELECT public.pks_kick_worker(''webhooks'');', 'webhook worker runs every minute')
END;

SELECT CASE
  WHEN to_regnamespace('cron') IS NULL THEN skip('pg_cron not available locally', 1)
  ELSE is(pg_temp.job('pks-worker-daily'), '30 3 * * * SELECT public.prune_webhook_deliveries(); SELECT public.pks_kick_worker(''storage'');', 'daily retention and storage run is scheduled')
END;

SELECT * FROM finish();
ROLLBACK;
