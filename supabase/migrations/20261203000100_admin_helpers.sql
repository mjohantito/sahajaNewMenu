-- Helpers for the /admin page (step 5c) and the free-plan keep-alive.

-- ---------------------------------------------------------------- keep-alive
-- Free Supabase projects are paused after about a week without activity. A scheduled GitHub
-- Actions workflow (.github/workflows/keep-alive.yml) calls this every 3 days with the
-- publishable key. It only reads: the newest published version number (0 if none), which
-- anyone can already read. Runs as the caller, so row-level security still applies.
create or replace function public.ping()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(max(v.version), 0) from public.menu_versions v where v.published;
$$;
revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- photos still in use
-- Every image / thumb path referenced by the draft or by ANY version in the history
-- (published or not: an older version can be published again). The admin page deletes
-- bucket files that are not in this list ("Bersihkan foto"). Owner only.
create or replace function public.menu_image_paths()
returns setof text
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'Hanya pemilik yang boleh melihat daftar foto' using errcode = '42501';
  end if;
  return query
    select distinct s.path from (
      select jsonb_path_query(d.data, '$.products[*].image') #>> '{}' as path from public.menu_draft d
      union all
      select jsonb_path_query(d.data, '$.products[*].thumb') #>> '{}' from public.menu_draft d
      union all
      select jsonb_path_query(v.data, '$.products[*].image') #>> '{}' from public.menu_versions v
      union all
      select jsonb_path_query(v.data, '$.products[*].thumb') #>> '{}' from public.menu_versions v
    ) s
    where s.path is not null and s.path <> '';
end;
$$;
revoke execute on function public.menu_image_paths() from public;
grant execute on function public.menu_image_paths() to authenticated, service_role;
