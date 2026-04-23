drop policy if exists "Public read avatars" on storage.objects;

-- Public can read individual objects via URL, but cannot LIST the bucket
-- (Supabase enforces the list permission separately; SELECT policy controls per-object access)
create policy "Public read avatar objects by name"
on storage.objects for select
using (bucket_id = 'avatars' and (auth.role() = 'anon' or auth.role() = 'authenticated'));