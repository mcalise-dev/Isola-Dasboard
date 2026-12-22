-- v105 (Mike, Dec 21): NF's portal shows whether each shared job has been invoiced.
-- A job shows "Paid" once jobs.paid_date is set (with the billed date when known),
-- "Billed" once jobs.invoiced_date is set. Until then it shows "Not billed yet",
-- or the note Mike gives in jobs.partner_billing_note (for example when it will be billed).
-- Text only: no amounts. The note goes through crew_strip_money like the scope.
alter table public.jobs add column if not exists partner_billing_note text;

do $mig$
declare src text; old text; new text;
begin
  src := pg_get_functiondef('public.public_partner_portal(text)'::regprocedure);
  old := '          ''phase'', case j.status when ''complete'' then ''Complete''';
  new := '          ''billing'', case when j.paid_date is not null
                        then jsonb_build_object(''state'', ''paid'', ''text'', ''Paid'', ''date'', j.paid_date, ''billed_date'', j.invoiced_date)
                        when j.invoiced_date is not null
                        then jsonb_build_object(''state'', ''billed'', ''text'', ''Billed'', ''date'', j.invoiced_date)
                        else jsonb_build_object(''state'', ''not_billed'', ''date'', null, ''text'',
                          coalesce(nullif(btrim(public.crew_strip_money(coalesce(j.partner_billing_note, ''''))), ''''), ''Not billed yet'')) end,
          ''phase'', case j.status when ''complete'' then ''Complete''';
  if position(old in src) = 0 then raise exception 'public_partner_portal: phase line not found'; end if;
  if position('''billing''' in src) > 0 then raise exception 'public_partner_portal: billing already present'; end if;
  execute replace(src, old, new);
end $mig$;
