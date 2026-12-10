-- v99: on a partner split job, a set partner_share is the agreed split, not "paid".
-- It now counts on the partner's tab (owed) until partner_paid_date settles it. (Mike's yes, Dec 10)
CREATE OR REPLACE FUNCTION public.partner_statement(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p record; j record; it record;
  lines jsonb; tot numeric; logged numeric; costs numeric; net numeric; share numeric;
  settled boolean; est boolean; price numeric; pct numeric;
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

  return jsonb_build_object('partner', jsonb_build_object('code', p.code, 'name', p.name, 'short_name', p.short_name, 'split_pct', pct),
    'jobs', out_jobs, 'owed_to_partner', open_to_partner, 'net', open_to_partner, 'waiting', waiting);
end $function$;
