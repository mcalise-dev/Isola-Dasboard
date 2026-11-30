-- v98 (11/30/26): running balance between Isola and a job partner (Nature's Frontier), on Mike's
-- partner tab and on the partner's dashboard (Mike 11/30: "once we complete jobs ... let there be a
-- running balance of what is owed and what was paid and have it be recorded, and when it was paid").
--   * A job goes on the balance when it's complete (or its final split is set): what Isola owes the
--     partner on it = their split of the net + their approved labor / equipment / materials.
--     Jobs still going and entries waiting for Mike's OK are not on it.
--   * Payments are recorded by Mike on his tab (amount, date, which way, note). The partner sees them
--     read-only on their dashboard.
--   * The partner's dashboard shows only the balance, the amount owed per finished job, and the
--     payments: never the job price, costs, the split math or commissions.

create table if not exists public.partner_payments (
  id          uuid primary key default gen_random_uuid(),
  partner     text not null references public.partners(code),
  paid_date   date not null,
  amount      numeric(12,2) not null check (amount > 0),
  direction   text not null default 'to_partner' check (direction in ('to_partner', 'from_partner')),
  method      text,
  note        text,
  job_id      uuid references public.jobs(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists partner_payments_partner_idx on public.partner_payments(partner, paid_date);
alter table public.partner_payments enable row level security;
drop policy if exists owner_only on public.partner_payments;
create policy owner_only on public.partner_payments for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- What Isola owes the partner on one job: same math as partner_statement (their % of net, using
-- the final partner_share when set, plus their approved lines). Internal: no direct grants.
create or replace function public.partner_job_owed(p_job_id uuid)
returns numeric language plpgsql stable security definer set search_path to 'public' as $$
declare j record; pct numeric; logged numeric; share numeric := 0; items numeric;
begin
  select * into j from jobs where id = p_job_id;
  if not found or j.partner is null then return 0; end if;
  select coalesce(split_pct, 50) into pct from partners where code = j.partner;
  if j.thm_deal = 'split' then
    if j.partner_share is not null then
      share := j.partner_share;
    else
      select coalesce(sum(amount), 0) into logged from job_costs
       where job_id = j.id and coalesce(status, 'ok') <> 'pending';
      share := round((coalesce(j.price_amount, 0) - logged) * coalesce(pct, 50) / 100, 2);
    end if;
  end if;
  select coalesce(sum(amount), 0) into items from partner_job_items
   where job_id = j.id and partner = j.partner and status = 'approved';
  return round(share + items, 2);
end $$;
revoke all on function public.partner_job_owed(uuid) from public, anon, authenticated;

-- The ledger, oldest first, with a running balance (+ = Isola owes the partner). Internal.
create or replace function public.partner_ledger_data(p_code text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r record; bal numeric := 0; owed numeric := 0; paid_out numeric := 0; paid_in numeric := 0;
        rows jsonb := '[]'::jsonb; amt numeric;
begin
  for r in
    select * from (
      select 'job'::text as kind, coalesce(j.completed_date, j.updated_at::date) as d, j.created_at as t,
             j.id as job_id, public.crew_strip_money(coalesce(nullif(btrim(j.job_name), ''), j.location, 'Job')) as label,
             public.partner_job_owed(j.id) as amount, null::text as direction, null::text as note, null::uuid as pay_id
        from jobs j
       where j.partner = p_code and coalesce(j.contract_holder, 'isola') = 'isola'
         and coalesce(j.status, '') <> 'lost'
         and (j.status = 'complete' or j.partner_share is not null)
      union all
      select 'payment', p.paid_date, p.created_at, p.job_id,
             coalesce((select public.crew_strip_money(coalesce(nullif(btrim(j.job_name), ''), j.location)) from jobs j where j.id = p.job_id), ''),
             p.amount, p.direction, concat_ws(' · ', nullif(btrim(p.method), ''), nullif(btrim(p.note), '')), p.id
        from partner_payments p
       where p.partner = p_code
    ) x
    order by d nulls last, case kind when 'job' then 0 else 1 end, t
  loop
    if r.kind = 'job' then
      amt := r.amount; owed := owed + amt;
    elsif r.direction = 'to_partner' then
      amt := -r.amount; paid_out := paid_out + r.amount;
    else
      amt := r.amount; paid_in := paid_in + r.amount;
    end if;
    bal := bal + amt;
    rows := rows || jsonb_build_object('kind', r.kind, 'date', r.d, 'job_id', r.job_id, 'label', r.label,
      'direction', r.direction, 'note', nullif(r.note, ''), 'amount', r.amount, 'change', amt, 'balance', bal, 'id', r.pay_id);
  end loop;
  return jsonb_build_object('owed', owed, 'paid_to_partner', paid_out, 'paid_by_partner', paid_in,
    'balance', round(bal, 2), 'rows', rows);
end $$;
revoke all on function public.partner_ledger_data(text) from public, anon, authenticated;

-- Mike's tab (owner only)
create or replace function public.partner_ledger(p_code text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_owner() then return null; end if;
  return public.partner_ledger_data(p_code);
end $$;
revoke all on function public.partner_ledger(text) from public, anon;
grant execute on function public.partner_ledger(text) to authenticated;

-- The partner's dashboard: v97 + 'ledger' (balance, owed per finished job, payments with dates)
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
    'ledger', public.partner_ledger_data(v_partner),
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
    ) x), '[]'::jsonb));
end $$;
revoke all on function public.public_partner_portal(text) from public;
grant execute on function public.public_partner_portal(text) to anon, authenticated;
