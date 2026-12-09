-- Phase 0c part 1: SQL readers use deleted_at instead of is_deleted.
-- Behaviour is identical: deleted_at IS NULL <=> NOT is_deleted (kept in sync by sync_trash_columns).

CREATE OR REPLACE FUNCTION public.can_edit_object(obj_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  SELECT EXISTS (

    SELECT 1 FROM public.knowledge_objects ko

    WHERE ko.id = obj_id

      AND (

        ko.user_id = auth.uid()

        OR (ko.deleted_at IS NULL AND EXISTS (

          SELECT 1 FROM public.share_permissions sp

          WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

            AND sp.role = 'editor'

        ))

      )

  );

$function$;

CREATE OR REPLACE FUNCTION public.can_read_object(obj_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  SELECT EXISTS (

    SELECT 1 FROM public.knowledge_objects ko

    WHERE ko.id = obj_id

      AND (

        ko.user_id = auth.uid()

        OR (ko.deleted_at IS NULL AND EXISTS (

          SELECT 1 FROM public.share_permissions sp

          WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

        ))

      )

  );

$function$;

CREATE OR REPLACE FUNCTION public.count_knowledge_objects(search_query text DEFAULT NULL::text, type_filter text DEFAULT NULL::text, domain_id_f uuid DEFAULT NULL::uuid, tag_id_f uuid DEFAULT NULL::uuid, date_from_f timestamp with time zone DEFAULT NULL::timestamp with time zone, date_to_f timestamp with time zone DEFAULT NULL::timestamp with time zone, status_filter text DEFAULT NULL::text, due_from_f timestamp with time zone DEFAULT NULL::timestamp with time zone, due_to_f timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  SELECT count(*)::bigint

  FROM public.knowledge_objects ko

  WHERE (ko.user_id = auth.uid() OR EXISTS (

    SELECT 1 FROM public.share_permissions sp

    WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

  ))

    AND ko.deleted_at IS NULL

    AND (

      search_query IS NULL OR search_query = ''

      OR ko.fts @@ plainto_tsquery('english', search_query)

      OR EXISTS (

        SELECT 1 FROM public.knowledge_object_tags kot

        JOIN public.tags t ON t.id = kot.tag_id

        WHERE kot.knowledge_object_id = ko.id

          AND to_tsvector('english', coalesce(t.name, '')) @@ plainto_tsquery('english', search_query)

      )

      OR EXISTS (

        SELECT 1 FROM public.knowledge_object_files kof

        JOIN public.files f ON f.id = kof.file_id

        WHERE kof.knowledge_object_id = ko.id

          AND f.extracted_text IS NOT NULL

          AND trim(f.extracted_text) <> ''

          AND to_tsvector('english', left(f.extracted_text, 100000)) @@ plainto_tsquery('english', search_query)

      )

    )

    AND (type_filter IS NULL OR type_filter = '' OR ko.type::text = type_filter)

    AND (status_filter IS NULL OR status_filter = '' OR ko.status = status_filter)

    AND (domain_id_f IS NULL OR EXISTS (

      SELECT 1 FROM public.knowledge_object_domains kod

      WHERE kod.knowledge_object_id = ko.id AND kod.domain_id = domain_id_f

    ))

    AND (tag_id_f IS NULL OR EXISTS (

      SELECT 1 FROM public.knowledge_object_tags kot

      WHERE kot.knowledge_object_id = ko.id AND kot.tag_id = tag_id_f

    ))

    AND (date_from_f IS NULL OR ko.updated_at >= date_from_f)

    AND (date_to_f IS NULL OR ko.updated_at <= date_to_f)

    AND (due_from_f IS NULL OR ko.due_at >= due_from_f)

    AND (due_to_f IS NULL OR ko.due_at <= due_to_f);

$function$;

CREATE OR REPLACE FUNCTION public.delete_object_permanently(p_object_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

DECLARE

  v_orphans jsonb;

BEGIN

  IF NOT EXISTS (

    SELECT 1 FROM public.knowledge_objects

    WHERE id = p_object_id AND user_id = auth.uid() AND deleted_at IS NOT NULL

  ) THEN

    RAISE EXCEPTION 'Only objects you own that are in Trash can be permanently deleted'

      USING ERRCODE = '42501';

  END IF;



  WITH orphan AS (

    SELECT f.id, f.filename, f.storage_key

    FROM public.files f

    JOIN public.knowledge_object_files kof ON kof.file_id = f.id AND kof.knowledge_object_id = p_object_id

    WHERE f.user_id = auth.uid()

      AND NOT EXISTS (

        SELECT 1 FROM public.knowledge_object_files other

        WHERE other.file_id = f.id AND other.knowledge_object_id <> p_object_id

      )

  ), deleted AS (

    DELETE FROM public.files f USING orphan o WHERE f.id = o.id

    RETURNING o.id, o.filename, o.storage_key

  )

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'filename', filename, 'storage_key', storage_key)), '[]'::jsonb)

  INTO v_orphans FROM deleted;



  DELETE FROM public.knowledge_objects WHERE id = p_object_id;

  RETURN v_orphans;

END;

$function$;

CREATE OR REPLACE FUNCTION public.get_dashboard_activity()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$

  WITH today AS MATERIALIZED (

    SELECT public.user_day_start() AS ts

  ),

  days AS (

    SELECT generate_series(6, 0, -1) AS day_offset

  ),

  day_bounds AS (

    SELECT

      d.day_offset,

      t.ts - (d.day_offset || ' days')::interval AS day_start,

      t.ts - (d.day_offset || ' days')::interval + interval '1 day' AS day_end

    FROM days d, today t

  ),

  owned AS (

    SELECT id, created_at, updated_at

    FROM public.knowledge_objects

    WHERE user_id = auth.uid() AND deleted_at IS NULL

  ),

  capture_series AS (

    SELECT

      db.day_offset,

      count(o.id)::int AS cnt

    FROM day_bounds db

    LEFT JOIN owned o ON o.created_at >= db.day_start AND o.created_at < db.day_end

    GROUP BY db.day_offset

    ORDER BY db.day_offset

  ),

  tend_series AS (

    SELECT

      db.day_offset,

      count(o.id)::int AS cnt

    FROM day_bounds db

    LEFT JOIN owned o ON o.updated_at >= db.day_start AND o.updated_at < db.day_end

    GROUP BY db.day_offset

    ORDER BY db.day_offset

  ),

  trending_tags AS (

    SELECT t.id, t.name, count(*)::int AS cnt

    FROM public.knowledge_object_tags kot

    JOIN public.tags t ON t.id = kot.tag_id

    JOIN public.knowledge_objects ko ON ko.id = kot.knowledge_object_id

    WHERE ko.user_id = auth.uid()

      AND ko.deleted_at IS NULL

      AND ko.updated_at >= now() - interval '7 days'

    GROUP BY t.id, t.name

    ORDER BY cnt DESC

    LIMIT 6

  ),

  recent_links AS (

    SELECT

      le.id,

      le.from_object_id,

      le.to_object_id,

      le.relationship_type,

      le.created_at,

      ko_from.title AS from_title,

      ko_from.type AS from_type,

      ko_to.title AS to_title,

      ko_to.type AS to_type

    FROM public.link_edges le

    JOIN public.knowledge_objects ko_from ON ko_from.id = le.from_object_id AND ko_from.deleted_at IS NULL

    JOIN public.knowledge_objects ko_to ON ko_to.id = le.to_object_id AND ko_to.deleted_at IS NULL

    WHERE (

      ko_from.user_id = auth.uid()

      OR ko_to.user_id = auth.uid()

      OR EXISTS (

        SELECT 1 FROM public.share_permissions sp

        WHERE sp.shared_with_user_id = auth.uid()

          AND sp.knowledge_object_id IN (le.from_object_id, le.to_object_id)

      )

    )

    ORDER BY le.created_at DESC

    LIMIT 5

  )

  SELECT jsonb_build_object(

    'capture_7d', (SELECT coalesce(jsonb_agg(cnt ORDER BY day_offset), '[]'::jsonb) FROM capture_series),

    'tend_7d', (SELECT coalesce(jsonb_agg(cnt ORDER BY day_offset), '[]'::jsonb) FROM tend_series),

    'trending_tags', (

      SELECT coalesce(

        jsonb_agg(jsonb_build_object('id', id, 'name', name, 'count', cnt)),

        '[]'::jsonb

      )

      FROM trending_tags

    ),

    'recent_links', (

      SELECT coalesce(

        jsonb_agg(

          jsonb_build_object(

            'id', id,

            'from_object_id', from_object_id,

            'to_object_id', to_object_id,

            'relationship_type', relationship_type,

            'created_at', created_at,

            'from_title', from_title,

            'from_type', from_type,

            'to_title', to_title,

            'to_type', to_type

          )

        ),

        '[]'::jsonb

      )

      FROM recent_links

    )

  );

$function$;

CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  WITH base AS (

    SELECT ko.id, ko.type, ko.status, ko.updated_at, ko.created_at, ko.due_at

    FROM public.knowledge_objects ko

    WHERE (ko.user_id = auth.uid() OR EXISTS (

      SELECT 1 FROM public.share_permissions sp

      WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

    ))

      AND ko.deleted_at IS NULL

  ),

  owned_today AS (

    SELECT ko.id, ko.status, ko.updated_at, ko.created_at

    FROM public.knowledge_objects ko

    WHERE ko.user_id = auth.uid()

      AND ko.deleted_at IS NULL

  ),

  day_start AS MATERIALIZED (

    SELECT public.user_day_start() AS ts

  ),

  totals AS (

    SELECT

      (SELECT count(*) FROM base) AS total,

      (SELECT count(*) FROM base WHERE updated_at >= (now() - interval '7 days')) AS updated_last_7_days,

      (SELECT count(*) FROM public.knowledge_objects ko

       WHERE (ko.user_id = auth.uid() OR EXISTS (

         SELECT 1 FROM public.share_permissions sp

         WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

       ))

         AND ko.deleted_at IS NULL

         AND ko.due_at IS NOT NULL

         AND ko.due_at >= now()

         AND ko.due_at <= now() + interval '7 days') AS due_next_7_days,

      (SELECT count(*) FROM owned_today WHERE created_at >= (SELECT ts FROM day_start)) AS capture_today,

      (SELECT count(*) FROM owned_today WHERE updated_at >= (SELECT ts FROM day_start)) AS tend_today,

      (SELECT count(*) FROM owned_today

       WHERE status = 'archived' AND updated_at >= (SELECT ts FROM day_start)) AS close_today

  ),

  by_type AS (

    SELECT jsonb_object_agg(coalesce(type::text, 'unknown'), cnt) AS data

    FROM (

      SELECT type, count(*)::int AS cnt

      FROM base

      GROUP BY type

    ) t

  ),

  by_status AS (

    SELECT jsonb_object_agg(coalesce(status, 'active'), cnt) AS data

    FROM (

      SELECT coalesce(status, 'active') AS status, count(*)::int AS cnt

      FROM base

      GROUP BY coalesce(status, 'active')

    ) s

  )

  SELECT jsonb_build_object(

    'total', (SELECT total FROM totals),

    'updated_last_7_days', (SELECT updated_last_7_days FROM totals),

    'due_next_7_days', (SELECT due_next_7_days FROM totals),

    'by_type', coalesce((SELECT data FROM by_type), '{}'::jsonb),

    'by_status', coalesce((SELECT data FROM by_status), '{}'::jsonb),

    'pulse', jsonb_build_object(

      'capture_today', (SELECT capture_today FROM totals),

      'tend_today', (SELECT tend_today FROM totals),

      'close_today', (SELECT close_today FROM totals)

    )

  );

$function$;

CREATE OR REPLACE FUNCTION public.get_object_links_batch(p_object_ids uuid[], p_limit_per integer DEFAULT 3)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$

  WITH ids AS (

    SELECT unnest(coalesce(p_object_ids, ARRAY[]::uuid[])) AS object_id

  ),

  neighbors AS (

    SELECT

      i.object_id AS source_id,

      CASE

        WHEN le.from_object_id = i.object_id THEN le.to_object_id

        ELSE le.from_object_id

      END AS linked_id,

      le.relationship_type,

      le.created_at

    FROM ids i

    JOIN public.link_edges le

      ON le.from_object_id = i.object_id OR le.to_object_id = i.object_id

    JOIN public.knowledge_objects nko ON nko.id = CASE

        WHEN le.from_object_id = i.object_id THEN le.to_object_id

        ELSE le.from_object_id

      END AND nko.deleted_at IS NULL

  ),

  ranked AS (

    SELECT

      n.*,

      row_number() OVER (PARTITION BY n.source_id ORDER BY n.created_at DESC) AS rn,

      count(*) OVER (PARTITION BY n.source_id) AS total_count

    FROM neighbors n

    WHERE n.linked_id IS NOT NULL

  ),

  limited AS (

    SELECT r.*

    FROM ranked r

    WHERE r.rn <= greatest(1, least(coalesce(p_limit_per, 3), 10))

  )

  SELECT coalesce(

    jsonb_object_agg(

      l.source_id::text,

      jsonb_build_object(

        'links', l.links,

        'total', l.total_count

      )

    ),

    '{}'::jsonb

  )

  FROM (

    SELECT

      l.source_id,

      max(l.total_count)::int AS total_count,

      jsonb_agg(

        jsonb_build_object(

          'id', ko.id,

          'title', ko.title,

          'type', ko.type,

          'relationship_type', l.relationship_type

        )

        ORDER BY l.created_at DESC

      ) AS links

    FROM limited l

    JOIN public.knowledge_objects ko ON ko.id = l.linked_id AND ko.deleted_at IS NULL

    GROUP BY l.source_id

  ) l;

$function$;

CREATE OR REPLACE FUNCTION public.save_prompt_output_as_object(p_run_id uuid, p_title text, p_content text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

DECLARE

  v_uid uuid := auth.uid();

  v_run public.prompt_runs;

  v_new uuid;

BEGIN

  SELECT * INTO v_run FROM public.prompt_runs WHERE id = p_run_id AND user_id = v_uid FOR UPDATE;

  IF NOT FOUND THEN

    RAISE EXCEPTION 'Run not found' USING ERRCODE = '42501';

  END IF;

  IF v_run.saved_object_id IS NOT NULL

     AND EXISTS (SELECT 1 FROM public.knowledge_objects WHERE id = v_run.saved_object_id AND deleted_at IS NULL) THEN

    RETURN v_run.saved_object_id;

  END IF;



  INSERT INTO public.knowledge_objects (user_id, type, title, content)

  VALUES (v_uid, 'prompt', left(coalesce(nullif(trim(p_title), ''), 'Prompt output'), 500), nullif(trim(p_content), ''))

  RETURNING id INTO v_new;



  IF public.can_edit_object(v_run.knowledge_object_id) THEN

    INSERT INTO public.link_edges (from_object_id, to_object_id, relationship_type)

    VALUES (v_run.knowledge_object_id, v_new, 'references')

    ON CONFLICT DO NOTHING;

  END IF;



  UPDATE public.prompt_runs SET saved_object_id = v_new WHERE id = p_run_id;

  RETURN v_new;

END;

$function$;

CREATE OR REPLACE FUNCTION public.search_knowledge_objects(search_query text DEFAULT NULL::text, type_filter text DEFAULT NULL::text, domain_id_f uuid DEFAULT NULL::uuid, tag_id_f uuid DEFAULT NULL::uuid, date_from_f timestamp with time zone DEFAULT NULL::timestamp with time zone, date_to_f timestamp with time zone DEFAULT NULL::timestamp with time zone, status_filter text DEFAULT NULL::text, due_from_f timestamp with time zone DEFAULT NULL::timestamp with time zone, due_to_f timestamp with time zone DEFAULT NULL::timestamp with time zone, limit_n integer DEFAULT 50, offset_n integer DEFAULT 0)
 RETURNS SETOF knowledge_objects
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  SELECT ko.*

  FROM public.knowledge_objects ko

  WHERE (ko.user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.share_permissions sp WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()))

    AND ko.deleted_at IS NULL

    AND (

      search_query IS NULL OR search_query = ''

      OR ko.fts @@ plainto_tsquery('english', search_query)

      OR EXISTS (

        SELECT 1 FROM public.knowledge_object_tags kot

        JOIN public.tags t ON t.id = kot.tag_id

        WHERE kot.knowledge_object_id = ko.id

          AND to_tsvector('english', coalesce(t.name, '')) @@ plainto_tsquery('english', search_query)

      )

      OR EXISTS (

        SELECT 1 FROM public.knowledge_object_files kof

        JOIN public.files f ON f.id = kof.file_id

        WHERE kof.knowledge_object_id = ko.id

          AND f.extracted_text IS NOT NULL

          AND trim(f.extracted_text) <> ''

          AND to_tsvector('english', left(f.extracted_text, 100000)) @@ plainto_tsquery('english', search_query)

      )

    )

    AND (type_filter IS NULL OR type_filter = '' OR ko.type::text = type_filter)

    AND (status_filter IS NULL OR status_filter = '' OR ko.status = status_filter)

    AND (domain_id_f IS NULL OR EXISTS (

      SELECT 1 FROM public.knowledge_object_domains kod

      WHERE kod.knowledge_object_id = ko.id AND kod.domain_id = domain_id_f

    ))

    AND (tag_id_f IS NULL OR EXISTS (

      SELECT 1 FROM public.knowledge_object_tags kot

      WHERE kot.knowledge_object_id = ko.id AND kot.tag_id = tag_id_f

    ))

    AND (date_from_f IS NULL OR ko.updated_at >= date_from_f)

    AND (date_to_f IS NULL OR ko.updated_at <= date_to_f)

    AND (due_from_f IS NULL OR ko.due_at >= due_from_f)

    AND (due_to_f IS NULL OR ko.due_at <= due_to_f)

  ORDER BY ko.is_pinned DESC, ko.updated_at DESC

  LIMIT greatest(1, least(limit_n, 100))

  OFFSET greatest(0, offset_n);

$function$;

CREATE OR REPLACE FUNCTION public.search_knowledge_objects_with_snippets(search_query text DEFAULT NULL::text, type_filter text DEFAULT NULL::text, domain_id_f uuid DEFAULT NULL::uuid, tag_id_f uuid DEFAULT NULL::uuid, date_from_f timestamp with time zone DEFAULT NULL::timestamp with time zone, date_to_f timestamp with time zone DEFAULT NULL::timestamp with time zone, status_filter text DEFAULT NULL::text, due_from_f timestamp with time zone DEFAULT NULL::timestamp with time zone, due_to_f timestamp with time zone DEFAULT NULL::timestamp with time zone, limit_n integer DEFAULT 50, offset_n integer DEFAULT 0)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  WITH base AS (

    SELECT ko.*

    FROM public.knowledge_objects ko

    WHERE (ko.user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.share_permissions sp WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()))

      AND ko.deleted_at IS NULL

      AND (

        search_query IS NULL OR search_query = ''

        OR ko.fts @@ plainto_tsquery('english', search_query)

        OR EXISTS (

          SELECT 1 FROM public.knowledge_object_tags kot

          JOIN public.tags t ON t.id = kot.tag_id

          WHERE kot.knowledge_object_id = ko.id

            AND to_tsvector('english', coalesce(t.name, '')) @@ plainto_tsquery('english', search_query)

        )

        OR EXISTS (

          SELECT 1 FROM public.knowledge_object_files kof

          JOIN public.files f ON f.id = kof.file_id

          WHERE kof.knowledge_object_id = ko.id

            AND f.extracted_text IS NOT NULL

            AND trim(f.extracted_text) <> ''

            AND to_tsvector('english', left(f.extracted_text, 100000)) @@ plainto_tsquery('english', search_query)

        )

      )

      AND (type_filter IS NULL OR type_filter = '' OR ko.type::text = type_filter)

      AND (status_filter IS NULL OR status_filter = '' OR ko.status = status_filter)

      AND (domain_id_f IS NULL OR EXISTS (

        SELECT 1 FROM public.knowledge_object_domains kod

        WHERE kod.knowledge_object_id = ko.id AND kod.domain_id = domain_id_f

      ))

      AND (tag_id_f IS NULL OR EXISTS (

        SELECT 1 FROM public.knowledge_object_tags kot

        WHERE kot.knowledge_object_id = ko.id AND kot.tag_id = tag_id_f

      ))

      AND (date_from_f IS NULL OR ko.updated_at >= date_from_f)

      AND (date_to_f IS NULL OR ko.updated_at <= date_to_f)

      AND (due_from_f IS NULL OR ko.due_at >= due_from_f)

      AND (due_to_f IS NULL OR ko.due_at <= due_to_f)

  ),

  limited AS (

    SELECT * FROM base

    ORDER BY is_pinned DESC, updated_at DESC

    LIMIT greatest(1, least(limit_n, 100))

    OFFSET greatest(0, offset_n)

  )

  SELECT (

    jsonb_build_object(

      'id', lim.id, 'user_id', lim.user_id, 'type', lim.type, 'title', lim.title,

      'source', lim.source, 'content', lim.content, 'summary', lim.summary,

      'key_points', lim.key_points, 'is_deleted', lim.deleted_at IS NOT NULL, 'deleted_at', lim.deleted_at,

      'current_version', lim.current_version, 'created_at', lim.created_at,

      'updated_at', lim.updated_at, 'is_pinned', lim.is_pinned,

      'status', lim.status, 'slug', lim.slug, 'cover_url', lim.cover_url,

      'due_at', lim.due_at, 'remind_at', lim.remind_at

    )

    || CASE

         WHEN search_query IS NOT NULL AND trim(search_query) <> '' THEN

           jsonb_build_object(

             'snippet',

             ts_headline(

               'english',

               coalesce(lim.title, '') || ' ' || coalesce(lim.summary, '') || ' ' || coalesce(left(lim.content, 5000), ''),

               plainto_tsquery('english', trim(search_query)),

               'MaxFragments=2, MaxWords=35, MinWords=10'

             )

           )

         ELSE jsonb_build_object('snippet', null)

       END

  )::jsonb

  FROM limited lim;

