-- pg_net (HTTP from the database) and the worker schedules. Dynamic EXECUTE keeps this compiling where the cron schema does not exist.
DO $$
DECLARE
  has_job boolean;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
  ELSE
    RAISE NOTICE 'pg_net not available; worker kicks will not be sent';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
    -- cron.schedule upserts by jobname; unschedule first only if present
    EXECUTE $q$SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'pks-worker-webhooks')$q$ INTO has_job;
    IF has_job THEN
      EXECUTE $q$SELECT cron.unschedule('pks-worker-webhooks')$q$;
    END IF;
    EXECUTE $q$SELECT cron.schedule('pks-worker-webhooks', '* * * * *', 'SELECT public.pks_kick_worker(''webhooks'');')$q$;

    EXECUTE $q$SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'pks-worker-daily')$q$ INTO has_job;
    IF has_job THEN
      EXECUTE $q$SELECT cron.unschedule('pks-worker-daily')$q$;
    END IF;
    EXECUTE $q$SELECT cron.schedule('pks-worker-daily', '30 3 * * *', 'SELECT public.prune_webhook_deliveries(); SELECT public.pks_kick_worker(''storage'');')$q$;
  ELSE
    RAISE NOTICE 'pg_cron not available; worker not scheduled';
  END IF;
END
$$;
