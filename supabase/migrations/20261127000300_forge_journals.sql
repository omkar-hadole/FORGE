begin;

create table if not exists public.forge_journals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  journal jsonb not null check (
    jsonb_typeof(journal) = 'object' and journal @> '{"version":1}'::jsonb
    and coalesce(jsonb_typeof(journal->'checks'), '') = 'object'
    and coalesce(jsonb_typeof(journal->'sessions'), '') = 'object'
    and coalesce(jsonb_typeof(journal->'bodyWeights'), 'object') = 'object'
  )
);

alter table public.forge_journals enable row level security;
revoke all privileges on public.forge_journals from public, anon, authenticated;
grant select, insert on public.forge_journals to authenticated;
grant update (journal, revision) on public.forge_journals to authenticated;

drop policy if exists "Read own FORGE journal" on public.forge_journals;
create policy "Read own FORGE journal" on public.forge_journals
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Create own FORGE journal" on public.forge_journals;
create policy "Create own FORGE journal" on public.forge_journals
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Update own FORGE journal" on public.forge_journals;
create policy "Update own FORGE journal" on public.forge_journals
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- A dashboard-friendly daily view with the same account-level access rules as the journal.
create or replace view public.forge_daily_log
with (security_invoker = true) as
select
  account.user_id,
  dates.day::date as day,
  (account.journal->'checks'->dates.day->>'creatine')::boolean as creatine,
  (account.journal->'checks'->dates.day->>'protein')::boolean as protein,
  (account.journal->'bodyWeights'->>dates.day)::numeric as body_weight_kg,
  account.journal->'checks'->dates.day as habit_check_ins,
  account.journal->'sessions'->dates.day->'plan'->>'name' as workout_name,
  account.journal->'sessions'->dates.day->'sets' as workout_sets
from public.forge_journals account
cross join lateral (
  select jsonb_object_keys(account.journal->'checks') as day
  union select jsonb_object_keys(account.journal->'sessions')
  union select jsonb_object_keys(account.journal->'bodyWeights')
) dates;

revoke all privileges on public.forge_daily_log from public, anon, authenticated;
grant select on public.forge_daily_log to authenticated;

commit;
