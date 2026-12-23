-- AURA Audio Platform: URL-based audio source + admin-only writes.
-- Run this in the Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_aura_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

create table if not exists public.audio_tracks (
  id uuid primary key default gen_random_uuid(),
  audio_name text not null,
  audio_url text not null,
  duration numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.playback_state (
  id integer primary key default 1 check (id = 1),
  active_audio_id uuid references public.audio_tracks(id) on delete set null,
  audio_name text,
  audio_url text,
  is_playing boolean not null default false,
  current_position numeric not null default 0,
  playback_started_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  id integer primary key default 1 check (id = 1),
  logo_url text,
  site_name text not null default 'AURA',
  updated_at timestamptz not null default now()
);

insert into public.playback_state (id) values (1) on conflict (id) do nothing;
insert into public.site_settings (id) values (1) on conflict (id) do nothing;

alter table public.admin_users enable row level security;
alter table public.audio_tracks enable row level security;
alter table public.playback_state enable row level security;
alter table public.site_settings enable row level security;

-- Public visitors can read catalogue/playback/branding. Only listed admins can write.
drop policy if exists "Public can read audio tracks" on public.audio_tracks;
drop policy if exists "Public can read playback state" on public.playback_state;
drop policy if exists "Public can read site settings" on public.site_settings;
drop policy if exists "Admins manage audio tracks" on public.audio_tracks;
drop policy if exists "Admins manage playback state" on public.playback_state;
drop policy if exists "Admins manage site settings" on public.site_settings;

create policy "Public can read audio tracks" on public.audio_tracks for select to anon, authenticated using (true);
create policy "Public can read playback state" on public.playback_state for select to anon, authenticated using (true);
create policy "Public can read site settings" on public.site_settings for select to anon, authenticated using (true);
create policy "Admins manage audio tracks" on public.audio_tracks for all to authenticated using (public.is_aura_admin()) with check (public.is_aura_admin());
create policy "Admins manage playback state" on public.playback_state for all to authenticated using (public.is_aura_admin()) with check (public.is_aura_admin());
create policy "Admins manage site settings" on public.site_settings for all to authenticated using (public.is_aura_admin()) with check (public.is_aura_admin());

-- The only Storage bucket used by this project is branding (global logo).
-- Audio media itself stays on your external hosting provider.
insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can view AURA branding" on storage.objects;
drop policy if exists "AURA admins upload branding" on storage.objects;
drop policy if exists "AURA admins update branding" on storage.objects;
create policy "Public can view AURA branding" on storage.objects for select to anon, authenticated using (bucket_id = 'branding');
create policy "AURA admins upload branding" on storage.objects for insert to authenticated with check (bucket_id = 'branding' and public.is_aura_admin());
create policy "AURA admins update branding" on storage.objects for update to authenticated using (bucket_id = 'branding' and public.is_aura_admin()) with check (bucket_id = 'branding' and public.is_aura_admin());

-- Enable realtime for the two public-facing state tables, if not already enabled.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'playback_state') then
    alter publication supabase_realtime add table public.playback_state;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'site_settings') then
    alter publication supabase_realtime add table public.site_settings;
  end if;
end $$;

-- ADMIN BOOTSTRAP:
-- 1) Create the admin account in Supabase Dashboard > Authentication > Users.
-- 2) Copy that user's UUID and run the following (replace the UUID):
-- insert into public.admin_users (user_id) values ('PASTE-AUTH-USER-UUID-HERE');
-- Do not add a public INSERT policy to admin_users.
