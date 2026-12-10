-- v100 (Mike, Dec 10): a "Financial" tab on the partner's page that shows the money, in $,
-- only for jobs Mike opens to them (jobs.partner_show_money). Other jobs stay money-free.
-- Per job: job price, materials (job costs in the Materials category), net = price - materials,
-- and each side's half (jobs.partner_share when Mike has set it, else net x split %).
-- Pending until the job is complete; "Paid" once partner_paid_date is set.
alter table public.jobs add column if not exists partner_show_money boolean not null default false;

create or replace function public.public_partner_portal(p_token text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_partner text; v_name text; v_short text; v_pct numeric; d date := (now() at time zone 'America/New_York')::date;
begin
  select l.partner, p.name, p.short_name, coalesce(p.split_pct, 50) into v_partner, v_name, v_short, v_pct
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
          'id', j.id,
          'job_name', public.crew_strip_money(coalesce(nullif(btrim(j.job_name), ''), j.location, 'Project')),
          'location', j.location,
          'scope', nullif(btrim(public.crew_strip_money(coalesce(nullif(btrim(j.partner_scope), ''), j.scope_of_work, ''))), ''),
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
               order by e.entry_date limit 10) y), '[]'::jsonb) end,
          'entries', coalesce((select jsonb_agg(jsonb_build_object(
                'kind', case when i.category = 'material' then 'material' else i.kind end,
                'date', i.entry_date, 'what', i.label, 'vendor', i.vendor, 'unit', i.unit, 'qty', i.qty,
                'rate', i.rate, 'amount', i.amount, 'status', i.status, 'photo', i.receipt_b64 is not null,
                'by', i.submitted_by)
                order by i.entry_date desc nulls last, i.created_at desc)
              from partner_job_items i
             where i.job_id = j.id and i.partner = v_partner and i.submitted_by is not null), '[]'::jsonb)
        ) as p
      from jobs j
      where j.partner = v_partner
        and coalesce(j.contract_holder, 'isola') = 'isola'
        and coalesce(j.status, '') <> 'lost'
        and (coalesce(j.status, '') <> 'complete'
             or coalesce(j.completed_date, j.updated_at::date) >= d - 60)
    ) x), '[]'::jsonb),
    'financial', coalesce((select jsonb_agg(f.p order by f.rank, f.name) from (
      select
        case when j.partner_paid_date is not null then 2 when j.status = 'complete' then 1 else 0 end as rank,
        coalesce(nullif(btrim(j.job_name), ''), j.location, 'Project') as name,
        jsonb_build_object(
          'id', j.id,
          'job_name', coalesce(nullif(btrim(j.job_name), ''), j.location, 'Project'),
          'location', j.location,
          'price', coalesce(j.price_amount, 0),
          'materials', m.mat,
          'net', coalesce(j.price_amount, 0) - m.mat,
          'each', coalesce(j.partner_share, round((coalesce(j.price_amount, 0) - m.mat) * v_pct / 100, 2)),
          'state', case when j.partner_paid_date is not null then 'paid' when j.status = 'complete' then 'final' else 'pending' end,
          'paid_date', j.partner_paid_date
        ) as p
      from jobs j
      cross join lateral (select coalesce(sum(c.amount), 0) as mat from job_costs c
                           where c.job_id = j.id and c.category = 'Materials' and coalesce(c.status, 'ok') <> 'pending') m
      where j.partner = v_partner
        and j.partner_show_money
        and coalesce(j.contract_holder, 'isola') = 'isola'
        and coalesce(j.status, '') <> 'lost'
    ) f), '[]'::jsonb));
end $function$;
revoke all on function public.public_partner_portal(text) from public;
grant execute on function public.public_partner_portal(text) to anon, authenticated;
