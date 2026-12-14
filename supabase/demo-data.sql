-- Data demo per peran untuk akun demo Takar.
-- Mengosongkan permintaan, pergerakan stok, dan audit, lalu mengisi ulang riwayat dua minggu.
-- Bahan, satuan, resep, dan akun tidak diubah. Aman dijalankan berulang kali (reset demo).
-- Jalankan di Supabase SQL Editor setelah migrasi, seed.sql, dan seed:users.
--
-- Hasil per peran:
--   Gudang     : 2 bahan perlu diajukan (tahu, teh), 1 kiriman siap diterima, 1 kiriman baru datang sebagian.
--   Purchasing : 3 permintaan menunggu (1 lewat tanggal butuh), pesanan dan kiriman berjalan, riwayat harga.
--   Manajer    : semua di atas, riwayat 2 minggu, harga cabai naik, HPP per menu.

-- Email akun demo memakai domain takar-demo.test (akun lama dari arus-demo.test ikut dipindah).
update auth.users set email = replace(email, '@arus-demo.test', '@takar-demo.test')
where email like '%@arus-demo.test';
update auth.identities
set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(replace(identity_data->>'email', '@arus-demo.test', '@takar-demo.test')))
where identity_data->>'email' like '%@arus-demo.test';

do $$
declare
  g uuid := (select id from auth.users where email like 'gudang@%' order by created_at limit 1);
  p uuid := (select id from auth.users where email like 'purchasing@%' order by created_at limit 1);
  m uuid := (select id from auth.users where email like 'manajer@%' order by created_at limit 1);
  -- Bahan
  beras uuid := '10000000-0000-0000-0000-000000000001';
  ayam uuid := '10000000-0000-0000-0000-000000000002';
  telur uuid := '10000000-0000-0000-0000-000000000003';
  tahu uuid := '10000000-0000-0000-0000-000000000004';
  minyak uuid := '10000000-0000-0000-0000-000000000005';
  bamer uuid := '10000000-0000-0000-0000-000000000006';
  baput uuid := '10000000-0000-0000-0000-000000000007';
  cabai uuid := '10000000-0000-0000-0000-000000000008';
  kecap uuid := '10000000-0000-0000-0000-000000000009';
  gulmer uuid := '10000000-0000-0000-0000-000000000010';
  kemiri uuid := '10000000-0000-0000-0000-000000000011';
  garam uuid := '10000000-0000-0000-0000-000000000012';
  teh uuid := '10000000-0000-0000-0000-000000000013';
  gula uuid := '10000000-0000-0000-0000-000000000014';
  kotak uuid := '10000000-0000-0000-0000-000000000015';
  -- Supplier
  s_unggas uuid := '20000000-0000-0000-0000-000000000001';
  s_sembako uuid := '20000000-0000-0000-0000-000000000002';
  s_bumbu uuid := '20000000-0000-0000-0000-000000000003';
  s_kemasan uuid := '20000000-0000-0000-0000-000000000004';
  pr uuid;
  ln uuid;
  r record;
