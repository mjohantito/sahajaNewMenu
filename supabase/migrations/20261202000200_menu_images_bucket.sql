-- Public-read storage bucket for menu photos. The menu data stores paths relative to this
-- bucket (e.g. "images/es-kopi-susu-hero.webp"); the app builds the full URL from
-- VITE_SUPABASE_URL at runtime, so the data moves between projects unchanged.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true, -- files are readable by anyone at /storage/v1/object/public/menu-images/<path>
  2097152, -- 2 MB per file (the admin page uploads ~1000px WebP, usually < 200 KB)
  array['image/webp', 'image/png', 'image/jpeg', 'image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public reads of a public bucket need no policy. Listing and every write: owner only.
create policy "menu-images: owner can list" on storage.objects
  for select to authenticated using (bucket_id = 'menu-images' and public.is_owner());
create policy "menu-images: owner can upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'menu-images' and public.is_owner());
create policy "menu-images: owner can replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'menu-images' and public.is_owner())
  with check (bucket_id = 'menu-images' and public.is_owner());
create policy "menu-images: owner can delete" on storage.objects
  for delete to authenticated using (bucket_id = 'menu-images' and public.is_owner());
