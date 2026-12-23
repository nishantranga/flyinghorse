-- FLYING HORSE uploaded audio storage setup
-- Run once in Supabase SQL Editor.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'audio-recordings',
  'audio-recordings',
  true,
  524288000,
  array['audio/mpeg','audio/mp3','audio/mp4','audio/aac','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/flac','audio/x-m4a']
)
on conflict (id) do update
set public = true,
    file_size_limit = 524288000,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can listen to uploaded recordings" on storage.objects;
drop policy if exists "Admins upload audio recordings" on storage.objects;
drop policy if exists "Admins delete audio recordings" on storage.objects;

create policy "Public can listen to uploaded recordings"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'audio-recordings');

create policy "Admins upload audio recordings"
on storage.objects for insert
to authenticated
with check (bucket_id = 'audio-recordings' and public.is_aura_admin());

create policy "Admins delete audio recordings"
on storage.objects for delete
to authenticated
using (bucket_id = 'audio-recordings' and public.is_aura_admin());
