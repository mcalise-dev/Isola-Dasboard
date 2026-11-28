-- v90: Isola × THM Team Up — Tyler's own page in the crew app.
-- He logs truck, machine, labor and materials on Isola-held THM jobs.
-- Everything lands as "submitted" and counts on nothing until Mike approves it on the THM tab
-- (the existing approve flow flips status to "approved"; the item-sync trigger then books the job cost).
-- Applied in pieces: v90a (read RPCs), v90b (log RPC).

-- v90a ---------------------------------------------------------------
-- Jobs Tyler can log on: Isola holds the contract, THM is on it, not lost.
create or replace function public.crew_thm_log_jobs()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.crew_is_thm() or public.is_owner()) then
    return jsonb_build_object('ok', false, 'error', 'Not available on this login.');
  end if;
  return jsonb_build_object('ok', true, 'preview', not public.crew_is_thm(), 'jobs', coalesce((
    select jsonb_agg(jsonb_build_object('id', j.id, 'name', coalesce(nullif(trim(j.job_name), ''), j.customer),
             'location', j.location, 'status', j.status)
             order by case j.status when 'progress' then 0 when 'booked' then 1 when 'future' then 2 when 'awaiting' then 3 else 4 end,
                      j.updated_at desc)
      from jobs j
     where j.partner = 'THM' and coalesce(j.contract_holder, 'isola') = 'isola' and j.status not in ('lost', 'lead')
  ), '[]'::jsonb));
end $$;

-- Everything Tyler has logged himself (any kind) in the last 120 days, with its status.
create or replace function public.crew_thm_my_logs()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.crew_is_thm() or public.is_owner()) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'job', coalesce(nullif(trim(j.job_name), ''), j.customer),
             'kind', case when i.category = 'material' then 'material' else i.kind end,
             'what', i.label, 'unit', i.unit, 'qty', i.qty, 'rate', i.rate, 'amount', i.amount,
             'date', i.entry_date, 'status', i.status, 'vendor', i.vendor, 'receipt', i.receipt_mime is not null)
             order by i.created_at desc)
      from thm_job_items i join jobs j on j.id = i.job_id
     where i.submitted_by is not null and i.submitted_by <> 'Mike (via Claude)'
       and i.created_at > now() - interval '120 days'
  ), '[]'::jsonb);
end $$;

grant execute on function public.crew_thm_log_jobs() to authenticated;
grant execute on function public.crew_thm_my_logs() to authenticated;

-- v90b ---------------------------------------------------------------
-- Tyler logs one line. Insert-only; always "submitted" until Mike's OK.
create or replace function public.crew_thm_log(
  p_job_id uuid, p_kind text, p_label text, p_unit text, p_qty numeric, p_rate numeric,
  p_date date, p_notes text, p_vendor text, p_receipt_b64 text, p_receipt_mime text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; nm text; k text := lower(coalesce(p_kind, '')); u text := lower(coalesce(p_unit, 'flat'));
        q numeric := p_qty; amt numeric;
begin
  if not public.crew_is_thm() then
    return jsonb_build_object('ok', false, 'error', 'Only the THM login can log here.');
  end if;
  if not exists (select 1 from jobs j where j.id = p_job_id and j.partner = 'THM'
                  and coalesce(j.contract_holder, 'isola') = 'isola' and j.status not in ('lost', 'lead')) then
    return jsonb_build_object('ok', false, 'error', 'Pick a job from the list.');
  end if;
  if k not in ('truck', 'machine', 'labor', 'material', 'other') then
    return jsonb_build_object('ok', false, 'error', 'Pick what you are logging.');
  end if;
  if k = 'material' then u := 'flat'; q := 1; end if;
  if u not in ('hours', 'days', 'flat') then u := 'flat'; end if;
  if u = 'flat' then q := 1; end if;
  if q is null or q <= 0 or q > 1000 then return jsonb_build_object('ok', false, 'error', 'Enter the hours or days.'); end if;
  if p_rate is null or p_rate <= 0 or p_rate > 100000 then return jsonb_build_object('ok', false, 'error', 'Enter the rate or amount.'); end if;
  amt := round(q * p_rate, 2);
  if amt > 100000 then return jsonb_build_object('ok', false, 'error', 'That total looks too high.'); end if;
  if k = 'material' and coalesce(trim(p_label), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Say what you bought.');
  end if;
  if length(coalesce(p_receipt_b64, '')) > 14000000 then
    return jsonb_build_object('ok', false, 'error', 'Receipt photo is too large (10 MB max).');
  end if;

  select w.name into nm from app_users u2 join workers w on w.id = u2.worker_id where u2.user_id = auth.uid();

  insert into thm_job_items (job_id, kind, category, label, unit, qty, rate, entry_date, notes, vendor,
                             receipt_b64, receipt_mime, status, submitted_by, sort)
  values (p_job_id, case when k = 'material' then 'other' else k end,
          case when k = 'material' then 'material' else null end,
          nullif(left(trim(coalesce(p_label, '')), 200), ''), u, q, round(p_rate, 2),
          coalesce(p_date, (now() at time zone 'America/New_York')::date),
          nullif(left(trim(coalesce(p_notes, '')), 500), ''),
          nullif(left(trim(coalesce(p_vendor, '')), 120), ''),
          nullif(p_receipt_b64, ''), nullif(p_receipt_mime, ''),
          'submitted', coalesce(nm, 'Tyler'), 999)
  returning id into v_id;

  insert into notifications (kind, title, body, url, dedupe_key)
  values ('thm_material', 'THM Team Up — new line to approve',
          push_job_label(p_job_id) || ' — ' || push_money(amt) || ' · ' ||
            initcap(k) || coalesce(' · ' || nullif(left(trim(coalesce(p_label, '')), 60), ''), ''),
          '/thm', 'thm_log:' || v_id)
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'id', v_id, 'amount', amt);
end $$;

grant execute on function public.crew_thm_log(uuid, text, text, text, numeric, numeric, date, text, text, text, text) to authenticated;
