-- Explicit deny-all for oauth_states. Server role bypasses RLS so this only locks out clients.
CREATE POLICY "oauth_states no client access"
  ON public.oauth_states
  FOR ALL
  TO authenticated, anon
  USING (false)
  WITH CHECK (false);
