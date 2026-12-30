-- v108 (12/30/26): one crew page, one login each. NOT APPLIED until Mike says yes.
-- 1. A way for the crew-accounts server function (and nothing else) to end a person's sign-ins, so a new
--    password also signs out their old phones.
-- 2. The PIN time clock is gone from the app, so its functions stop answering people who aren't signed in.
--    crew_punch_out stays for signed-in use: Mike's own "Clock out" button on Crew & time runs through it.
-- To undo part 2: grant execute on those functions to anon again.

create or replace function public.end_crew_sessions(p_user uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  -- crew logins only; the owner's own sign-ins can't be ended through here
  if not exists (select 1 from public.app_users a where a.user_id = p_user and a.role = 'crew') then
    raise exception 'not a crew login';
  end if;
  delete from auth.sessions s where s.user_id = p_user;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.end_crew_sessions(uuid) from public, anon, authenticated;
grant execute on function public.end_crew_sessions(uuid) to service_role;

revoke execute on function public.crew_state(text) from public, anon;
revoke execute on function public.crew_owed(text) from public, anon;
revoke execute on function public.crew_punch_in(text, uuid, text) from public, anon;
revoke execute on function public.crew_punch_out(text, text) from public, anon;