$function$;

CREATE OR REPLACE FUNCTION public.snapshot_knowledge_object(p_object_id uuid, p_fields jsonb DEFAULT NULL::jsonb, p_reason text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

DECLARE

  v_uid uuid := auth.uid();

  v_row public.knowledge_objects%ROWTYPE;

  v_bad text;

BEGIN

  IF v_uid IS NULL THEN

    RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501';

  END IF;



  IF p_reason IS NOT NULL

     AND p_reason NOT IN ('Kept from a conflict before overwrite', 'Unsaved edit kept from a conflict')

     AND p_reason !~ '^Before restoring v[0-9]{1,9}$' THEN

    RAISE EXCEPTION 'Unknown change reason' USING ERRCODE = '22023';

  END IF;

  -- Caller-supplied content is only allowed as the conflict copy of the caller's own edit.

  IF p_fields IS NOT NULL AND p_reason IS DISTINCT FROM 'Unsaved edit kept from a conflict' THEN

    RAISE EXCEPTION 'p_fields is only allowed for a kept conflict edit' USING ERRCODE = '22023';

  END IF;



  SELECT * INTO v_row FROM public.knowledge_objects WHERE id = p_object_id FOR UPDATE;

  IF NOT FOUND OR NOT (

    v_row.user_id = v_uid

    OR (v_row.deleted_at IS NULL AND EXISTS (

      SELECT 1 FROM public.share_permissions sp

      WHERE sp.knowledge_object_id = p_object_id

        AND sp.shared_with_user_id = v_uid

        AND sp.role = 'editor'

    ))

  ) THEN

    RAISE EXCEPTION 'You cannot edit this object' USING ERRCODE = '42501';

  END IF;



  IF p_fields IS NOT NULL THEN

    IF jsonb_typeof(p_fields) <> 'object' THEN

      RAISE EXCEPTION 'p_fields must be an object' USING ERRCODE = '22023';

    END IF;

    SELECT k INTO v_bad FROM jsonb_object_keys(p_fields) AS k

    WHERE k NOT IN ('title', 'content', 'content_json', 'summary', 'key_points')

    LIMIT 1;

    IF v_bad IS NOT NULL THEN

      RAISE EXCEPTION 'Unknown field %', v_bad USING ERRCODE = '22023';

    END IF;

    IF octet_length(p_fields ->> 'content') > 1048576 THEN

      RAISE EXCEPTION 'content is over 1 MB' USING ERRCODE = '22023';

    END IF;

    IF octet_length((p_fields -> 'content_json')::text) > 2097152 THEN

      RAISE EXCEPTION 'content_json is over 2 MB' USING ERRCODE = '22023';

    END IF;

  END IF;



  INSERT INTO public.knowledge_object_versions (

    knowledge_object_id, version, title, content, content_json, summary, key_points,

    edited_by, change_reason

  ) VALUES (

    p_object_id,

    v_row.current_version,

    CASE WHEN p_fields ? 'title' THEN COALESCE(p_fields ->> 'title', v_row.title) ELSE v_row.title END,

    CASE WHEN p_fields ? 'content' THEN p_fields ->> 'content' ELSE v_row.content END,

    CASE WHEN p_fields ? 'content_json' THEN NULLIF(p_fields -> 'content_json', 'null'::jsonb)

         ELSE v_row.content_json END,

    CASE WHEN p_fields ? 'summary' THEN p_fields ->> 'summary' ELSE v_row.summary END,

    CASE WHEN p_fields ? 'key_points' THEN COALESCE(NULLIF(p_fields -> 'key_points', 'null'::jsonb), '[]'::jsonb)

         ELSE v_row.key_points END,

    v_uid,

    p_reason

  );



  -- touch_knowledge_object ignores current_version, so revision does not move. The flag

  -- lets the guard accept this bump.

  PERFORM set_config('pks.snapshot', 'on', true);

  UPDATE public.knowledge_objects SET current_version = v_row.current_version + 1

  WHERE id = p_object_id;

  PERFORM set_config('pks.snapshot', 'off', true);



  RETURN v_row.current_version;

END;

$function$;

CREATE OR REPLACE FUNCTION public.suggest_linked_objects(p_object_id uuid, limit_n integer DEFAULT 10)
 RETURNS SETOF knowledge_objects
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  WITH caller_can_read AS (

    SELECT 1

    FROM public.knowledge_objects ko

    WHERE ko.id = p_object_id

      AND (ko.user_id = auth.uid()

           OR EXISTS (

             SELECT 1 FROM public.share_permissions sp

             WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

           ))

    LIMIT 1

  ),

  object_domain_ids AS (

    SELECT domain_id FROM public.knowledge_object_domains

    WHERE knowledge_object_id = p_object_id

      AND EXISTS (SELECT 1 FROM caller_can_read)

  ),

  object_tag_ids AS (

    SELECT tag_id FROM public.knowledge_object_tags

    WHERE knowledge_object_id = p_object_id

      AND EXISTS (SELECT 1 FROM caller_can_read)

  ),

  already_linked AS (

    SELECT to_object_id AS oid FROM public.link_edges WHERE from_object_id = p_object_id

    UNION

    SELECT from_object_id FROM public.link_edges WHERE to_object_id = p_object_id

  ),

  overlap AS (

    SELECT ko.id,

      (SELECT count(*) FROM public.knowledge_object_domains kod WHERE kod.knowledge_object_id = ko.id AND kod.domain_id IN (SELECT domain_id FROM object_domain_ids))

      + (SELECT count(*) FROM public.knowledge_object_tags kot WHERE kot.knowledge_object_id = ko.id AND kot.tag_id IN (SELECT tag_id FROM object_tag_ids)) AS score

    FROM public.knowledge_objects ko

    WHERE ko.user_id = auth.uid() AND ko.deleted_at IS NULL AND ko.id != p_object_id

      AND ko.id NOT IN (SELECT oid FROM already_linked)

      AND EXISTS (SELECT 1 FROM caller_can_read)

      AND (

        EXISTS (SELECT 1 FROM public.knowledge_object_domains kod WHERE kod.knowledge_object_id = ko.id AND kod.domain_id IN (SELECT domain_id FROM object_domain_ids))

        OR EXISTS (SELECT 1 FROM public.knowledge_object_tags kot WHERE kot.knowledge_object_id = ko.id AND kot.tag_id IN (SELECT tag_id FROM object_tag_ids))

      )

  )

  SELECT ko.*

  FROM public.knowledge_objects ko

  JOIN overlap o ON o.id = ko.id

  ORDER BY o.score DESC, ko.updated_at DESC

  LIMIT greatest(1, least(limit_n, 50));

$function$;

CREATE OR REPLACE FUNCTION public.suggest_tags_for_object_fallback(p_object_id uuid)
 RETURNS TABLE(tag_id uuid, tag_name text, usage_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

  WITH caller_can_read AS (

    SELECT 1

    FROM public.knowledge_objects ko

    WHERE ko.id = p_object_id

      AND (ko.user_id = auth.uid()

           OR EXISTS (

             SELECT 1 FROM public.share_permissions sp

             WHERE sp.knowledge_object_id = ko.id AND sp.shared_with_user_id = auth.uid()

           ))

    LIMIT 1

  ),

  object_tag_ids AS (

    SELECT kot.tag_id FROM public.knowledge_object_tags kot

    WHERE kot.knowledge_object_id = p_object_id

      AND EXISTS (SELECT 1 FROM caller_can_read)

  ),

  tag_counts AS (

    SELECT kot.tag_id, count(*) AS cnt

    FROM public.knowledge_object_tags kot

    JOIN public.knowledge_objects ko ON ko.id = kot.knowledge_object_id AND ko.user_id = auth.uid() AND ko.deleted_at IS NULL

    WHERE kot.tag_id NOT IN (SELECT tag_id FROM object_tag_ids)

    GROUP BY kot.tag_id

  )

  SELECT t.id AS tag_id, t.name AS tag_name, tc.cnt AS usage_count

  FROM tag_counts tc

  JOIN public.tags t ON t.id = tc.tag_id AND t.user_id = auth.uid()

  ORDER BY tc.cnt DESC, t.name

  LIMIT 10;

$function$;

CREATE OR REPLACE FUNCTION public.touch_object_view(p_object_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

BEGIN

  IF p_object_id IS NULL THEN

    RETURN;

  END IF;

  UPDATE public.knowledge_objects ko

  SET last_viewed_at = now()

  WHERE ko.id = p_object_id

    AND ko.user_id = auth.uid()

    AND ko.deleted_at IS NULL;

END;

$function$;

-- Policies: same names, commands and roles; only the is_deleted test changes.
ALTER POLICY "Users can read own knowledge_objects" ON public.knowledge_objects
  USING (
    user_id = (SELECT auth.uid())
    OR (deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM public.share_permissions sp
      WHERE sp.knowledge_object_id = knowledge_objects.id
        AND sp.shared_with_user_id = (SELECT auth.uid())
    ))
  );

ALTER POLICY "Users can update own knowledge_objects" ON public.knowledge_objects
  USING (
    user_id = (SELECT auth.uid())
    OR (deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM public.share_permissions sp
      WHERE sp.knowledge_object_id = knowledge_objects.id
        AND sp.shared_with_user_id = (SELECT auth.uid())
        AND sp.role = 'editor'::share_role
    ))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM public.share_permissions sp
      WHERE sp.knowledge_object_id = knowledge_objects.id
        AND sp.shared_with_user_id = (SELECT auth.uid())
        AND sp.role = 'editor'::share_role
    ))
  );

ALTER POLICY "Owners and editors can read versions" ON public.knowledge_object_versions
  USING (
    owns_knowledge_object(knowledge_object_id)
    OR EXISTS (
      SELECT 1 FROM public.knowledge_objects ko
      JOIN public.share_permissions sp ON sp.knowledge_object_id = ko.id
      WHERE ko.id = knowledge_object_versions.knowledge_object_id
        AND ko.deleted_at IS NULL
        AND sp.shared_with_user_id = (SELECT auth.uid())
        AND sp.role = 'editor'::share_role
    )
  );
