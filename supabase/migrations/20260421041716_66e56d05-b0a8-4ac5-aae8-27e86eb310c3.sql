
-- 1. ROLES SYSTEM (anti privilege escalation)
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users view own roles" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins view all roles" ON public.user_roles
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins manage roles" ON public.user_roles
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Auto-assign 'user' role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- Backfill existing users
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'user' FROM auth.users
ON CONFLICT DO NOTHING;

-- 2. ACHIEVEMENTS
CREATE TABLE public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  issuer TEXT,
  description TEXT,
  date_awarded DATE,
  link_url TEXT,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Achievements viewable when public or owner" ON public.achievements
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = achievements.user_id
    AND (p.is_public = true OR p.id = auth.uid())
  ));
CREATE POLICY "Owner inserts achievements" ON public.achievements
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner updates achievements" ON public.achievements
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Owner deletes achievements" ON public.achievements
  FOR DELETE USING (auth.uid() = user_id);

-- 3. WORK EXPERIENCES
CREATE TABLE public.work_experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  location TEXT,
  start_date DATE,
  end_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT false,
  description TEXT,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.work_experiences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Experience viewable when public or owner" ON public.work_experiences
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = work_experiences.user_id
    AND (p.is_public = true OR p.id = auth.uid())
  ));
CREATE POLICY "Owner inserts experience" ON public.work_experiences
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner updates experience" ON public.work_experiences
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Owner deletes experience" ON public.work_experiences
  FOR DELETE USING (auth.uid() = user_id);

-- 4. PROFILE VIEWS
CREATE TABLE public.profile_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL,
  viewer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_profile_views_profile ON public.profile_views(profile_id);
ALTER TABLE public.profile_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone records a view" ON public.profile_views
  FOR INSERT WITH CHECK (true);
CREATE POLICY "Profile owner sees views" ON public.profile_views
  FOR SELECT USING (auth.uid() = profile_id);
CREATE POLICY "Anyone counts views via aggregate" ON public.profile_views
  FOR SELECT USING (true);

-- 5. E2EE MESSAGING — store public key on profile
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS public_key TEXT;

CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  -- Both ciphertexts stored: one encrypted with sender pubkey (so sender can read history)
  -- and one encrypted with recipient pubkey
  ciphertext_for_sender TEXT NOT NULL,
  ciphertext_for_recipient TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX idx_messages_pair ON public.messages(sender_id, recipient_id, created_at);
CREATE INDEX idx_messages_recipient ON public.messages(recipient_id, created_at);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants view messages" ON public.messages
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = recipient_id);
CREATE POLICY "Sender inserts messages" ON public.messages
  FOR INSERT WITH CHECK (auth.uid() = sender_id);
CREATE POLICY "Recipient marks read" ON public.messages
  FOR UPDATE USING (auth.uid() = recipient_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER TABLE public.messages REPLICA IDENTITY FULL;
