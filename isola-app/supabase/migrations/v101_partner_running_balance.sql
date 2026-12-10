-- v101 (Mike, Dec 10): running balance with the partner. partner_adjustments = money the partner
-- owes Isola from other work (Mike: NF still owes $500 from the 123 Lyon Ave job). It comes off
-- what Isola owes them, on Mike's partner tab and on the partner's Financial tab.
create table if not exists public.partner_adjustments (
  id uuid primary key default gen_random_uuid(),
  partner text not null references public.partners(code),
  label text not null,
  amount numeric(12,2) not null,            -- positive = the partner owes Isola
  entry_date date not null default current_date,
  job_id uuid references public.jobs(id) on delete set null,
  notes text,
  settled_date date,
  show_to_partner boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.partner_adjustments enable row level security;
drop policy if exists owner_only on public.partner_adjustments;
create policy owner_only on public.partner_adjustments for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
revoke all on public.partner_adjustments from anon;

-- Agreement tab on the partner page (Mike, Dec 10): {intro, terms:[{title,text}]}; null = no tab
alter table public.partners add column if not exists agreement jsonb;

create or replace function public.partner_statement(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p record; j record; it record;
  lines jsonb; tot numeric; logged numeric; costs numeric; net numeric; share numeric;
  settled boolean; est boolean; price numeric; pct numeric; a record;
  out_jobs jsonb := '[]'::jsonb; open_to_partner numeric := 0; waiting numeric := 0;
begin
  if not public.is_owner() then return null; end if;
  select * into p from partners where code = p_code;
  if not found then return null; end if;
  pct := coalesce(p.split_pct, 50);

  for j in
    select * from jobs where partner = p_code and status <> 'lost'
     order by case status when 'progress' then 0 when 'booked' then 1 when 'future' then 2 when 'awaiting' then 3 when 'lead' then 4 else 5 end,
              coalesce(completed_date, updated_at::date) desc
  loop
    lines := '[]'::jsonb; tot := 0; settled := false; est := false;

    if j.thm_deal = 'split' then
      price := coalesce(j.price_amount, 0);
      select coalesce(sum(amount), 0) into logged from job_costs
       where job_id = j.id and coalesce(status, 'ok') <> 'pending';
      if j.partner_share is not null then
        share := j.partner_share;
        lines := lines || jsonb_build_object('kind', 'split', 'label', trim(to_char(pct, 'FM990.##')) || '% of net profit',
          'detail', 'Split set by Mike: $' || to_char(price, 'FM999,999,990.00') || ' job price, $'
                    || to_char(share, 'FM999,999,990.00') || ' each',
          'amount', share, 'estimate', false,
          'note', case when j.status <> 'complete' then 'Pending: job not complete yet' end);
      else
        if j.status <> 'complete' and coalesce(j.est_costs, 0) > logged then
          costs := j.est_costs; est := true;
        else
          costs := logged;
        end if;
        net := price - costs;
        share := round(net * pct / 100, 2);
        lines := lines || jsonb_build_object('kind', 'split', 'label', trim(to_char(pct, 'FM990.##')) || '% of net profit',
          'detail', '$' || to_char(price, 'FM999,999,990.00') || ' job price − $' || to_char(costs, 'FM999,999,990.00')
                    || case when est then ' expected costs' else ' costs' end
                    || ' = $' || to_char(net, 'FM999,999,990.00') || ' net × ' || trim(to_char(pct, 'FM990.##')) || '%',
          'amount', share, 'estimate', est or j.status <> 'complete',
          'note', case when j.status <> 'complete' then 'Not on the tab until the job is complete' end);
      end if;
      if j.partner_share is not null or j.status = 'complete' then tot := tot + share; end if;
    end if;

    for it in
      select * from partner_job_items where job_id = j.id and partner = p_code order by entry_date nulls last, sort, created_at
    loop
      if it.status = 'submitted' then
        lines := lines || jsonb_build_object('kind', 'waiting', 'label', coalesce(nullif(btrim(it.label), ''), 'Materials'),
          'detail', concat_ws(' · ', it.vendor, to_char(it.entry_date, 'Mon DD'), 'waiting for your OK — not counted yet'),
          'amount', it.amount, 'estimate', true, 'pending', true);
        waiting := waiting + it.amount;
        continue;
      end if;
      lines := lines || jsonb_build_object(
        'kind', case when it.category = 'material' then 'material' else it.kind end,
        'label', case when it.category = 'material' then 'Materials' || coalesce(' — ' || nullif(btrim(it.label), ''), '')
                      when it.kind = 'machine' then 'Equipment' || coalesce(' — ' || nullif(btrim(it.label), ''), '')
                      else initcap(it.kind) || coalesce(' — ' || nullif(btrim(it.label), ''), '') end,
        'detail', concat_ws(' · ',
          case when it.unit = 'flat' then 'Flat'
               else (case when it.qty = trunc(it.qty) then trunc(it.qty)::bigint::text else rtrim(it.qty::text, '0') end)
                    || ' ' || it.unit || ' × $' || trim(to_char(it.rate, 'FM999990.00')) end,
          it.vendor, to_char(it.entry_date, 'Mon DD'), nullif(btrim(it.notes), ''),
          case when j.thm_deal = 'split' then 'paid back on top of the split' end),
        'amount', it.amount, 'estimate', false);
      tot := tot + it.amount;
    end loop;

    if j.partner_paid_date is not null then
      settled := true;
      lines := lines || jsonb_build_object('kind', 'paid', 'label', 'Paid to ' || p.short_name,
        'detail', 'Settled ' || to_char(j.partner_paid_date, 'Mon DD, YYYY'), 'amount', -tot, 'estimate', false);
    end if;

    out_jobs := out_jobs || jsonb_build_object(
      'id', j.id, 'name', coalesce(nullif(btrim(j.job_name), ''), j.customer), 'location', j.location,
      'status', j.status, 'holder', 'isola', 'deal', coalesce(j.thm_deal, 'reimburse'),
      'direction', 'isola_owes_partner', 'settled', settled,
      'paid_date', j.partner_paid_date,
      'estimate', est or (j.thm_deal = 'split' and j.partner_share is null and j.status <> 'complete'),
      'lines', lines, 'total', tot);

    if not settled then open_to_partner := open_to_partner + tot; end if;
  end loop;

  -- v101: money the partner owes Isola from other work (e.g. 123 Lyon Ave); comes off the running tab
  for a in select * from partner_adjustments where partner = p_code order by settled_date nulls first, entry_date, created_at
  loop
    out_jobs := out_jobs || jsonb_build_object(
      'id', a.job_id, 'name', p.short_name || ' owes you: ' || a.label, 'location', null,
      'status', 'complete', 'holder', 'isola', 'deal', 'adjustment',
      'direction', 'partner_owes_isola', 'settled', a.settled_date is not null, 'paid_date', a.settled_date,
      'estimate', false,
      'lines', jsonb_build_array(jsonb_build_object('kind', 'owed_by_partner', 'label', 'Owed to Isola — ' || a.label,
        'detail', concat_ws(' · ', to_char(a.entry_date, 'Mon DD, YYYY'), nullif(btrim(a.notes), ''), 'comes off what you owe them'),
        'amount', -a.amount, 'estimate', false)),
      'total', -a.amount);
    if a.settled_date is null then open_to_partner := open_to_partner - a.amount; end if;
  end loop;

  return jsonb_build_object('partner', jsonb_build_object('code', p.code, 'name', p.name, 'short_name', p.short_name, 'split_pct', pct),
    'jobs', out_jobs, 'owed_to_partner', open_to_partner, 'net', open_to_partner, 'waiting', waiting);
end $function$;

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
    'agreement', (select agreement from partners where code = v_partner),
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
    ) f), '[]'::jsonb),
    -- v101: running balance between Isola and the partner: their half on jobs opened to them
    -- (not yet paid), less what they owe Isola from other work. Positive net = Isola owes them.
    'balance', (select jsonb_build_object('lines', coalesce(jsonb_agg(b.l order by b.ord, b.dt), '[]'::jsonb),
                                          'net', coalesce(sum((b.l->>'amount')::numeric), 0))
      from (
        select 0 as ord, coalesce(j.start_date, j.created_at::date) as dt,
          jsonb_build_object('label', coalesce(nullif(btrim(j.job_name), ''), j.location, 'Project'),
            'detail', 'Your half' || case when j.status = 'complete' then '' else ' (pending)' end,
            'amount', coalesce(j.partner_share, round((coalesce(j.price_amount, 0) - m.mat) * v_pct / 100, 2)),
            'pending', j.status <> 'complete') as l
        from jobs j
        cross join lateral (select coalesce(sum(c.amount), 0) as mat from job_costs c
                             where c.job_id = j.id and c.category = 'Materials' and coalesce(c.status, 'ok') <> 'pending') m
        where j.partner = v_partner and j.partner_show_money and j.partner_paid_date is null
          and coalesce(j.contract_holder, 'isola') = 'isola' and coalesce(j.status, '') <> 'lost'
        union all
        select 1, a.entry_date,
          jsonb_build_object('label', a.label, 'detail', 'You owe Isola', 'amount', -a.amount, 'pending', false)
        from partner_adjustments a
        where a.partner = v_partner and a.settled_date is null and a.show_to_partner
      ) b)
  );
end $function$;
revoke all on function public.public_partner_portal(text) from public;
grant execute on function public.public_partner_portal(text) to anon, authenticated;
