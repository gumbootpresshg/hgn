-- HGN account permissions lockdown. Run once in Supabase SQL Editor as an administrator.
-- The transaction rolls back if the verified publisher account cannot be found.
begin;

create table if not exists public.hgn_trusted_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table public.hgn_trusted_staff enable row level security;
revoke all on public.hgn_trusted_staff from public, anon, authenticated;

do $$
declare publisher_id uuid; matches integer;
begin
  select count(*) into matches from auth.users
    where lower(email) = 'brzostowski@gmail.com' and email_confirmed_at is not null;
  if matches <> 1 then
    raise exception 'Expected exactly one verified publisher account for brzostowski@gmail.com; no changes were applied.';
  end if;
  select id into publisher_id from auth.users
    where lower(email) = 'brzostowski@gmail.com' and email_confirmed_at is not null;
  insert into public.hgn_trusted_staff(user_id) values (publisher_id) on conflict (user_id) do nothing;
end $$;

create or replace function public.hgn_is_trusted_staff()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.hgn_trusted_staff where user_id = auth.uid()) $$;
revoke all on function public.hgn_is_trusted_staff() from public, anon;
grant execute on function public.hgn_is_trusted_staff() to authenticated, service_role;

create or replace function public.hgn_guard_profile_fields()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare fields jsonb;
begin
  if auth.role() = 'service_role' or (auth.uid() is not null and public.hgn_is_trusted_staff()) then return new; end if;
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'A reader may only edit their own profile';
  end if;
  fields := to_jsonb(new);
  if tg_op = 'INSERT' then
    if lower(coalesce(fields->>'account_type', 'free_individual')) <> 'free_individual'
      or lower(coalesce(fields->>'is_admin', 'false')) <> 'false'
      or lower(coalesce(fields->>'can_access_publisher_tools', 'false')) <> 'false'
      or lower(coalesce(fields->>'can_manage_content', 'false')) <> 'false'
      or lower(coalesce(fields->>'can_publish', 'false')) <> 'false'
      or lower(coalesce(fields->>'is_publisher', 'false')) <> 'false'
      or lower(coalesce(fields->>'member_badge', 'false')) <> 'false'
      or lower(coalesce(fields->>'verified_plus', 'false')) <> 'false'
      or nullif(fields->>'admin_role', '') is not null
      or nullif(fields->>'role', '') is not null
      or (fields->'roles' is not null and fields->'roles' <> 'null'::jsonb and fields->'roles' <> '[]'::jsonb)
    then raise exception 'Only the publisher may assign account privileges'; end if;
    if lower(coalesce(fields->>'email', '')) <> lower(coalesce(auth.jwt()->>'email', '')) then
      raise exception 'Profile email must match the signed-in account';
    end if;
  elsif (to_jsonb(new) - array['display_name','phone','community','newsletter_opt_in','updated_at'])
      is distinct from (to_jsonb(old) - array['display_name','phone','community','newsletter_opt_in','updated_at']) then
    raise exception 'Only the publisher may change account privileges or account identity';
  end if;
  return new;
end $$;
revoke all on function public.hgn_guard_profile_fields() from public, anon, authenticated;
drop trigger if exists hgn_guard_profile_fields on public.hgn_profiles;
create trigger hgn_guard_profile_fields before insert or update on public.hgn_profiles
for each row execute function public.hgn_guard_profile_fields();

drop policy if exists hgn_profiles_authenticated_read on public.hgn_profiles;
drop policy if exists hgn_profiles_authenticated_insert on public.hgn_profiles;
drop policy if exists hgn_profiles_authenticated_update on public.hgn_profiles;
drop policy if exists hgn_profiles_authenticated_delete on public.hgn_profiles;
drop policy if exists hgn_profiles_owner_read on public.hgn_profiles;
drop policy if exists hgn_profiles_owner_insert on public.hgn_profiles;
drop policy if exists hgn_profiles_owner_update on public.hgn_profiles;
drop policy if exists hgn_profiles_staff_delete on public.hgn_profiles;
create policy hgn_profiles_owner_read on public.hgn_profiles for select to authenticated using (auth.uid() = user_id or public.hgn_is_trusted_staff());
create policy hgn_profiles_owner_insert on public.hgn_profiles for insert to authenticated with check (auth.uid() = user_id or public.hgn_is_trusted_staff());
create policy hgn_profiles_owner_update on public.hgn_profiles for update to authenticated using (auth.uid() = user_id or public.hgn_is_trusted_staff()) with check (auth.uid() = user_id or public.hgn_is_trusted_staff());
create policy hgn_profiles_staff_delete on public.hgn_profiles for delete to authenticated using (public.hgn_is_trusted_staff());

drop policy if exists member_permissions_authenticated_manage on public.member_permissions;
drop policy if exists member_permissions_owner_read on public.member_permissions;
drop policy if exists member_permissions_owner_upsert on public.member_permissions;
drop policy if exists member_permissions_staff_manage on public.member_permissions;
create policy member_permissions_owner_read on public.member_permissions for select to authenticated using (auth.uid() = user_id or public.hgn_is_trusted_staff());
create policy member_permissions_staff_manage on public.member_permissions for all to authenticated using (public.hgn_is_trusted_staff()) with check (public.hgn_is_trusted_staff());

notify pgrst, 'reload schema';
commit;
