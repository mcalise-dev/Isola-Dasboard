-- v110 (12/30/26): THM Snow keeps the full record. Each log carries its truck and where the phone was,
-- and snowlog_history keeps every add, fix and delete (truck changes and pauses included).
alter table public.snowlog_logs add column if not exists truck text, add column if not exists lat double precision, add column if not exists lng double precision, add column if not exists accuracy_m int;

create table if not exists public.snowlog_history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  tbl text not null, row_id uuid not null, op text not null,
  before jsonb, after jsonb, by_user uuid default auth.uid()
);
create index if not exists snowlog_history_row on public.snowlog_history (row_id, at);
alter table public.snowlog_history enable row level security;
create policy owner_read on public.snowlog_history for select to authenticated using ((select is_owner()));
revoke all on public.snowlog_history from anon, authenticated;
grant select on public.snowlog_history to authenticated;

create or replace function public.snowlog_keep_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new) then return null; end if;
  insert into public.snowlog_history (tbl, row_id, op, before, after)
  values (tg_table_name, case when tg_op = 'DELETE' then old.id else new.id end, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
revoke all on function public.snowlog_keep_history() from public, anon, authenticated;
create trigger keep_history after insert or update or delete on public.snowlog_logs for each row execute function public.snowlog_keep_history();
create trigger keep_history after insert or update or delete on public.snowlog_shifts for each row execute function public.snowlog_keep_history();
create trigger keep_history after insert or update or delete on public.snowlog_storms for each row execute function public.snowlog_keep_history();
