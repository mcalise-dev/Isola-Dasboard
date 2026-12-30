-- v111 (12/30/26): shift notes, and logging when the sander is emptied.
alter table public.snowlog_shifts add column if not exists notes text;
alter table public.snowlog_logs drop constraint snowlog_logs_kind_check, drop constraint snowlog_logs_check;
alter table public.snowlog_logs
  add constraint snowlog_logs_kind_check check (kind in ('salt_lot','salt_walk','clear_lot','clear_walk','fill_sander','load_bags','empty_sander')),
  add constraint snowlog_logs_check check ((kind in ('fill_sander','load_bags','empty_sander')) = (site_id is null));
