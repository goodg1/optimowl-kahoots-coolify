
-- Recreate latest-metrics view as SECURITY INVOKER (default) so it respects
-- the caller's RLS on post_metrics.
DROP VIEW IF EXISTS public.post_metrics_latest;
CREATE VIEW public.post_metrics_latest
WITH (security_invoker = true) AS
SELECT DISTINCT ON (target_id)
  id, workspace_id, post_id, target_id, platform,
  impressions, likes, comments, shares, clicks, follows,
  engagement_rate, captured_at
FROM public.post_metrics
ORDER BY target_id, captured_at DESC;

REVOKE EXECUTE ON FUNCTION public.pillar_performance(uuid, int) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.best_posting_times(uuid, int) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.top_posts(uuid, int, int) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.evergreen_retire_candidates(uuid, numeric) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.evergreen_promote_candidates(uuid, int) FROM anon, public;

GRANT EXECUTE ON FUNCTION public.pillar_performance(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.best_posting_times(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.top_posts(uuid, int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.evergreen_retire_candidates(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.evergreen_promote_candidates(uuid, int) TO authenticated;