begin
  if g is null or p is null or m is null then
    raise exception 'Akun demo belum lengkap. Jalankan pnpm --filter frontend seed:users dulu.';
  end if;

  truncate public.purchase_prices, public.purchase_request_lines, public.purchase_requests, public.stock_movements, public.audit_log restart identity cascade;
  perform setval('public.pr_nomor_seq', 1, false);

  update public.profiles set nama = 'Rina Wulandari' where id = g;
  update public.profiles set nama = 'Dimas Pratama' where id = p;
  update public.profiles set nama = 'Sari Hartono' where id = m;

  update public.suppliers set nama = 'Pemasok unggas', kontak = '0812-3456-0101' where id = s_unggas;
  update public.suppliers set nama = 'Toko sembako', kontak = '0812-3456-0202' where id = s_sembako;
  update public.suppliers set nama = 'Kios bumbu Pasar Induk', kontak = '0812-3456-0303' where id = s_bumbu;
  insert into public.suppliers (id, nama, kontak) values (s_kemasan, 'Toko kemasan', '0812-3456-0404')
    on conflict (id) do update set nama = excluded.nama, kontak = excluded.kontak;

  -- Saldo awal 14 hari lalu, dihitung mundur dari stok hari ini + pemakaian - barang masuk.
  for r in select * from (values
    (beras, 30000, 6000, 0), (ayam, 8500, 2500, 20000), (telur, 40, 15, 0), (tahu, 60, 20, 0),
    (minyak, 6000, 1500, 0), (bamer, 4200, 300, 3000), (baput, 2600, 200, 2000), (cabai, 900, 250, 3000),
    (kecap, 4960, 120, 0), (gulmer, 1500, 80, 0), (kemiri, 800, 60, 1000), (garam, 3000, 50, 0),
    (teh, 300, 40, 0), (gula, 9000, 400, 10000), (kotak, 350, 45, 300)
  ) as t(item, sekarang, harian, masuk)
  loop
    insert into public.stock_movements (item_id, qty, tipe, catatan, user_id, created_at)
    values (r.item, r.sekarang + 13 * r.harian - r.masuk + case when r.item = garam then 200 else 0 end,
            'saldo_awal', 'Saldo awal', m, now() - interval '14 days');
    insert into public.stock_movements (item_id, qty, tipe, catatan, user_id, created_at)
    select r.item, -r.harian, 'keluar', 'Pemakaian dapur', g, (current_date - d) + time '21:00'
    from generate_series(1, 13) d;
  end loop;

  insert into public.stock_movements (item_id, qty, tipe, catatan, user_id, created_at)
  values (garam, -200, 'opname', 'Selisih hitung fisik mingguan', g, current_date - 3 + time '17:30');

  -- Permintaan selesai: riwayat dua minggu.
  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, catatan, supplier_id, eta, no_surat_jalan, created_at, updated_at)
  values ('selesai', g, current_date - 11, 'Stok ayam dan bawang untuk minggu ini', s_unggas, current_date - 12, 'SJ-0398', now() - interval '13 days', now() - interval '12 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, ayam, 'kg', 1000, 20, 20000) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 37500, p);
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, bamer, 'kg', 1000, 3, 3000) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 40000, p);
  insert into public.stock_movements (item_id, qty, tipe, pr_id, catatan, user_id, created_at) values
    (ayam, 20000, 'terima', pr, 'Diterima dari Pemasok unggas', g, now() - interval '12 days'),
    (bamer, 3000, 'terima', pr, 'Diterima dari Pemasok unggas', g, now() - interval '12 days');

  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, supplier_id, eta, no_surat_jalan, created_at, updated_at)
  values ('selesai', g, current_date - 9, s_bumbu, current_date - 10, 'NB-2211', now() - interval '11 days', now() - interval '10 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, cabai, 'kg', 1000, 3, 3000) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 62000, p);
  insert into public.stock_movements (item_id, qty, tipe, pr_id, catatan, user_id, created_at) values
    (cabai, 3000, 'terima', pr, 'Diterima dari Kios bumbu Pasar Induk', g, now() - interval '10 days');

  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, supplier_id, eta, no_surat_jalan, created_at, updated_at)
  values ('selesai', g, current_date - 7, s_kemasan, current_date - 8, 'TK-0087', now() - interval '9 days', now() - interval '8 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, kotak, 'pak 50', 50, 6, 300) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 45000, p);
  insert into public.stock_movements (item_id, qty, tipe, pr_id, catatan, user_id, created_at) values
    (kotak, 300, 'terima', pr, 'Diterima dari Toko kemasan', g, now() - interval '8 days');

  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, catatan, created_at, updated_at)
  values ('dibatalkan', g, current_date - 5, 'Dobel dengan permintaan kecap sebelumnya', now() - interval '7 days', now() - interval '7 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, kecap, 'botol 620 ml', 620, 6);

  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, supplier_id, eta, no_surat_jalan, created_at, updated_at)
  values ('selesai', g, current_date - 4, s_bumbu, current_date - 5, 'NB-2240', now() - interval '6 days', now() - interval '5 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, baput, 'kg', 1000, 2, 2000) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 38000, p);
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, kemiri, 'kg', 1000, 1, 1000) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 70000, p);
  insert into public.stock_movements (item_id, qty, tipe, pr_id, catatan, user_id, created_at) values
    (baput, 2000, 'terima', pr, 'Diterima dari Kios bumbu Pasar Induk', g, now() - interval '5 days'),
    (kemiri, 1000, 'terima', pr, 'Diterima dari Kios bumbu Pasar Induk', g, now() - interval '5 days');

  -- Dikirim: barang tiba hari ini, gudang tinggal mencatat penerimaan.
  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, catatan, supplier_id, eta, no_surat_jalan, created_at, updated_at)
  values ('dikirim', g, current_date, 'Beras dan minyak untuk dua minggu', s_sembako, current_date, 'SJ-0412', now() - interval '5 days', now() - interval '1 day')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, beras, 'karung 25 kg', 25000, 2) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 345000, p);
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, minyak, 'jeriken 18 L', 18000, 1) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 340000, p);

  -- Sebagian: gula pasir baru datang 10 dari 20 kg.
  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, supplier_id, eta, no_surat_jalan, created_at, updated_at)
  values ('sebagian', g, current_date + 1, s_sembako, current_date + 1, 'SJ-0415', now() - interval '4 days', now() - interval '1 day')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty, qty_diterima_dasar) values (pr, gula, 'kg', 1000, 20, 10000) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 17000, p);
  insert into public.stock_movements (item_id, qty, tipe, pr_id, catatan, user_id, created_at) values
    (gula, 10000, 'terima', pr, 'Diterima sebagian, sisa menyusul', g, now() - interval '1 day');

  -- Dipesan: ayam untuk akhir pekan, sudah dipesan ke supplier.
  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, catatan, supplier_id, created_at, updated_at)
  values ('dipesan', g, current_date + 2, 'Stok ayam untuk akhir pekan', s_unggas, now() - interval '3 days', now() - interval '2 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, ayam, 'kg', 1000, 15) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 39000, p);

  -- Antrean purchasing.
  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, catatan, created_at, updated_at)
  values ('diajukan', g, current_date - 1, 'Untuk menu telur balado akhir pekan', now() - interval '2 days', now() - interval '2 days')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, telur, 'tray 30', 30, 3);

  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, supplier_id, created_at, updated_at)
  values ('diproses', g, current_date + 2, s_bumbu, now() - interval '1 day', now() - interval '3 hours')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, gulmer, 'kg', 1000, 2) returning id into ln;
  insert into public.purchase_prices (line_id, harga_per_satuan, updated_by) values (ln, 22000, p);

  insert into public.purchase_requests (status, dibuat_oleh, tgl_butuh, catatan, created_at, updated_at)
  values ('diajukan', g, current_date + 3, 'Cabai hampir habis', now() - interval '2 hours', now() - interval '2 hours')
  returning id into pr;
  insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty) values (pr, cabai, 'kg', 1000, 3);

  -- Harga rata-rata dan terakhir (Rp per gram, ml, atau pcs), konsisten dengan riwayat di atas.
  update public.item_costs c set harga_rata = v.rata, harga_terakhir = v.terakhir, updated_at = now()
  from (values
    (ayam, 38.0, 37.5), (cabai, 57.0, 62.0), (bamer, 41.0, 40.0), (baput, 38.0, 38.0),
    (kemiri, 70.0, 70.0), (kotak, 900.0, 900.0), (gula, 17.0, 17.0)
  ) as v(item, rata, terakhir)
  where c.item_id = v.item;
end $$;

-- Ringkasan untuk dicek setelah dijalankan.
select status, count(*) from public.purchase_requests group by status order by status;
