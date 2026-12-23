-- Fix 2 (23 Dec 2026): lock Pro resource files.
-- Before: bucket `resource-files` was public and policy
-- "resource files public read" allowed SELECT for everyone, while
-- resource_catalog public-read exposed file_path + access_tier, so every
-- published Pro PDF was downloadable by anyone with the API response.
-- After: bucket is private, the public-read policy is gone, and files are
-- served only through the `resource-download` edge function, which checks
-- access_tier (free = open, pro = active subscription or admin) and returns
-- a 300-second signed URL (service role bypasses storage RLS).
-- Admin upload/update/delete policies are unchanged; an admin SELECT policy
-- is added so the admin can still read/list files directly.
-- resource_catalog metadata stays public-read (Notes Hub listing must keep
-- rendering); file_path alone is useless once the bucket is private.

update storage.buckets
set public = false
where id = 'resource-files';

drop policy if exists "resource files public read" on storage.objects;

drop policy if exists "resource files admin read" on storage.objects;
create policy "resource files admin read" on storage.objects
  for select
  to public
  using ((bucket_id = 'resource-files'::text) and is_admin());
