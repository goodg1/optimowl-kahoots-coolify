
-- ============================================================================
-- Phase 7: Analytics & Feedback Loop
-- ============================================================================

-- Per-target engagement snapshots. One row per (target, captured_at).
-- The latest row per target is the current state. Keeping history enables
-- charting growth over time later without another migration.
CREATE TABLE public.post_metrics (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL,
  post_id         uuid NOT NULL,
  target_id       uuid NOT NULL,
  platform        platform NOT NULL,
  impressions     integer NOT NULL DEFAULT 0,
  likes           integer NOT NULL DEFAULT 0,
  comments        integer NOT NULL DEFAULT 0,
  shares          integer NOT NULL DEFAULT 0,
  clicks          integer NOT NULL DEFAULT 0,
  follows         integer NOT NULL DEFAULT 0,
  engagement_rate numeric(6,4) NOT NULL DEFAULT 0,  -- (likes+comments+shares)/impressions
  captured_at     timestamptz NOT NULL DEFAULT now(),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_post_metrics_target_captured ON public.post_metrics (target_id, captured_at DESC);
CREATE INDEX idx_post_metrics_workspace_captured ON public.post_metrics (workspace_id, captured_at DESC);
CREATE INDEX idx_post_metrics_post ON public.post_metrics (post_id);

ALTER TABLE public.post_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "metrics select members"
  ON public.post_metrics FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

-- No client INSERT/UPDATE/DELETE — writes happen via service role from the
-- publishing/ingest pipeline.

-- ----------------------------------------------------------------------------
-- Helper view: latest metric snapshot per target
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.post_metrics_latest AS
SELECT DISTINCT ON (target_id)
  id, workspace_id, post_id, target_id, platform,
  impressions, likes, comments, shares, clicks, follows,
  engagement_rate, captured_at
FROM public.post_metrics
ORDER BY target_id, captured_at DESC;

-- Note: views inherit the underlying table's RLS in Postgres 15+; the SELECT
-- policy above gates the data.

-- ----------------------------------------------------------------------------
-- Pillar performance over a rolling window
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pillar_performance(_workspace uuid, _days int DEFAULT 30)
RETURNS TABLE (
  pillar_id uuid,
  name text,
  color text,
  post_count bigint,
  avg_engagement_rate numeric,
  total_impressions bigint,
  total_engagements bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace, auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH window_posts AS (
    SELECT p.id
    FROM public.posts p
    WHERE p.workspace_id = _workspace
      AND p.status = 'published'
      AND p.scheduled_at >= now() - make_interval(days => _days)
  ),
  per_post AS (
    SELECT
      pm.post_id,
      AVG(pm.engagement_rate)::numeric AS er,
      SUM(pm.impressions)::bigint AS imps,
      SUM(pm.likes + pm.comments + pm.shares)::bigint AS engs
    FROM public.post_metrics_latest pm
    WHERE pm.workspace_id = _workspace
      AND pm.post_id IN (SELECT id FROM window_posts)
    GROUP BY pm.post_id
  )
  SELECT
    cp.id,
    cp.name,
    cp.color,
    COUNT(pp.post_id)::bigint AS post_count,
    COALESCE(ROUND(AVG(per_post.er)::numeric, 4), 0)::numeric AS avg_engagement_rate,
    COALESCE(SUM(per_post.imps), 0)::bigint AS total_impressions,
    COALESCE(SUM(per_post.engs), 0)::bigint AS total_engagements
  FROM public.content_pillars cp
  LEFT JOIN public.post_pillars pp
    ON pp.pillar_id = cp.id AND pp.workspace_id = _workspace
  LEFT JOIN per_post
    ON per_post.post_id = pp.post_id
  WHERE cp.workspace_id = _workspace
  GROUP BY cp.id, cp.name, cp.color, cp.position
  ORDER BY cp.position, cp.name;
END;
$$;

-- ----------------------------------------------------------------------------
-- Best posting times: bucket by weekday (0-6) × hour (0-23)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.best_posting_times(_workspace uuid, _days int DEFAULT 90)
RETURNS TABLE (
  weekday int,
  hour int,
  post_count bigint,
  avg_engagement_rate numeric
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace, auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    EXTRACT(DOW FROM p.scheduled_at)::int AS weekday,
    EXTRACT(HOUR FROM p.scheduled_at)::int AS hour,
    COUNT(DISTINCT p.id)::bigint AS post_count,
    COALESCE(ROUND(AVG(pm.engagement_rate)::numeric, 4), 0)::numeric AS avg_engagement_rate
  FROM public.posts p
  LEFT JOIN public.post_metrics_latest pm
    ON pm.post_id = p.id AND pm.workspace_id = _workspace
  WHERE p.workspace_id = _workspace
    AND p.status = 'published'
    AND p.scheduled_at >= now() - make_interval(days => _days)
  GROUP BY weekday, hour
  ORDER BY weekday, hour;
END;
$$;

-- ----------------------------------------------------------------------------
-- Top posts in window
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.top_posts(_workspace uuid, _days int DEFAULT 30, _limit int DEFAULT 10)
RETURNS TABLE (
  post_id uuid,
  caption text,
  scheduled_at timestamptz,
  total_impressions bigint,
  total_engagements bigint,
  avg_engagement_rate numeric,
  is_evergreen boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace, auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    LEFT(p.base_caption, 200) AS caption,
    p.scheduled_at,
    COALESCE(SUM(pm.impressions), 0)::bigint,
    COALESCE(SUM(pm.likes + pm.comments + pm.shares), 0)::bigint,
    COALESCE(ROUND(AVG(pm.engagement_rate)::numeric, 4), 0)::numeric,
    EXISTS (
      SELECT 1 FROM public.evergreen_items ev
      WHERE ev.workspace_id = _workspace AND ev.source_post_id = p.id
    )
  FROM public.posts p
  LEFT JOIN public.post_metrics_latest pm
    ON pm.post_id = p.id AND pm.workspace_id = _workspace
  WHERE p.workspace_id = _workspace
    AND p.status = 'published'
    AND p.scheduled_at >= now() - make_interval(days => _days)
  GROUP BY p.id, p.base_caption, p.scheduled_at
  ORDER BY COALESCE(AVG(pm.engagement_rate), 0) DESC, COALESCE(SUM(pm.impressions),0) DESC
  LIMIT _limit;
END;
$$;

-- ----------------------------------------------------------------------------
-- Evergreen items whose source post under-performs (suggest retire)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evergreen_retire_candidates(_workspace uuid, _threshold numeric DEFAULT 0.005)
RETURNS TABLE (
  item_id uuid,
  caption text,
  use_count int,
  avg_engagement_rate numeric
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace, auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    ev.id,
    LEFT(ev.caption, 160),
    ev.use_count,
    COALESCE(ROUND(AVG(pm.engagement_rate)::numeric, 4), 0)::numeric
  FROM public.evergreen_items ev
  LEFT JOIN public.post_metrics_latest pm
    ON pm.post_id = ev.source_post_id AND pm.workspace_id = _workspace
  WHERE ev.workspace_id = _workspace
    AND ev.status = 'active'
    AND ev.use_count >= 2
  GROUP BY ev.id, ev.caption, ev.use_count
  HAVING COALESCE(AVG(pm.engagement_rate), 0) < _threshold
  ORDER BY AVG(pm.engagement_rate) ASC NULLS LAST
  LIMIT 20;
END;
$$;

-- ----------------------------------------------------------------------------
-- Top performers not yet in evergreen library (suggest promote)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evergreen_promote_candidates(_workspace uuid, _days int DEFAULT 90)
RETURNS TABLE (
  post_id uuid,
  caption text,
  avg_engagement_rate numeric,
  total_impressions bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace, auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    LEFT(p.base_caption, 200),
    COALESCE(ROUND(AVG(pm.engagement_rate)::numeric, 4), 0)::numeric,
    COALESCE(SUM(pm.impressions), 0)::bigint
  FROM public.posts p
  JOIN public.post_metrics_latest pm
    ON pm.post_id = p.id AND pm.workspace_id = _workspace
  WHERE p.workspace_id = _workspace
    AND p.status = 'published'
    AND p.scheduled_at >= now() - make_interval(days => _days)
    AND NOT EXISTS (
      SELECT 1 FROM public.evergreen_items ev
      WHERE ev.workspace_id = _workspace AND ev.source_post_id = p.id
    )
  GROUP BY p.id, p.base_caption
  HAVING AVG(pm.engagement_rate) > 0.02
  ORDER BY AVG(pm.engagement_rate) DESC
  LIMIT 10;
END;
$$;
