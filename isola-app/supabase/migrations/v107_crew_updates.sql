-- v107 (12/30/26): updates Mike posts to the crew from a job. NOT APPLIED until Mike says yes.
-- One new table and one new read function. Nothing that exists today is changed.
-- Kept apart from siteline_updates on purpose, so a note for the crew can never show on a client's page.

create table if not exists public.crew_updates (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid not null references public.jobs(id) on delete cascade,
  body       text not null default '',
  photos     jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
  created_at timestamptz not null default now()
);
create index if not exists crew_updates_job on public.crew_updates (job_id, created_at desc);

alter table public.crew_updates enable row level security;
revoke all on public.crew_updates from anon;
drop policy if exists owner_only on public.crew_updates;
create policy owner_only on public.crew_updates for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- What a crew login reads. Same rules as the rest of the crew app: only jobs they're on, and any line that
-- mentions money is dropped (crew_clean).
-- One job: the last 30 days with photos. No job given: the last 3 days on all their jobs, photo counts only.
create or replace function public.crew_update_feed(p_job uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record;
begin
  select * into c from public.crew_ctx();
  if c.role is null then raise exception 'not allowed'; end if;
  if p_job is not null and not public.crew_allowed_job(p_job) then raise exception 'not allowed'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', x.id, 'job_id', x.job_id, 'body', coalesce(public.crew_clean(x.body), ''), 'created_at', x.created_at,
            'photo_count', jsonb_array_length(x.photos),
            'photos', case when p_job is null then '[]'::jsonb else x.photos end) order by x.created_at desc), '[]'::jsonb)
          from (select u.* from public.crew_updates u join public.jobs j on j.id = u.job_id
                 where case when p_job is null
                            then u.created_at > now() - interval '3 days' and j.status not in ('complete','lead') and public.crew_allowed_job(u.job_id)
                            else u.job_id = p_job and u.created_at > now() - interval '30 days' end
                   and (public.crew_clean(u.body) is not null or jsonb_array_length(u.photos) > 0)
                 order by u.created_at desc limit 20) x);
end $$;
revoke all on function public.crew_update_feed(uuid) from public, anon;
grant execute on function public.crew_update_feed(uuid) to authenticated;
