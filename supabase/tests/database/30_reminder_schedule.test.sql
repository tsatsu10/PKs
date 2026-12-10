BEGIN;
SELECT plan(1);

-- cron.job only exists where pg_cron is installed, so read it dynamically
CREATE FUNCTION pg_temp.reminder_job() RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text;
BEGIN
  EXECUTE $q$SELECT schedule || ' ' || command FROM cron.job WHERE jobname = 'pks-send-reminders'$q$ INTO r;
  RETURN r;
END
$f$;

SELECT CASE
  WHEN to_regnamespace('cron') IS NULL THEN skip('pg_cron not available locally', 1)
  ELSE is(pg_temp.reminder_job(), '* * * * * SELECT public.send_due_reminders();', 'reminders are scheduled every minute')
END;

SELECT * FROM finish();
ROLLBACK;
