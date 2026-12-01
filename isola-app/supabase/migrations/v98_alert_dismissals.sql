-- v98 (12/1/26): "Clear all" on the alerts bell.
-- Alerts are worked out live from the data (lib/attention.ts), so clearing one just records
-- its key here and the bell stops showing it. The key is id|kind|level, so an alert that
-- changes (a stale proposal turns expired, an overdue invoice passes 30 days) comes back.
-- Home's "Needs attention" list is not filtered — nothing is lost, only quieted in the bell.
create table if not exists public.alert_dismissals (
  item_key     text primary key,
  dismissed_at timestamptz not null default now()
);
alter table public.alert_dismissals enable row level security;
drop policy if exists owner_only on public.alert_dismissals;
create policy owner_only on public.alert_dismissals for all to authenticated
  using ((select is_owner())) with check ((select is_owner()));
revoke all on public.alert_dismissals from anon;
