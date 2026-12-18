-- Reportes de planta: registros inmutables compartidos entre supervisores.
CREATE TABLE IF NOT EXISTS public.st_production_reports (
  id uuid PRIMARY KEY,
  plant text NOT NULL CHECK (plant ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$'),
  team text NOT NULL CHECK (team ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$'),
  report_date date NOT NULL,
  efficiency_date date NOT NULL,
  supervisor_id uuid NOT NULL REFERENCES auth.users(id),
  supervisor_email text NOT NULL,
  supervisor_name text NOT NULL,
  payload text NOT NULL CHECK (octet_length(payload) <= 250000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS st_production_reports_team_date_idx
  ON public.st_production_reports(team,report_date DESC,created_at DESC);
ALTER TABLE public.st_production_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.st_production_reports FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.st_production_report_publish(
  p_id uuid,p_team text,p_plant text,p_report text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','pg_temp'
AS $function$
DECLARE body jsonb; row_value jsonb; caller_email text; caller_name text; existing public.st_production_reports%ROWTYPE;
BEGIN
  IF NOT public.st_board_can_manage() THEN
    RAISE EXCEPTION 'Se requiere un supervisor autorizado' USING ERRCODE='42501';
  END IF;
  IF p_id IS NULL OR p_team !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$'
     OR p_plant !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$'
     OR p_report IS NULL OR octet_length(p_report) > 250000 THEN
    RAISE EXCEPTION 'Reporte no válido';
  END IF;
  BEGIN body := p_report::jsonb;
  EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Reporte no válido'; END;
  IF jsonb_typeof(body) <> 'object' OR body->>'version' <> '1'
     OR body->>'teamId' <> p_team OR body->>'plantId' <> p_plant
     OR COALESCE(body->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     OR COALESCE(body->>'efficiencyDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     OR char_length(COALESCE(body->>'efficiencyShift','')) NOT BETWEEN 1 AND 16
     OR char_length(COALESCE(body->>'statusShift','')) NOT BETWEEN 1 AND 16
     OR jsonb_typeof(body->'rows') <> 'object'
     OR jsonb_typeof(body->'catalogSnapshot') <> 'object'
     OR jsonb_typeof(body->'catalogSnapshot'->'processes') <> 'array' THEN
    RAISE EXCEPTION 'Estructura de reporte no válida';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(body->'rows')) NOT BETWEEN 1 AND 40
     OR jsonb_array_length(body->'catalogSnapshot'->'processes') NOT BETWEEN 1 AND 40 THEN
    RAISE EXCEPTION 'Cantidad de procesos no válida';
  END IF;
  FOR row_value IN SELECT value FROM jsonb_each(body->'rows') LOOP
    IF jsonb_typeof(row_value) <> 'object' OR octet_length(row_value::text) > 8000
       OR char_length(COALESCE(row_value->>'name','')) NOT BETWEEN 1 AND 100
       OR char_length(COALESCE(row_value->>'comment','')) > 2000
       OR char_length(COALESCE(row_value->>'efficiencyComment','')) > 2000 THEN
      RAISE EXCEPTION 'Fila de reporte no válida';
    END IF;
  END LOOP;
  SELECT lower(email),COALESCE(NULLIF(trim(raw_user_meta_data->>'name'),''),
    initcap(replace(replace(split_part(email,'@',1),'.',' '),'_',' ')))
    INTO caller_email,caller_name FROM auth.users WHERE id=auth.uid();
  IF caller_email IS NULL THEN RAISE EXCEPTION 'Cuenta no disponible' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('st-production-report:'||p_team));
  SELECT * INTO existing FROM public.st_production_reports
    WHERE team=p_team AND supervisor_id=auth.uid() AND payload=p_report ORDER BY created_at DESC LIMIT 1;
  IF existing.id IS NULL THEN
    INSERT INTO public.st_production_reports
      (id,plant,team,report_date,efficiency_date,supervisor_id,supervisor_email,supervisor_name,payload)
    VALUES (p_id,p_plant,p_team,(body->>'date')::date,(body->>'efficiencyDate')::date,
      auth.uid(),caller_email,caller_name,p_report)
    RETURNING * INTO existing;
  END IF;
  RETURN jsonb_build_object('id',existing.id,'created_at',existing.created_at,
    'supervisor_name',existing.supervisor_name);
END;
$function$;
REVOKE ALL ON FUNCTION public.st_production_report_publish(uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.st_production_report_publish(uuid,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.st_production_report_feed(p_team text,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','pg_temp'
AS $function$
BEGIN
  IF NOT public.st_board_can_manage() THEN
    RAISE EXCEPTION 'Se requiere un supervisor autorizado' USING ERRCODE='42501';
  END IF;
  IF p_team !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$' OR p_offset < 0 OR p_offset > 10000 THEN
    RAISE EXCEPTION 'Consulta no válida';
  END IF;
  RETURN jsonb_build_object(
    'reports',COALESCE((SELECT jsonb_agg(to_jsonb(r)) FROM (
      SELECT id,plant,team,report_date,efficiency_date,supervisor_name,
        payload,created_at
      FROM public.st_production_reports WHERE team=p_team
      ORDER BY report_date DESC,created_at DESC,id DESC LIMIT 30 OFFSET p_offset
    ) r),'[]'::jsonb),
    'more',(SELECT count(*) > p_offset+30 FROM public.st_production_reports WHERE team=p_team)
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.st_production_report_feed(text,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.st_production_report_feed(text,integer) TO authenticated;
