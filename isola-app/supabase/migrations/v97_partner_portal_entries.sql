-- v97 (11/30/26): on the Isola Nature's Frontier Job Dashboard, the partner can open a job and put
-- in their own costs on it (Mike 11/30: "the hours of his guys, material purchased, labor, truck,
-- machine"), with a receipt photo. Every entry lands as "submitted" on Mike's partner tab and counts
-- on nothing (no job cost, no tab, no split) until Mike approves it there, where he can fix the rate.
-- The dashboard shows back only what the partner themselves sent (submitted_by set), never Mike's
-- own lines, the job price, Isola costs, the split or commissions.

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
          -- only what THEY sent on this job (their own hours and amounts)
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
    ) x), '[]'::jsonb));
end $$;
revoke all on function public.public_partner_portal(text) from public;
grant execute on function public.public_partner_portal(text) to anon, authenticated;

-- One entry from the dashboard: crew hours (labor), machine, truck, materials or other.
-- p_rate is optional for hours/days (Mike fills it in on approval); materials/other take the amount.
create or replace function public.partner_portal_add(p_token text, p_job_id uuid, p_kind text, p_label text,
  p_unit text, p_qty numeric, p_rate numeric, p_date date, p_vendor text, p_notes text,
  p_receipt_b64 text, p_receipt_mime text, p_name text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_partner text; v_name text; v_kind text; v_cat text; v_unit text; v_qty numeric; v_rate numeric;
        v_what text; v_body text;
begin
  select l.partner, p.short_name into v_partner, v_name
    from partner_portal_links l join partners p on p.code = l.partner
   where l.token = p_token and l.active and p.active;
  if v_partner is null then
    return jsonb_build_object('ok', false, 'error', 'This link is no longer active.');
  end if;
  if not exists (select 1 from jobs j where j.id = p_job_id and j.partner = v_partner
                   and coalesce(j.contract_holder, 'isola') = 'isola' and coalesce(j.status, '') <> 'lost') then
    return jsonb_build_object('ok', false, 'error', 'That job is not on this dashboard.');
  end if;
  if p_kind not in ('labor', 'machine', 'truck', 'material', 'other') then
    return jsonb_build_object('ok', false, 'error', 'Pick what you are adding.');
  end if;
  if length(coalesce(p_receipt_b64, '')) > 14000000 then
    return jsonb_build_object('ok', false, 'error', 'Receipt photo is too large (10 MB max).');
  end if;

  v_what := nullif(left(btrim(coalesce(p_label, '')), 200), '');
  if p_kind in ('material', 'other') then
    v_kind := 'other'; v_cat := case when p_kind = 'material' then 'material' end;
    v_unit := 'flat'; v_qty := 1; v_rate := round(coalesce(p_rate, 0), 2);
    if v_what is null then
      return jsonb_build_object('ok', false, 'error', 'Say what it was for.');
    end if;
    if v_rate <= 0 or v_rate > 100000 then
      return jsonb_build_object('ok', false, 'error', 'Enter the amount you paid.');
    end if;
  else
    v_kind := p_kind; v_cat := null;
    v_unit := case when p_unit in ('hours', 'days') then p_unit else case when p_kind = 'labor' then 'hours' else 'days' end end;
    v_qty := round(coalesce(p_qty, 0), 2); v_rate := round(coalesce(p_rate, 0), 2);
    if v_qty <= 0 or v_qty > 1000 then
      return jsonb_build_object('ok', false, 'error', 'Enter how many ' || v_unit || '.');
    end if;
    if v_rate < 0 or v_rate > 100000 then
      return jsonb_build_object('ok', false, 'error', 'Check the rate.');
    end if;
  end if;

  insert into partner_job_items (partner, job_id, kind, category, label, unit, qty, rate, entry_date, vendor, notes,
                                 receipt_b64, receipt_mime, status, submitted_by, sort)
  values (v_partner, p_job_id, v_kind, v_cat, v_what, v_unit, v_qty, v_rate,
          coalesce(p_date, (now() at time zone 'America/New_York')::date),
          nullif(left(btrim(coalesce(p_vendor, '')), 120), ''), nullif(left(btrim(coalesce(p_notes, '')), 500), ''),
          nullif(p_receipt_b64, ''), nullif(p_receipt_mime, ''),
          'submitted', coalesce(nullif(left(btrim(coalesce(p_name, '')), 60), ''), v_name), 999)
  returning id into v_id;

  if to_regclass('public.notifications') is not null then
    v_body := case when v_unit = 'flat'
                then coalesce(v_what, 'Materials') || ' · $' || to_char(v_rate, 'FM999,999,990.00')
                else (case p_kind when 'labor' then 'Crew' when 'machine' then 'Machine' else 'Truck' end)
                     || coalesce(' (' || v_what || ')', '') || ' · ' || trim(to_char(v_qty, 'FM99990.##')) || ' ' || v_unit end;
    begin
      execute 'insert into notifications (kind, title, body, url, dedupe_key) values ($1, $2, $3, $4, $5) on conflict (dedupe_key) do nothing'
        using 'partner_material', v_name || ' entry to approve', left(v_body, 120),
              '/' || lower(v_partner), 'partner_item:' || v_id;
    exception when others then null;
    end;
  end if;

  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.partner_portal_add(text, uuid, text, text, text, numeric, numeric, date, text, text, text, text, text) from public;
grant execute on function public.partner_portal_add(text, uuid, text, text, text, numeric, numeric, date, text, text, text, text, text) to anon, authenticated;
