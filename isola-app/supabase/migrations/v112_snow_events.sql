-- v112 (12/30/26): each snow or salt event on the THM tab has a name, and Mike types its commission in himself.
-- event = the storm an entry belongs to ("Salt Event 1"). One commission per storm per season (July to June),
-- so it can only count once. No commission row = not entered yet. 0 is allowed: a storm that paid none.
-- Mike's snow rate is $35 (was $30). Still owner-only, and crew_thm_statement() still never reads this table.
alter table public.thm_snow_entries add column if not exists event text;
update public.thm_snow_entries
   set event = case when note like '% · %' then split_part(note, ' · ', 1) else 'Snow ' || to_char(entry_date, 'FMMon FMDD') end,
       note  = case when note like '% · %' then substr(note, strpos(note, ' · ') + 3) else note end
 where event is null;
alter table public.thm_snow_entries
  alter column event set not null,
  alter column rate set default 35,
  add constraint thm_snow_entries_event_named check (event = btrim(event) and event <> ''),
  drop constraint thm_snow_entries_shape,
  add constraint thm_snow_entries_shape check (
    (kind = 'hours' and hours is not null and hours > 0 and rate is not null and rate > 0 and commission is null)
    or (kind = 'commission' and commission is not null and commission >= 0 and hours is null)
  );
create unique index if not exists thm_snow_one_commission
  on public.thm_snow_entries (event, (extract(year from entry_date + interval '6 months')))
  where kind = 'commission';

-- Add hours:  insert into thm_snow_entries (event, entry_date, kind, hours, note) values ('Salt Event 2', '2027-01-05', 'hours', 6, '11 PM to 5 AM');
-- The commission box shows up under the storm by itself. Mike fills it in on the THM tab.
