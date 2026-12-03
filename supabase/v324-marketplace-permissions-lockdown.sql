-- Marketplace permissions lockdown. Run in the HGN Supabase SQL Editor after
-- confirming the verified publisher was installed by v323. This does not
-- change or delete listing records or touch policies for other media buckets.
begin;

do $$
begin
  if to_regprocedure('public.hgn_is_trusted_staff()') is null then
    raise exception 'Run the account permissions lockdown (v323) first.';
  end if;
  if not exists (select 1 from public.hgn_trusted_staff s join auth.users u on u.id = s.user_id where lower(u.email) = 'brzostowski@gmail.com' and u.email_confirmed_at is not null) then
    raise exception 'The verified publisher is not in hgn_trusted_staff; no changes were applied.';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'classifieds' and column_name = 'review_reason') then
    raise exception 'Marketplace safety review (v319) is missing; no changes were applied.';
  end if;
end $$;

-- All policies found in the production policy inventory for these two tables.
-- Stop if there are unexpected policies: an overlooked permissive policy
-- would otherwise silently undo the intended protections.
do $$
declare unexpected text;
begin
  select string_agg(tablename || ': ' || policyname, ', ') into unexpected
  from pg_policies where schemaname = 'public' and (
    (tablename = 'classifieds' and policyname <> all(array[
      'Anyone submit classifieds','Approved classifieds public','Editors manage classifieds',
      'Editors read classifieds','Editors update classifieds','authenticated_moderate_classifieds',
      'authenticated_review_classifieds','classifieds_authenticated_manage',
      'classifieds_owner_delete_own','classifieds_owner_insert_own','classifieds_owner_read_own',
      'classifieds_owner_update_own','classifieds_public_insert','classifieds_public_read_approved',
      'public_insert_classifieds','public_read_approved_classifieds',
      'hgn_marketplace_read','hgn_marketplace_public_read','hgn_marketplace_member_read','hgn_marketplace_insert','hgn_marketplace_update','hgn_marketplace_delete'
    ])) or (tablename = 'classified_settings' and policyname <> all(array[
      'classified_settings_authenticated_manage','classified_settings_public_read',
      'hgn_marketplace_settings_read','hgn_marketplace_settings_public_read','hgn_marketplace_settings_member_read','hgn_marketplace_settings_staff'
    ]))
  );
  if unexpected is not null then raise exception 'Unexpected policies need review: %', unexpected; end if;
end $$;

do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' and tablename in ('classifieds', 'classified_settings') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.classifieds enable row level security;
alter table public.classified_settings enable row level security;

create policy hgn_marketplace_public_read on public.classifieds for select to anon, authenticated
  using (deleted_at is null and lower(coalesce(status, '')) in ('approved','published','public','live','active'));
create policy hgn_marketplace_member_read on public.classifieds for select to authenticated
  using (user_id = auth.uid() or public.hgn_is_trusted_staff());
create policy hgn_marketplace_insert on public.classifieds for insert to authenticated
  with check (user_id = auth.uid() or public.hgn_is_trusted_staff());
create policy hgn_marketplace_update on public.classifieds for update to authenticated
  using (user_id = auth.uid() or public.hgn_is_trusted_staff())
  with check (user_id = auth.uid() or public.hgn_is_trusted_staff());
create policy hgn_marketplace_delete on public.classifieds for delete to authenticated
  using (public.hgn_is_trusted_staff());

-- Readers need to see inactive category settings too, so hidden categories
-- stay hidden. Safety keywords and other internal settings remain staff-only.
create policy hgn_marketplace_settings_public_read on public.classified_settings for select to anon, authenticated
  using (setting_type in ('town','marketplace_category'));
create policy hgn_marketplace_settings_member_read on public.classified_settings for select to authenticated
  using (public.hgn_is_trusted_staff());
create policy hgn_marketplace_settings_staff on public.classified_settings for all to authenticated
  using (public.hgn_is_trusted_staff()) with check (public.hgn_is_trusted_staff());

