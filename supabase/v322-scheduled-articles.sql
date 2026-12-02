-- Preserve the existing allowed statuses while permitting "scheduled".
-- Some installations do not have the original named status constraint.
alter table public.articles add column if not exists scheduled_for timestamptz;
do $$
declare existing_expression text;
begin
  select pg_get_expr(conbin, conrelid) into existing_expression
    from pg_constraint
    where conrelid = 'public.articles'::regclass and conname = 'articles_status_check' and contype = 'c';
  if existing_expression is not null then
    execute 'alter table public.articles drop constraint articles_status_check';
    execute format('alter table public.articles add constraint articles_status_check check ((%s) or status::text = %L) not valid', existing_expression, 'scheduled');
  end if;
end $$;
create index if not exists idx_articles_scheduled_publication
  on public.articles (scheduled_for) where status = 'scheduled' and scheduled_for is not null;
