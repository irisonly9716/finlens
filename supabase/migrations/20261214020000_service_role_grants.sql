-- #18 fix: the news cron's secret key acts as the `service_role` role. That role
-- bypasses row-level security, but it still needs table privileges, and this project
-- gives new tables in `public` no default grants. The first production run failed
-- with 42501 (insufficient_privilege) on `watchlists`. These grants are the least the
-- cron needs:
--   watchlists  select  the distinct CIKs to refresh (the cron reads only `cik`)
--   news_items  insert + update for the upsert on (cik, url), delete for the 30-day
--               cleanup, select for the cleanup's filter and its row count

grant select on table public.watchlists to service_role;
grant select, insert, update, delete on table public.news_items to service_role;
