BEGIN;
SELECT plan(1);

-- cron.job only exists where pg_cron is installed, so read it dynamically
CREATE FUNCTION pg_temp.purge_job() RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text;
BEGIN
  EXECUTE $q$SELECT schedule || ' ' || command FROM cron.job WHERE jobname = 'pks-purge-trash'$q$ INTO r;
  RETURN r;
END
$f$;

SELECT CASE
  WHEN to_regnamespace('cron') IS NULL THEN skip('pg_cron not available locally', 1)
  ELSE is(pg_temp.purge_job(), '0 3 * * * SELECT public.purge_trash();', 'daily purge is scheduled')
END;

SELECT * FROM finish();
ROLLBACK;
