-- Guard membership inside the SECURITY DEFINER function
CREATE OR REPLACE FUNCTION public.pillar_mix_last_30d(_workspace UUID)
RETURNS TABLE (
  pillar_id UUID,
  name TEXT,
  color TEXT,
  target_percentage INTEGER,
  actual_count BIGINT,
  actual_percentage NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace, auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH counts AS (
    SELECT pp.pillar_id, COUNT(*)::BIGINT AS cnt
    FROM public.post_pillars pp
    JOIN public.posts p ON p.id = pp.post_id
    WHERE pp.workspace_id = _workspace
      AND p.created_at >= now() - INTERVAL '30 days'
    GROUP BY pp.pillar_id
  ),
  total AS (
    SELECT GREATEST(SUM(cnt), 1) AS t FROM counts
  )
  SELECT
    cp.id,
    cp.name,
    cp.color,
    cp.target_percentage,
    COALESCE(c.cnt, 0)::BIGINT,
    ROUND((COALESCE(c.cnt, 0)::NUMERIC / (SELECT t FROM total)) * 100, 1)
  FROM public.content_pillars cp
  LEFT JOIN counts c ON c.pillar_id = cp.id
  WHERE cp.workspace_id = _workspace
  ORDER BY cp.position, cp.name;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.pillar_mix_last_30d(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pillar_mix_last_30d(UUID) TO authenticated;