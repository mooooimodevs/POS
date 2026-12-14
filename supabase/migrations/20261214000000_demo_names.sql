-- Supplier names in the demo data drop the "(contoh)" suffix and read like real suppliers.
update public.suppliers set nama = 'Pemasok unggas' where nama = 'Pemasok ayam (contoh)';
update public.suppliers set nama = 'Toko sembako' where nama = 'Toko sembako (contoh)';
update public.suppliers set nama = 'Kios bumbu Pasar Induk' where nama = 'Pasar sayur dan bumbu (contoh)';
