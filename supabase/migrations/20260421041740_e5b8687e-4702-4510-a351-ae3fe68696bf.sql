
DROP POLICY IF EXISTS "Anyone records a view" ON public.profile_views;
DROP POLICY IF EXISTS "Anyone counts views via aggregate" ON public.profile_views;

-- Allow anonymous (viewer_id NULL) or authenticated users inserting their own id only
CREATE POLICY "Record a profile view" ON public.profile_views
  FOR INSERT WITH CHECK (
    viewer_id IS NULL OR viewer_id = auth.uid()
  );

-- Public can read aggregate counts (needed for the public view counter on profile)
CREATE POLICY "Public can read view rows for counting" ON public.profile_views
  FOR SELECT USING (true);
