-- v102 (Mike, Dec 11): Homestead water testing card on NF's Financial tab, beside 1400 Oaklawn.
-- Non-split jobs Mike opens to the partner (jobs.partner_show_money, thm_deal not 'split') get a "work" card:
-- the partner's approved entries (labor, materials) and the total Isola owes them. The card is
-- information only: the money is on the running balance through its partner_adjustments row, so
-- it is not counted twice. The customer price is never shown on these cards.
-- partner_statement (Mike's tab): an adjustment tied to a job whose partner entries are already
-- counted on that job is skipped, so Mike's tab does not count it twice either.
-- Both functions are patched in place (they carry the coordinator's Dec 11 wording for negative adjustments).
do $mig$
declare src text; old text; new text;
begin
  -- 1. partner_statement: skip adjustments already counted through the job's own entries
  src := pg_get_functiondef('public.partner_statement(text)'::regprocedure);
  old := 'for a in select * from partner_adjustments where partner = p_code order by';
  new := 'for a in select * from partner_adjustments where partner = p_code
             and not exists (select 1 from jobs jj join partner_job_items ii on ii.job_id = jj.id and ii.partner = p_code
                              where jj.id = partner_adjustments.job_id and jj.partner = p_code and jj.status <> ''lost''
                                and ii.status <> ''submitted'')
           order by';
  if position(old in src) = 0 then raise exception 'partner_statement: adjustment loop not found'; end if;
  execute replace(src, old, new);

  -- 2. public_partner_portal: split cards and balance only for split jobs; add "work" cards
  src := pg_get_functiondef('public.public_partner_portal(text)'::regprocedure);
  old := '        and j.partner_show_money
        and coalesce(j.contract_holder, ''isola'') = ''isola''
        and coalesce(j.status, '''') <> ''lost''
    ) f), ''[]''::jsonb),';
  new := '        and j.partner_show_money and j.thm_deal = ''split''
        and coalesce(j.contract_holder, ''isola'') = ''isola''
        and coalesce(j.status, '''') <> ''lost''
    ) f), ''[]''::jsonb),
    ''work'', coalesce((select jsonb_agg(w.p order by w.rank, w.dt desc) from (
      select
        case when s.paid then 1 else 0 end as rank, coalesce(j.completed_date, j.start_date, j.created_at::date) as dt,
        jsonb_build_object(
          ''id'', j.id,
          ''job_name'', public.crew_strip_money(coalesce(nullif(btrim(j.job_name), ''''), j.location, ''Project'')),
          ''location'', j.location,
          ''lines'', coalesce((select jsonb_agg(jsonb_build_object(
                ''label'', case when i.category = ''material'' then ''Materials''
                                when i.kind = ''machine'' then ''Equipment'' else initcap(i.kind) end,
                ''detail'', case when i.unit = ''flat'' then public.crew_strip_money(coalesce(nullif(btrim(i.label), ''''), ''Flat''))
                                 else (case when i.qty = trunc(i.qty) then trunc(i.qty)::bigint::text else rtrim(i.qty::text, ''0'') end)
                                      || '' '' || i.unit || '' × $'' || trim(to_char(i.rate, ''FM999,990.00'')) end,
                ''amount'', i.amount) order by i.entry_date nulls last, i.sort, i.created_at)
              from partner_job_items i where i.job_id = j.id and i.partner = v_partner and i.status <> ''submitted''), ''[]''::jsonb),
          ''total'', (select coalesce(sum(i.amount), 0) from partner_job_items i
                      where i.job_id = j.id and i.partner = v_partner and i.status <> ''submitted''),
          ''state'', case when s.paid then ''paid'' else ''owed'' end,
          ''paid_date'', s.paid_date
        ) as p
      from jobs j
      cross join lateral (select (j.partner_paid_date is not null or exists (select 1 from partner_adjustments a
                                    where a.job_id = j.id and a.partner = v_partner and a.settled_date is not null)) as paid,
                                 coalesce(j.partner_paid_date, (select max(a.settled_date) from partner_adjustments a
                                    where a.job_id = j.id and a.partner = v_partner)) as paid_date) s
      where j.partner = v_partner
        and j.partner_show_money and coalesce(j.thm_deal, '''') <> ''split''
        and coalesce(j.contract_holder, ''isola'') = ''isola''
        and coalesce(j.status, '''') <> ''lost''
    ) w), ''[]''::jsonb),';
  if position(old in src) = 0 then raise exception 'public_partner_portal: financial block not found'; end if;
  src := replace(src, old, new);
  old := '        where j.partner = v_partner and j.partner_show_money and j.partner_paid_date is null';
  if position(old in src) = 0 then raise exception 'public_partner_portal: balance block not found'; end if;
  src := replace(src, old, '        where j.partner = v_partner and j.partner_show_money and j.thm_deal = ''split'' and j.partner_paid_date is null');
  execute src;
end $mig$;
revoke all on function public.public_partner_portal(text) from public;
grant execute on function public.public_partner_portal(text) to anon, authenticated;
