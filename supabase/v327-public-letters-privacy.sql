-- Run only after the compatible site deployment is ready.
-- This does not delete or alter letters.
begin;
do $$
declare unexpected text; dependencies text;
begin
  if to_regprocedure('public.hgn_is_trusted_staff()') is null then raise exception 'Trusted-staff setup required.'; end if;
  if not exists (select 1 from public.hgn_trusted_staff s join auth.users u on u.id=s.user_id where lower(u.email)='brzostowski@gmail.com' and u.email_confirmed_at is not null) then raise exception 'Verified publisher is not in the trusted-staff registry.'; end if;
  select string_agg(policyname, ', ') into unexpected from pg_policies where schemaname='public' and tablename='letters_to_editor' and policyname <> all(array['hgn_letters_staff','hgn_letters_guest_insert','letters_public_read_published']);
  if unexpected is not null then raise exception 'Unexpected letter policies require review: %', unexpected; end if;
  select string_agg(distinct n.nspname || '.' || v.relname, ', ') into dependencies
    from pg_depend d join pg_rewrite r on r.oid=d.objid join pg_class v on v.oid=r.ev_class join pg_namespace n on n.oid=v.relnamespace
    where d.refobjid='public.letters_to_editor'::regclass and v.relkind in ('v','m') and v.oid <> d.refobjid and not (n.nspname='public' and v.relname='hgn_public_letters');
  if dependencies is not null then raise exception 'Existing letter views require review before proceeding: %', dependencies; end if;
end $$;

create or replace view public.hgn_public_letters with (security_barrier=true) as
-- Expose only the version actually displayed, never an unedited original
-- alongside an editor's replacement.
select id,name,community,location,
  null::text as subject, null::text as message, null::text as body, null::text as letter,
  coalesce(nullif(edited_subject,''), nullif(subject,'')) as edited_subject,
  coalesce(nullif(edited_body,''), nullif(body,''), nullif(letter,''), nullif(message,'')) as edited_body,
  status,published_at,created_at,source
from public.letters_to_editor where lower(coalesce(status,'')) in ('approved','published','public','active','live');
revoke all on public.hgn_public_letters from public, anon, authenticated;
grant select on public.hgn_public_letters to anon, authenticated;
drop policy if exists letters_public_read_published on public.letters_to_editor;
notify pgrst, 'reload schema';
commit;
