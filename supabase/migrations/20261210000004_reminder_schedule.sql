-- Every-minute reminder sender. Dynamic EXECUTE keeps this compiling where the cron schema does not exist.
DO $$
DECLARE
  has_job boolean;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
    -- cron.schedule upserts by jobname; unschedule first only if present
    EXECUTE $q$SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'pks-send-reminders')$q$ INTO has_job;
    IF has_job THEN
      EXECUTE $q$SELECT cron.unschedule('pks-send-reminders')$q$;
    END IF;
    EXECUTE $q$SELECT cron.schedule('pks-send-reminders', '* * * * *', 'SELECT public.send_due_reminders();')$q$;
  ELSE
    RAISE NOTICE 'pg_cron not available; reminders not scheduled';
  END IF;
END
$$;
