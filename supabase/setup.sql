-- Drawer: tables, private photo storage, and the rules that keep each person's things to themselves.
-- Run this once in the Supabase dashboard, under SQL Editor. Running it again is safe.

create table if not exists public.outfits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at bigint not null,
  data jsonb not null check (pg_column_size(data) < 200000)
);
create index if not exists outfits_user on public.outfits (user_id, created_at desc);

create table if not exists public.closet (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at bigint not null,
  data jsonb not null check (pg_column_size(data) < 20000)
);
create index if not exists closet_user on public.closet (user_id, created_at desc);

alter table public.outfits enable row level security;
alter table public.closet enable row level security;

revoke all on public.outfits, public.closet from anon;
grant select, insert, update, delete on public.outfits, public.closet to authenticated;

drop policy if exists "Only your own outfits" on public.outfits;
create policy "Only your own outfits" on public.outfits for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Only your own closet" on public.closet;
create policy "Only your own closet" on public.closet for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Photos live in a private bucket, in one folder per person. Files are never overwritten,
-- so there is deliberately no update rule.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5000000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "See your own photos" on storage.objects;
create policy "See your own photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Add your own photos" on storage.objects;
create policy "Add your own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Delete your own photos" on storage.objects;
create policy "Delete your own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
