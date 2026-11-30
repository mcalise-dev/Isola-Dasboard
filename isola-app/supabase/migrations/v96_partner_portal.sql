-- v96 (11/30/26): a portal link for a job partner (Nature's Frontier), so Mike can text them one
-- link ("Isola Nature's Frontier Job Dashboard", Mike 11/30) that shows the jobs Isola and the partner are doing together (the jobs on the partner's tab).
-- Shows only: job title, address, scope (money stripped), status and work dates.
-- Never shows: job price, costs, the split, commissions, notes, customer contacts, proposals,
-- invoices, or any other customer's jobs. It does NOT use the customer SiteLine pages, which
-- show prices and proposals.

create table if not exists public.partner_portal_links (
  token           text primary key,
  partner         text not null references public.partners(code),
  label           text,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  last_viewed_at  timestamptz,
  view_count      integer not null default 0
);
alter table public.partner_portal_links enable row level security;
drop policy if exists owner_only on public.partner_portal_links;
create policy owner_only on public.partner_portal_links for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create or replace function public.public_partner_portal(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_partner text; v_name text; v_short text; d date := (now() at time zone 'America/New_York')::date;
begin
  select l.partner, p.name, p.short_name into v_partner, v_name, v_short
    from partner_portal_links l join partners p on p.code = l.partner
   where l.token = p_token and l.active and p.active;
  if v_partner is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update partner_portal_links set last_viewed_at = now(), view_count = view_count + 1 where token = p_token;

  return jsonb_build_object('ok', true, 'partner', v_name, 'short', v_short, 'logo', (select logo from partners where code = v_partner),
    'jobs', coalesce((select jsonb_agg(x.p order by x.rank, x.sort_date nulls last) from (
      select
        case j.status when 'progress' then 0 when 'booked' then 1 when 'future' then 1 when 'awaiting' then 2
                      when 'lead' then 3 when 'complete' then 4 else 3 end as rank,
        coalesce(j.start_date, j.created_at::date) as sort_date,
        jsonb_build_object(
          'job_name', public.crew_strip_money(coalesce(nullif(btrim(j.job_name), ''), j.location, 'Project')),
          'location', j.location,
          'scope', nullif(btrim(public.crew_strip_money(coalesce(j.scope_of_work, ''))), ''),
          'phase', case j.status when 'complete' then 'Complete' when 'progress' then 'In progress'
                     when 'booked' then 'Scheduled' when 'future' then 'Scheduled' when 'awaiting' then 'Awaiting approval'
                     else 'Planning' end,
          'start_date', coalesce(j.start_date, (select min(e.entry_date) from schedule_entries e
                          where e.job_id = j.id and coalesce(e.label, '') !~* 'invoice')),
          'completed_date', case when j.status = 'complete' then j.completed_date end,
          'next_days', case when j.status = 'complete' then '[]'::jsonb else
            coalesce((select jsonb_agg(y.entry_date order by y.entry_date) from (
              select distinct e.entry_date from schedule_entries e
               where e.job_id = j.id and e.entry_date >= d and coalesce(e.label, '') !~* 'invoice'
               order by e.entry_date limit 10) y), '[]'::jsonb) end
        ) as p
      from jobs j
      where j.partner = v_partner
        and coalesce(j.contract_holder, 'isola') = 'isola'
        and coalesce(j.status, '') <> 'lost'
        and (coalesce(j.status, '') <> 'complete'
             or coalesce(j.completed_date, j.updated_at::date) >= d - 60)
    ) x), '[]'::jsonb));
end $$;
revoke all on function public.public_partner_portal(text) from public;
grant execute on function public.public_partner_portal(text) to anon, authenticated;
