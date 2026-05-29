-- content_pillars
CREATE TABLE public.content_pillars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#6366f1',
  icon TEXT,
  target_percentage INTEGER NOT NULL DEFAULT 0 CHECK (target_percentage >= 0 AND target_percentage <= 100),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, name)
);
CREATE INDEX idx_content_pillars_ws ON public.content_pillars(workspace_id, position);

ALTER TABLE public.content_pillars ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pillars select members" ON public.content_pillars
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "pillars manage editor+" ON public.content_pillars
  FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

CREATE TRIGGER content_pillars_updated_at
  BEFORE UPDATE ON public.content_pillars
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- post_pillars (M:N)
CREATE TABLE public.post_pillars (
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  pillar_id UUID NOT NULL REFERENCES public.content_pillars(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, pillar_id)
);
CREATE INDEX idx_post_pillars_pillar ON public.post_pillars(pillar_id);
CREATE INDEX idx_post_pillars_ws ON public.post_pillars(workspace_id);

ALTER TABLE public.post_pillars ENABLE ROW LEVEL SECURITY;

CREATE POLICY "post_pillars select members" ON public.post_pillars
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "post_pillars manage editor+" ON public.post_pillars
  FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

-- post_tags
CREATE TABLE public.post_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL,
  tag TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, tag)
);
CREATE INDEX idx_post_tags_ws_tag ON public.post_tags(workspace_id, tag);

ALTER TABLE public.post_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "post_tags select members" ON public.post_tags
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "post_tags manage editor+" ON public.post_tags
  FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

-- Helper: balance over last 30 days
CREATE OR REPLACE FUNCTION public.pillar_mix_last_30d(_workspace UUID)
RETURNS TABLE (
  pillar_id UUID,
  name TEXT,
  color TEXT,
  target_percentage INTEGER,
  actual_count BIGINT,
  actual_percentage NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;