-- Deploy compatible application code before running this migration.
-- Existing submission records are not modified.
begin;
do $$
declare unexpected text;
begin
  if to_regprocedure('public.hgn_is_trusted_staff()') is null then
    raise exception 'Trusted-staff setup is required.';
  end if;
  if not exists (select 1 from public.hgn_trusted_staff s join auth.users u on u.id=s.user_id where lower(u.email)='brzostowski@gmail.com' and u.email_confirmed_at is not null) then
    raise exception 'Verified publisher is not in the trusted-staff registry.';
  end if;
  select string_agg(tablename || ': ' || policyname, ', ') into unexpected
  from pg_policies where schemaname='public' and (
    (tablename='event_submissions' and policyname <> all(array['hgn_event_submissions_staff','hgn_events_guest_insert','event_submissions_public_read_approved'])) or
    (tablename='notices' and policyname <> all(array['hgn_notices_staff','hgn_notices_guest_insert','public_read_published_notices'])) or
    (tablename='photo_submissions' and policyname <> all(array['hgn_photo_submissions_staff','hgn_photos_guest_insert','Public can read featured photos']))
  );
  if unexpected is not null then raise exception 'Unexpected policies require review: %', unexpected; end if;
end $$;

-- Public views expose only explicitly selected publication fields.
create or replace view public.hgn_public_notices with (security_barrier=true) as
select id,title,details,town,notice_type,status,created_at,published_at,notice,category,type,message,body,organization,starts_at,expires_at,link_url,attachment_url,featured
from public.notices where status='published' and (expires_at is null or expires_at > now());
create or replace view public.hgn_public_reader_photos with (security_barrier=true) as
select id,name,caption,photo_url,status,created_at
from public.photo_submissions where status in ('approved','featured');
revoke all on public.hgn_public_notices, public.hgn_public_reader_photos from public, anon, authenticated;
grant select on public.hgn_public_notices, public.hgn_public_reader_photos to anon, authenticated;

-- Event listings are read from the canonical events table, not submissions.
drop policy if exists event_submissions_public_read_approved on public.event_submissions;
drop policy if exists public_read_published_notices on public.notices;
drop policy if exists "Public can read featured photos" on public.photo_submissions;
notify pgrst, 'reload schema';
commit;
