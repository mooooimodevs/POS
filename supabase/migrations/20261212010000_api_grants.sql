-- Izin tabel untuk role API Supabase.
-- Project Supabase baru tidak lagi memberi izin otomatis pada tabel yang dibuat lewat SQL,
-- jadi tanpa ini PostgREST menjawab "permission denied". RLS tetap yang menentukan baris
-- mana yang terlihat; izin di sini hanya membuka pintunya.
--
-- anon sengaja tidak diberi akses tabel: tamu tidak perlu membaca apa pun.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Tabel yang dibuat nanti ikut mendapat izin yang sama.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
