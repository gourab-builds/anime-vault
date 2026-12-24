begin;
create schema if not exists vault_private;
revoke all on schema vault_private from public, anon, authenticated;
create table vault_private.owner_accounts (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
alter table vault_private.owner_accounts enable row level security;
revoke all on vault_private.owner_accounts from public, anon, authenticated;
grant usage on schema vault_private to authenticated;
grant select on vault_private.owner_accounts to authenticated;
create policy "owner can see own allowlist row" on vault_private.owner_accounts
  for select to authenticated using (user_id = (select auth.uid()));

create table public.anime_entries (
 id text primary key check (char_length(id) between 1 and 100),
 position bigint not null default 0,
 payload jsonb not null,
 revision bigint not null default 1,
 constraint valid_anime_payload check (
   jsonb_typeof(payload) = 'object'
   and payload ?& array['id','title','category','current','total','date','poster','notes']
   and payload->>'id' = id
   and jsonb_typeof(payload->'title') = 'string'
   and char_length(payload->>'title') between 1 and 600
   and payload->>'category' in ('Watching','Completed','On Hold','Planned','Upcoming')
   and jsonb_typeof(payload->'total') = 'number'
   and (payload->>'total')::numeric between 0 and 10000
   and trunc((payload->>'total')::numeric) = (payload->>'total')::numeric
   and (payload->'current' = 'null'::jsonb or 
        (jsonb_typeof(payload->'current') = 'number' and (payload->>'current')::numeric between 0 and 10000
         and trunc((payload->>'current')::numeric) = (payload->>'current')::numeric
         and ((payload->>'total')::numeric=0 or (payload->>'current')::numeric <= (payload->>'total')::numeric)))
   and jsonb_typeof(payload->'date')='string' and (payload->>'date'='' or payload->>'date' ~ '^\d{4}-\d{2}-\d{2}$')
   and jsonb_typeof(payload->'poster')='string' and char_length(payload->>'poster')<=2000
   and jsonb_typeof(payload->'notes')='string' and char_length(payload->>'notes')<=3000
   and octet_length(payload::text) <= 24000
 )
);
create index anime_entries_position_idx on public.anime_entries (position,id);
alter table public.anime_entries enable row level security;
revoke all on public.anime_entries from public, anon, authenticated;
grant select on public.anime_entries to anon,authenticated;
grant insert,update,delete on public.anime_entries to authenticated;

create policy "public collection read" on public.anime_entries
 for select to anon,authenticated using (true);
create policy "verified owner inserts" on public.anime_entries
 for insert to authenticated with check (
  (select auth.jwt()->>'aal') = 'aal2' and
  exists (select 1 from vault_private.owner_accounts where user_id = (select auth.uid()))
 );
create policy "verified owner updates" on public.anime_entries
 for update to authenticated using (
  (select auth.jwt()->>'aal') = 'aal2' and
  exists (select 1 from vault_private.owner_accounts where user_id = (select auth.uid()))
 ) with check (
  (select auth.jwt()->>'aal') = 'aal2' and
  exists (select 1 from vault_private.owner_accounts where user_id = (select auth.uid()))
 );
create policy "verified owner deletes" on public.anime_entries
 for delete to authenticated using (
  (select auth.jwt()->>'aal') = 'aal2' and
  exists (select 1 from vault_private.owner_accounts where user_id = (select auth.uid()))
 );
create function public.vault_owner_verified() returns boolean
 language sql stable security invoker set search_path = ''
 as $$ select coalesce((select auth.jwt()->>'aal')='aal2',false)
 and exists(select 1 from vault_private.owner_accounts where user_id=(select auth.uid())) $$;
revoke all on function public.vault_owner_verified() from public, anon, authenticated;
grant execute on function public.vault_owner_verified() to authenticated;
commit;
