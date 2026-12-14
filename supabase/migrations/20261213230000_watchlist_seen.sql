-- #16 F6-2: watchlist change flags (PRD §5 F6). Each row keeps the baseline its flags
-- compare against, set by "Mark as seen" (per row or all) and when a company is added:
--   seen_at      the time up to which the user has seen the company's filings; a
--                10-K, 10-Q or 8-K (amendments and 10-KT included) that SEC accepted
--                later flags as new. Existing rows start at the time this runs.
--   seen_margins the gross, operating and net margin of the latest fiscal quarter
--                when the row was marked as seen, e.g.
--                {"period":"Q4 FY2026","gross_margin":0.47,"operating_margin":0.32,"net_margin":0.27};
--                null until the first baseline (no margin flags until then).
-- The owner may update only these two columns of their own rows (column grant + RLS);
-- user_id and cik stay immutable.

alter table public.watchlists
  add column seen_at      timestamptz not null default now(),
  add column seen_margins jsonb;
grant update (seen_at, seen_margins) on public.watchlists to authenticated;
create policy "watchlists_update_own" on public.watchlists
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