-- The trigger owns moderation fields. Merely bypassing the web UI cannot
-- approve, feature, transfer, or rewrite someone else's listing.
create or replace function public.hgn_marketplace_guard_and_review()
returns trigger language plpgsql security definer set search_path = '' as $$
declare matched text;
begin
  if auth.role() = 'service_role' or (auth.uid() is not null and public.hgn_is_trusted_staff()) then return new; end if;
  if auth.uid() is null or new.user_id is distinct from auth.uid() then raise exception 'You may only manage your own listings'; end if;
  if tg_op = 'INSERT' then
    if coalesce(new.is_featured, false) or new.deleted_at is not null or new.sold_at is not null
      or nullif(to_jsonb(new)->>'admin_notes', '') is not null then
      raise exception 'Only staff may set moderation fields';
    end if;
    if lower(coalesce(new.owner_email, '')) <> lower(coalesce(auth.jwt()->>'email', '')) then raise exception 'Owner email must match your account'; end if;
  else
    if old.user_id is distinct from auth.uid() then raise exception 'You may only manage your own listings'; end if;
    if (to_jsonb(new) - array['title','description','price','price_amount','contact_email','phone','updated_at','deleted_at','sold_at','status','review_reason'])
      is distinct from (to_jsonb(old) - array['title','description','price','price_amount','contact_email','phone','updated_at','deleted_at','sold_at','status','review_reason']) then
      raise exception 'That listing field cannot be changed by the seller';
    end if;
    if new.deleted_at is distinct from old.deleted_at and new.deleted_at is null then raise exception 'Removed listings cannot be restored here'; end if;
    if new.sold_at is distinct from old.sold_at and new.status <> 'sold' then raise exception 'Invalid sold status'; end if;
    if new.status is distinct from old.status and new.status <> 'sold' then raise exception 'Only staff may change that status'; end if;
    if new.status is distinct from old.status and (new.title is distinct from old.title or new.description is distinct from old.description) then raise exception 'Change the listing and its status separately'; end if;
    if new.review_reason is distinct from old.review_reason then raise exception 'Only the safety system may change the review reason'; end if;
    if (new.title is distinct from old.title or new.description is distinct from old.description)
      and lower(coalesce(old.status, '')) not in ('active','approved','published','public','live','pending') then
      raise exception 'This closed listing cannot be edited';
    end if;
  end if;
  if (tg_op = 'INSERT' or (tg_op = 'UPDATE' and (new.contact_email is distinct from old.contact_email or new.phone is distinct from old.phone)))
    and nullif(trim(coalesce(new.contact_email, '')), '') is null and nullif(trim(coalesce(new.phone, '')), '') is null then raise exception 'A contact email or phone number is required'; end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and (new.title is distinct from old.title or new.description is distinct from old.description)) then
    select label into matched from public.classified_settings
    where setting_type = 'marketplace_review_keyword' and is_active = true and length(trim(label)) > 0
      and lower(coalesce(new.title, '') || ' ' || coalesce(new.description, '')) like '%' || lower(trim(label)) || '%'
    order by sort_order asc, created_at asc limit 1;
    if matched is null then new.status := 'active'; new.review_reason := null;
    else new.status := 'pending'; new.review_reason := 'Safety keyword: ' || matched; end if;
  end if;
  return new;
end $$;
revoke all on function public.hgn_marketplace_guard_and_review() from public, anon, authenticated;
drop trigger if exists trg_hgn_marketplace_auto_publish on public.classifieds;
drop trigger if exists trg_hgn_marketplace_guard_and_review on public.classifieds;
create trigger trg_hgn_marketplace_guard_and_review before insert or update on public.classifieds
  for each row execute function public.hgn_marketplace_guard_and_review();

-- Uploads must go in the signed-in reader's own folder. Existing files remain.
drop policy if exists marketplace_photos_authenticated_upload on storage.objects;
create policy marketplace_photos_authenticated_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'marketplace-photos' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
commit;
