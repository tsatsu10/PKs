BEGIN;
SELECT plan(2);

-- cron.job only exists where pg_cron is installed, so read it dynamically
CREATE FUNCTION pg_temp.reminder_job(p_name text DEFAULT 'pks-send-reminders') RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text;
BEGIN
  EXECUTE $q$SELECT schedule || ' ' || command FROM cron.job WHERE jobname = $1$q$ INTO r USING p_name;
  RETURN r;
END
$f$;

SELECT CASE
  WHEN to_regnamespace('cron') IS NULL THEN skip('pg_cron not available locally', 1)
  ELSE is(pg_temp.reminder_job(), '* * * * * SELECT public.send_due_reminders();', 'reminders are scheduled every minute')
END;

SELECT CASE
  WHEN to_regnamespace('cron') IS NULL THEN skip('pg_cron not available locally', 1)
  ELSE is(pg_temp.reminder_job('pks-cron-history-cleanup'),
    '15 3 * * * DELETE FROM cron.job_run_details WHERE end_time < now() - interval ''7 days'';',
    'cron run history is pruned daily')
END;

SELECT * FROM finish();
ROLLBACK;
