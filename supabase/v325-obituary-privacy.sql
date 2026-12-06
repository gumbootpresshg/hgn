-- Deploy the compatible application code first, then run in HGN Supabase.
-- This transaction does not delete or modify obituary records.
begin;
do $$
declare unknown_policies text;
begin
  if to_regprocedure('public.hgn_is_trusted_staff()') is null then raise exception 'The trusted-staff setup is required.'; end if;
  if not exists (select 1 from public.hgn_trusted_staff s join auth.users u on s.user_id=u.id where lower(u.email)='brzostowski@gmail.com' and u.email_confirmed_at is not null) then raise exception 'Verified publisher is not in the trusted-staff registry.'; end if;
  select string_agg(policyname, ', ') into unknown_policies from pg_policies where schemaname='public' and tablename='obituaries' and policyname <> all(array['Anyone can read notices','Authenticated can manage notices','obituaries_authenticated_manage','obituaries_public_read','hgn_obituaries_staff','hgn_obituaries_guest_insert']);
  if unknown_policies is not null then raise exception 'Unexpected obituary policies require review: %', unknown_policies; end if;
end $$;

-- The view intentionally excludes family contacts, payment and internal data.
create or replace view public.hgn_public_obituaries with (security_barrier=true) as
select id, name, full_name, title, dates, birth_date, death_date, tribute, details, notice, message, service_details, photo_url, image_url, community, slug, published_at, created_at, status
from public.obituaries where lower(coalesce(status,'')) in ('published','approved','public','live','active');
revoke all on public.hgn_public_obituaries from public, anon, authenticated;
grant select on public.hgn_public_obituaries to anon, authenticated;

drop policy if exists "Anyone can read notices" on public.obituaries;
drop policy if exists "Authenticated can manage notices" on public.obituaries;
drop policy if exists obituaries_authenticated_manage on public.obituaries;
drop policy if exists obituaries_public_read on public.obituaries;
drop policy if exists hgn_obituaries_staff on public.obituaries;
drop policy if exists hgn_obituaries_guest_insert on public.obituaries;
alter table public.obituaries enable row level security;
create policy hgn_obituaries_staff on public.obituaries for all to authenticated
using (public.hgn_is_trusted_staff()) with check (public.hgn_is_trusted_staff());
create policy hgn_obituaries_guest_insert on public.obituaries for insert to anon, authenticated
with check (lower(coalesce(status,''))='pending' and published_at is null and coalesce(print_paid,false)=false and web_paid_until is null);

revoke all on public.obituaries from public, anon, authenticated;
grant select, insert, update, delete on public.obituaries to authenticated;
grant insert (name, dates, details, notice, contact_name, contact_email, contact_phone, photo_url, image_url, newsletter_opt_in, status) on public.obituaries to anon;
notify pgrst, 'reload schema';
commit;
