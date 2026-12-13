-- #16 F6-1: a private watchlist per user (PRD §5 F6, §7 Auth).
-- Rows are readable, insertable and deletable only by their owner (RLS).
-- No UPDATE grant or policy: (a) never updates a row. F6-2 adds that in its own migration.

create table public.watchlists (
  user_id    uuid        not null default auth.uid()
                         references auth.users (id) on delete cascade,
  cik        text        not null check (cik ~ '^[0-9]{10}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, cik)
);

comment on table public.watchlists is
  'F6: companies a signed-in user watches. Owner-only via RLS.';

alter table public.watchlists enable row level security;

-- Supabase grants new public tables to anon and authenticated by default; policies
-- don't remove grants (RLS docs). Keep only what the app uses.
revoke all on table public.watchlists from anon, authenticated;
grant select, insert, delete on table public.watchlists to authenticated;

create policy "watchlists_select_own" on public.watchlists
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "watchlists_insert_own" on public.watchlists
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "watchlists_delete_own" on public.watchlists
  for delete to authenticated
  using ((select auth.uid()) = user_id);
