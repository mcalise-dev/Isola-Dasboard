-- v109 (12/30/26): THM SNOW LOG — the driver log at /thm-snow.
-- THM's field record (shifts, salt, clearing, fill-ups). Kept apart from Isola: its own snowlog_*
-- tables, no links to jobs, customers, job_costs or time_clock. (thm_snow_entries is the MONEY tab.)
-- Property list is loaded in the database only; this repo is public.
create table if not exists public.snowlog_settings (
  id smallint primary key default 1 check (id = 1),
  check_hours smallint not null default 2 check (check_hours between 1 and 12),
  driver text not null default 'Mike'
);
create table if not exists public.snowlog_sites (
  id uuid primary key default gen_random_uuid(),
  route text not null, seq int not null, address text not null, note text,
  is_shop boolean not null default false, active boolean not null default true,
  lat double precision, lng double precision
);
create table if not exists public.snowlog_shifts (
  id uuid primary key default gen_random_uuid(),
  driver text not null, truck text,
  started_at timestamptz not null default now(), ended_at timestamptz,
  paused_at timestamptz, paused_ms bigint not null default 0,
  check (ended_at is null or ended_at >= started_at)
);
create table if not exists public.snowlog_storms (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(), ended_at timestamptz
);
create table if not exists public.snowlog_logs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('salt_lot','salt_walk','clear_lot','clear_walk','fill_sander','load_bags')),
  site_id uuid references public.snowlog_sites(id),
  shift_id uuid references public.snowlog_shifts(id) on delete set null,
  storm_id uuid references public.snowlog_storms(id) on delete set null,
  driver text not null, amount text check (amount in ('full','half')), note text,
  at timestamptz not null default now(),
  check ((kind in ('fill_sander','load_bags')) = (site_id is null))
);
create index if not exists snowlog_logs_at on public.snowlog_logs (at desc);
create index if not exists snowlog_logs_shift on public.snowlog_logs (shift_id);
create index if not exists snowlog_logs_site on public.snowlog_logs (site_id);
create index if not exists snowlog_logs_storm on public.snowlog_logs (storm_id);
insert into public.snowlog_settings (id) values (1) on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['snowlog_settings','snowlog_sites','snowlog_shifts','snowlog_storms','snowlog_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_only on public.%I for all to authenticated using ((select is_owner())) with check ((select is_owner()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
