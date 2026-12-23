-- ============================================================
-- NEETVerse 2.0 — Storage bucket for question images
-- Run after 0002_policies.sql
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'question-images',
  'question-images',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Anyone signed in can read question images (tests and previews embed them).
drop policy if exists question_images_read on storage.objects;
create policy question_images_read on storage.objects
  for select to authenticated
  using (bucket_id = 'question-images');

-- Only admins upload, replace or delete images.
drop policy if exists question_images_admin_upload on storage.objects;
create policy question_images_admin_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-images' and public.is_admin());

drop policy if exists question_images_admin_update on storage.objects;
create policy question_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'question-images' and public.is_admin())
  with check (bucket_id = 'question-images' and public.is_admin());

drop policy if exists question_images_admin_delete on storage.objects;
create policy question_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and public.is_admin());
