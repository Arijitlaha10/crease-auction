create extension if not exists pgcrypto;

create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  state jsonb not null,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.auctions enable row level security;

create policy "Public can watch published auctions"
  on public.auctions for select
  using (is_public);

create policy "Owners can create auctions"
  on public.auctions for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners can update their auctions"
  on public.auctions for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Owners can delete their auctions"
  on public.auctions for delete
  to authenticated
  using (auth.uid() = owner_id);

create or replace function public.touch_auction_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger auctions_updated_at
  before update on public.auctions
  for each row execute function public.touch_auction_updated_at();

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'auctions'
  ) then
    alter publication supabase_realtime add table public.auctions;
  end if;
end;
$$;
