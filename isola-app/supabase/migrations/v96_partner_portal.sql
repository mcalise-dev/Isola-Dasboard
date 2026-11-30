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

-- What the partner sees as the job's scope, kept apart from scope_of_work (which the customer's
-- proposal and SiteLine pages show), so a partner-side wording never changes a customer page.
alter table public.jobs add column if not exists partner_scope text;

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
          -- only the receipts THEY sent on this job (their own amounts), so they can see what Mike has
          'receipts', coalesce((select jsonb_agg(jsonb_build_object(
                'date', i.entry_date, 'what', i.label, 'vendor', i.vendor, 'amount', i.amount,
                'status', i.status, 'photo', i.receipt_b64 is not null)
                order by i.entry_date desc, i.created_at desc)
              from partner_job_items i
             where i.job_id = j.id and i.partner = v_partner and i.category = 'material'), '[]'::jsonb)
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

-- Receipts from the portal (Mike 11/30: "allow him to also upload any receipts ... to the job").
-- Same as the v95 receipt link: insert-only, lands as "submitted" and counts on nothing until
-- Mike approves it on the partner tab. Only for a job this portal shows.
create or replace function public.partner_portal_submit(p_token text, p_job_id uuid, p_amount numeric, p_date date,
  p_vendor text, p_what text, p_receipt_b64 text, p_receipt_mime text, p_name text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_partner text; v_name text;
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
revoke all on function public.partner_portal_submit(text, uuid, numeric, date, text, text, text, text, text) from public;
grant execute on function public.partner_portal_submit(text, uuid, numeric, date, text, text, text, text, text) to anon, authenticated;

-- Mike 11/30: new Isola × Nature's Frontier "Partnership Dashboard" logo for the tab and their dashboard
update public.partners set logo = '/nf-isola-partnership.png' where code = 'NF';
