-- Device-scoped queue. Only the trusted sender can read browser endpoints.
create table if not exists public.forge_push_devices (
  id text primary key, endpoint text not null unique, revision bigint not null,
  device jsonb not null, due bigint not null
);
alter table public.forge_push_devices enable row level security;
revoke all on public.forge_push_devices from public, anon, authenticated;
grant select, insert, update, delete on public.forge_push_devices to service_role;
create index if not exists forge_push_due on public.forge_push_devices(due);

-- Configure forge_app_url and forge_cron_secret in Supabase Vault before enabling delivery.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create or replace function public.forge_dispatch_due() returns void
language plpgsql security definer set search_path='' as $$
declare app_url text; dispatch_secret text;
begin
  if not exists(select 1 from public.forge_push_devices where due <= extract(epoch from clock_timestamp())*1000) then return; end if;
  select decrypted_secret into app_url from vault.decrypted_secrets where name='forge_app_url';
  select decrypted_secret into dispatch_secret from vault.decrypted_secrets where name='forge_cron_secret';
  if app_url is null or dispatch_secret is null then return; end if;
  perform net.http_post(url:=rtrim(app_url,'/')||'/api/reminders/dispatch',
    headers:=jsonb_build_object('Authorization','Bearer '||dispatch_secret),body:='{}'::jsonb,timeout_milliseconds:=15000);
end;
$$;
revoke all on function public.forge_dispatch_due() from public, anon, authenticated;
select cron.schedule('forge-due-notifications','5 seconds','select public.forge_dispatch_due()');

-- Bound the history for this high-frequency job on the free database.
select cron.schedule('forge-prune-notification-cron-history','17 3 * * *',
  $$delete from cron.job_run_details where jobid=(select jobid from cron.job where jobname='forge-due-notifications') and end_time < now()-interval '1 day'$$);
