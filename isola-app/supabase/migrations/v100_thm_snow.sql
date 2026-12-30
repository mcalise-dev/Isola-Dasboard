-- v100 (12/29/26): SNOW on the THM tab.
-- One running list for the season: Mike's snow hours at $30/hr and the commissions he gives us.
-- It is money THM owes Isola, the way last season's snow was (Invoice #94).
-- Mike's side only: owner-only policy, and crew_thm_statement() (what Tyler sees) never reads it.
create table if not exists public.thm_snow_entries (
  id           uuid primary key default gen_random_uuid(),
  entry_date   date not null default ((now() at time zone 'America/New_York')::date),
  kind         text not null check (kind in ('hours', 'commission')),
  hours        numeric(8,2),
  rate         numeric(8,2) default 30,
  commission   numeric(12,2),
  amount       numeric(12,2) generated always as
                 (case when kind = 'hours' then round(hours * rate, 2) else commission end) stored,
  note         text,
  settled_date date,            -- set when THM has paid it; it then comes off the balance
  created_at   timestamptz not null default now(),
  constraint thm_snow_entries_shape check (
    (kind = 'hours' and hours is not null and hours > 0 and rate is not null and rate > 0 and commission is null)
    or (kind = 'commission' and commission is not null and commission > 0 and hours is null)
  )
);
create index if not exists thm_snow_entries_date_idx on public.thm_snow_entries (entry_date);

alter table public.thm_snow_entries enable row level security;
create policy owner_only on public.thm_snow_entries for all to authenticated
  using ((select is_owner())) with check ((select is_owner()));
revoke all on public.thm_snow_entries from anon;

-- Add hours:       insert into thm_snow_entries (entry_date, kind, hours, note) values ('2027-01-05', 'hours', 6, 'Overnight storm');
-- Add commission:  insert into thm_snow_entries (entry_date, kind, commission, note) values ('2027-01-05', 'commission', 500, 'Which account');
