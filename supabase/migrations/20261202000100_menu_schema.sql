-- Kedai Bersahaja menu CMS: tables, owner check, row-level security.
-- Everything needed to recreate the backend lives in supabase/migrations (see README,
-- "Supabase backend"). No project URLs, keys or e-mail addresses in here.
--
-- Access model
--   anyone (tablets, publishable key)  read published menu versions + branches
--   the owner (allowlisted e-mail, logged in)  everything the admin page needs
--   nobody via the API  the allowlist itself, deleting history
-- Public sign-ups are disabled in Auth settings (config.toml for local dev).

-- ---------------------------------------------------------------- owner allowlist
create table public.admin_users (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  created_at timestamptz not null default now()
);
comment on table public.admin_users is
  'E-mail addresses allowed to edit the menu. Managed with SQL or npm run seed/restore; not reachable through the API.';
alter table public.admin_users enable row level security;
-- No policies: anon and authenticated can neither read nor write it.
revoke all on table public.admin_users from anon, authenticated;

-- True when the request comes from a logged-in, non-anonymous user whose e-mail is allowlisted.
-- security definer so it can read admin_users; fixed search_path against hijacking.
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (
       select 1 from public.admin_users a
       where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
     );
$$;
revoke execute on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- branches
create table public.branches (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label text not null check (length(btrim(label)) > 0),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
comment on table public.branches is 'Branches (tablets use ?branch=<slug>); products list slugs in hiddenInBranches.';
alter table public.branches enable row level security;

create policy "branches: anyone can read" on public.branches
  for select to anon, authenticated using (true);
create policy "branches: owner can insert" on public.branches
  for insert to authenticated with check (public.is_owner());
create policy "branches: owner can update" on public.branches
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "branches: owner can delete" on public.branches
  for delete to authenticated using (public.is_owner());

-- ---------------------------------------------------------------- published versions
-- One row per "Terbitkan". Rows are never edited (only `published` / `note`) and never
-- deleted through the API, so the history is complete. Rollback = publish an older
-- version's data again as a new version. Tablets use the highest published version.
create table public.menu_versions (
  version integer primary key check (version > 0),
  data jsonb not null check (
    jsonb_typeof(data) = 'object'
    and jsonb_typeof(data -> 'categories') = 'array'
    and jsonb_typeof(data -> 'products') = 'array'
  ),
  published boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  created_by text default (auth.jwt() ->> 'email')
);
create index menu_versions_published_idx on public.menu_versions (version desc) where published;
alter table public.menu_versions enable row level security;

create policy "menu_versions: anyone can read published" on public.menu_versions
  for select to anon, authenticated using (published or public.is_owner());
create policy "menu_versions: owner can insert" on public.menu_versions
  for insert to authenticated with check (public.is_owner());
create policy "menu_versions: owner can update" on public.menu_versions
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
-- No delete policy: history can only be removed with the secret key (SQL editor).

-- Publishes `menu` as the next version number. The admin page validates the menu with the
-- shared validator first; tablets validate again before using it.
create or replace function public.publish_menu(menu jsonb, note text default null)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next_version integer;
begin
  if not public.is_owner() then
    raise exception 'Hanya pemilik yang boleh menerbitkan menu' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.menu_versions'));
  select coalesce(max(v.version), 0) + 1 into next_version from public.menu_versions v;
  insert into public.menu_versions (version, data, published, note)
  values (next_version, menu, true, note);
  return next_version;
end;
$$;
revoke execute on function public.publish_menu(jsonb, text) from public;
grant execute on function public.publish_menu(jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------- draft (owner only)
-- The menu being edited in /admin. A single row (id = 1).
create table public.menu_draft (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by text default (auth.jwt() ->> 'email')
);
alter table public.menu_draft enable row level security;

create policy "menu_draft: owner can read" on public.menu_draft
  for select to authenticated using (public.is_owner());
create policy "menu_draft: owner can insert" on public.menu_draft
  for insert to authenticated with check (public.is_owner());
create policy "menu_draft: owner can update" on public.menu_draft
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

create or replace function public.touch_menu_draft()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.jwt() ->> 'email', new.updated_by);
  return new;
end;
$$;
create trigger menu_draft_touch before update on public.menu_draft
  for each row execute function public.touch_menu_draft();

-- ---------------------------------------------------------------- grants
-- Explicit, so the result does not depend on a project's default privileges.
-- RLS above still decides which rows each role sees.
revoke all on table public.branches, public.menu_versions, public.menu_draft from anon, authenticated;
grant select on table public.branches, public.menu_versions to anon, authenticated;
grant insert, update, delete on table public.branches to authenticated;
grant insert on table public.menu_versions to authenticated;
grant update (published, note) on table public.menu_versions to authenticated;
grant select, insert, update on table public.menu_draft to authenticated;
grant all on table public.admin_users, public.branches, public.menu_versions, public.menu_draft to service_role;
