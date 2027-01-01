-- Private concept art for the admin-only era preview.
insert into storage.buckets (id, name, public) values ('era-art', 'era-art', false) on conflict (id) do nothing;

drop policy if exists "admin reads era art" on storage.objects;
create policy "admin reads era art" on storage.objects for select to authenticated
  using (bucket_id = 'era-art' and public.is_admin(auth.uid()));
drop policy if exists "admin adds era art" on storage.objects;
create policy "admin adds era art" on storage.objects for insert to authenticated
  with check (bucket_id = 'era-art' and public.is_admin(auth.uid()));
drop policy if exists "admin replaces era art" on storage.objects;
create policy "admin replaces era art" on storage.objects for update to authenticated
  using (bucket_id = 'era-art' and public.is_admin(auth.uid()))
  with check (bucket_id = 'era-art' and public.is_admin(auth.uid()));
