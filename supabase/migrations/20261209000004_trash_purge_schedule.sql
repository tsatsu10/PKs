-- Daily Trash purge: hard-deletes rows soft-deleted more than 30 days ago.
-- Dynamic EXECUTE keeps this compiling where the cron schema does not exist.
DO $$
DECLARE
  has_job boolean;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
    -- cron.schedule upserts by jobname; unschedule first only if present
    EXECUTE $q$SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'pks-purge-trash')$q$ INTO has_job;
    IF has_job THEN
      EXECUTE $q$SELECT cron.unschedule('pks-purge-trash')$q$;
    END IF;
    EXECUTE $q$SELECT cron.schedule('pks-purge-trash', '0 3 * * *', 'SELECT public.purge_trash();')$q$;
  ELSE
    RAISE NOTICE 'pg_cron not available; purge not scheduled';
  END IF;
END
$$;
