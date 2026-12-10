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
    END IF;
  ELSE
    PERFORM public.pks_audit_row(v_uid, v_uid, 'export_run', 'export_job', NULL,
      jsonb_build_object('format', p_format, 'objectCount', v_count));
    IF p_format <> 'pdf' THEN
      PERFORM public.pks_notify(v_uid, 'export_completed', 'Bundle export completed',
        v_count || ' objects exported as ' || v_label, NULL);
    END IF;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_export(uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_export(uuid[], text) TO authenticated;
