-- v95 (11/29/26): Nature's Frontier Landscaping as a second job partner, set up like THM.
-- Deal (Mike, 11/29): Isola pays Nature's Frontier for the labor and equipment they provide,
-- Mike's own labor is a job cost, and what's left is split 50/50 "after expenses and
-- reimbursements". Same math as a THM split job: partner share = (price − job costs) × 50%,
-- plus their lines paid back on top. Isola always holds the contract on these jobs.
--
-- jobs.partner = 'NF' marks a Nature's Frontier job; jobs.thm_deal ('split' | 'reimburse') and
-- jobs.partner_share are reused as the generic deal / settled share. THM objects are untouched.

create table if not exists public.partners (
  code        text primary key,
  name        text not null,
  short_name  text not null,
  split_pct   numeric not null default 50 check (split_pct >= 0 and split_pct <= 100), -- partner's % of net on a split job
  logo        text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.partners enable row level security;
drop policy if exists owner_only on public.partners;
create policy owner_only on public.partners for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

insert into public.partners (code, name, short_name, split_pct, logo)
values ('NF', 'Nature''s Frontier Landscaping', 'Nature''s Frontier', 50, '/nf-isola.png')
on conflict (code) do nothing;

-- Paid the partner outright for a job (like jobs.thm_paid_date for THM)
alter table public.jobs add column if not exists partner_paid_date date;

-- One line per labor / equipment / truck / materials / other the partner provides on a job
create table if not exists public.partner_job_items (
  id            uuid primary key default gen_random_uuid(),
  partner       text not null references public.partners(code),
  job_id        uuid not null references public.jobs(id) on delete cascade,
  kind          text not null check (kind in ('truck', 'machine', 'labor', 'other')),
  category      text,                      -- 'material' = they paid for materials, reimbursed at cost
  label         text,
  vendor        text,
  status        text not null default 'approved' check (status in ('submitted', 'approved')),
  submitted_by  text,
  unit          text not null default 'hours' check (unit in ('hours', 'days', 'flat')),
  qty           numeric not null default 1,
  rate          numeric not null default 0,
  amount        numeric generated always as (round(qty * rate, 2)) stored,
  entry_date    date default ((now() at time zone 'America/New_York'))::date,
  notes         text,
  sort          integer not null default 0,
  receipt_b64   text,
  receipt_mime  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists partner_job_items_job_idx on public.partner_job_items (job_id);
create index if not exists partner_job_items_partner_idx on public.partner_job_items (partner);
alter table public.partner_job_items enable row level security;
drop policy if exists owner_only on public.partner_job_items;
create policy owner_only on public.partner_job_items for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- Receipt links (like thm_submit_links): a texted link the partner uses to send materials receipts
create table if not exists public.partner_submit_links (
  token         text primary key,
  partner       text not null references public.partners(code),
  label         text,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
alter table public.partner_submit_links enable row level security;
drop policy if exists owner_only on public.partner_submit_links;
create policy owner_only on public.partner_submit_links for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- Every approved partner line is also a job cost (vendor = the partner), so it comes out of
-- net before the split — the "after expenses and reimbursements" part.
alter table public.job_costs add column if not exists partner_item_id uuid
  references public.partner_job_items(id) on delete cascade;
create unique index if not exists job_costs_partner_item_id_key on public.job_costs (partner_item_id);

create or replace function public.partner_item_label(i public.partner_job_items)
returns text language sql stable set search_path to 'public' as $$
  select coalesce((select short_name from partners where code = i.partner), i.partner) || ' '
    || case when i.category = 'material' then 'materials'
            else case i.kind when 'truck' then 'truck' when 'machine' then 'equipment' when 'labor' then 'labor' else 'other' end end
    || coalesce(' (' || nullif(btrim(i.label), '') || ')', '')
    || case when i.unit = 'flat' then '' else ': ' || trim(to_char(i.qty, 'FM999990.##')) || ' ' || i.unit
         || ' @ $' || trim(to_char(i.rate, 'FM999990.00')) end;
$$;

create or replace function public.partner_item_sync_cost()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'DELETE' then
    delete from job_costs where partner_item_id = old.id;
    return old;
  end if;
  -- a receipt the partner sent doesn't count until Mike approves it
  if new.status = 'submitted' then
    delete from job_costs where partner_item_id = new.id;
    return new;
  end if;
  insert into job_costs (job_id, entry_date, vendor, category, amount, notes, paid, partner_item_id)
  values (new.job_id, coalesce(new.entry_date, current_date),
          coalesce((select short_name from partners where code = new.partner), new.partner),
          case when new.category = 'material' then 'Materials' else 'Subcontractor' end,
          new.amount, public.partner_item_label(new) || coalesce(' · ' || nullif(btrim(new.notes), ''), ''),
          true, new.id)
  on conflict (partner_item_id) do update set
    job_id = excluded.job_id, entry_date = excluded.entry_date, vendor = excluded.vendor,
    category = excluded.category, amount = excluded.amount, notes = excluded.notes, updated_at = now();
  return new;
end $$;

drop trigger if exists trg_partner_item_sync on public.partner_job_items;
create trigger trg_partner_item_sync after insert or update or delete on public.partner_job_items
  for each row execute function public.partner_item_sync_cost();

-- Owner statement for one partner: what Isola owes them, job by job (same shape as crew_thm_statement)
create or replace function public.partner_statement(p_code text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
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
        share := j.partner_share; settled := true;
        lines := lines || jsonb_build_object('kind', 'split', 'label', trim(to_char(pct, 'FM990.##')) || '% of net profit',
          'detail', 'Final — settled', 'amount', share, 'estimate', false);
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
      if settled or j.status = 'complete' then tot := tot + share; end if;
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
end $$;
revoke all on function public.partner_statement(text) from public, anon;
grant execute on function public.partner_statement(text) to authenticated;

-- Public receipt link: job names only, then an insert-only receipt that lands as "submitted"
create or replace function public.partner_submit_jobs(p_token text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_partner text; v_name text;
begin
  select l.partner, p.short_name into v_partner, v_name
    from partner_submit_links l join partners p on p.code = l.partner
   where l.token = p_token and l.active and p.active;
  if v_partner is null then
    return jsonb_build_object('ok', false, 'error', 'This link is no longer active.');
  end if;
  return jsonb_build_object('ok', true, 'partner', v_name, 'jobs', coalesce((
    select jsonb_agg(jsonb_build_object('id', j.id, 'name', coalesce(nullif(trim(j.job_name), ''), j.customer), 'location', j.location)
                     order by j.updated_at desc)
      from jobs j
     where j.partner = v_partner
       and (j.status in ('booked','progress','future','awaiting')
            or (j.status = 'complete' and coalesce(j.completed_date, j.updated_at::date) >= current_date - 60))
  ), '[]'::jsonb));
end $$;

create or replace function public.partner_submit(p_token text, p_job_id uuid, p_amount numeric, p_date date, p_vendor text,
  p_what text, p_receipt_b64 text, p_receipt_mime text, p_name text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_partner text; v_name text;
begin
  select l.partner, p.short_name into v_partner, v_name
    from partner_submit_links l join partners p on p.code = l.partner
   where l.token = p_token and l.active and p.active;
  if v_partner is null then
    return jsonb_build_object('ok', false, 'error', 'This link is no longer active.');
  end if;
  if not exists (select 1 from jobs j where j.id = p_job_id and j.partner = v_partner) then
    return jsonb_build_object('ok', false, 'error', 'Pick a job from the list.');
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000 then
    return jsonb_build_object('ok', false, 'error', 'Enter the amount you paid.');
  end if;
  if coalesce(trim(p_what), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Say what you bought.');
  end if;
  if length(coalesce(p_receipt_b64, '')) > 14000000 then
    return jsonb_build_object('ok', false, 'error', 'Receipt photo is too large (10 MB max).');
  end if;

  insert into partner_job_items (partner, job_id, kind, category, label, unit, qty, rate, entry_date, vendor,
                                 receipt_b64, receipt_mime, status, submitted_by, sort)
  values (v_partner, p_job_id, 'other', 'material', left(trim(p_what), 200), 'flat', 1, round(p_amount, 2),
          coalesce(p_date, (now() at time zone 'America/New_York')::date),
          nullif(left(trim(coalesce(p_vendor, '')), 120), ''), nullif(p_receipt_b64, ''), nullif(p_receipt_mime, ''),
          'submitted', coalesce(nullif(left(trim(coalesce(p_name, '')), 60), ''), v_name), 999)
  returning id into v_id;

  update partner_submit_links set last_used_at = now() where token = p_token;

  -- heads-up push to Mike, only where the notifications table exists (a missing table must not
  -- block the receipt; it would have for THM's link, see note in the PR)
  if to_regclass('public.notifications') is not null then
    begin
      execute 'insert into notifications (kind, title, body, url, dedupe_key) values ($1, $2, $3, $4, $5) on conflict (dedupe_key) do nothing'
        using 'partner_material', v_name || ' receipt to approve',
              left(trim(p_what), 80) || ' · $' || to_char(round(p_amount, 2), 'FM999,999,990.00'),
              '/' || lower(v_partner), 'partner_material:' || v_id;
    exception when others then null;
    end;
  end if;

  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.partner_submit_jobs(text) to anon, authenticated;
grant execute on function public.partner_submit(text, uuid, numeric, date, text, text, text, text, text) to anon, authenticated;
