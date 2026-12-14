-- #18 F5-7: GDELT news headlines per company (PRD §5 F5, §7.1). Headline, publisher
-- domain, URL and publish time only, never article bodies. Public data: anyone may
-- read. Only the daily cron writes, with the secret key, which bypasses RLS.

create table public.news_items (
  cik          text        not null check (cik ~ '^[0-9]{10}$'),
  url          text        not null check (url ~ '^https?://'),
  title        text        not null check (char_length(title) between 1 and 500),
  domain       text        not null,
  published_at timestamptz not null,
  fetched_at   timestamptz not null default now(),
  primary key (cik, url)
);
create index news_items_cik_published_idx on public.news_items (cik, published_at desc);
alter table public.news_items enable row level security;
revoke all on public.news_items from anon, authenticated;
grant select on public.news_items to anon, authenticated;
create policy "news_items_read_all" on public.news_items
  for select to anon, authenticated using (true);
