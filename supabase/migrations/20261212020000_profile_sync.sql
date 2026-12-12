-- Supabase Auth menulis app_metadata kustom (role) setelah baris auth.users dibuat,
-- jadi trigger insert saja tidak melihat role. Sinkronkan juga saat app_metadata berubah.
-- app_metadata hanya bisa diubah dengan service role, jadi pengguna tidak bisa menaikkan role sendiri.

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.raw_app_meta_data ? 'role' then
    insert into public.profiles (id, nama, role)
    values (
      new.id,
      coalesce(nullif(new.raw_user_meta_data ->> 'nama', ''), split_part(new.email, '@', 1)),
      (new.raw_app_meta_data ->> 'role')::public.app_role
    )
    on conflict (id) do update set role = excluded.role;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_meta_updated on auth.users;
create trigger on_auth_user_meta_updated
  after update of raw_app_meta_data on auth.users
  for each row
  when (old.raw_app_meta_data is distinct from new.raw_app_meta_data)
  execute function public.handle_new_user();

-- Akun yang sudah dibuat sebelum trigger ini ada.
insert into public.profiles (id, nama, role)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data ->> 'nama', ''), split_part(u.email, '@', 1)),
  (u.raw_app_meta_data ->> 'role')::public.app_role
from auth.users u
where u.raw_app_meta_data ? 'role'
on conflict (id) do update set role = excluded.role;
