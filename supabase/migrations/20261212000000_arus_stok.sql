-- Arus Stok: gudang, purchasing, resep. Lihat prd.md bagian 4 (hak akses) dan 9 (model data).
--
-- Prinsip:
-- * Setiap tabel memakai Row Level Security. Role diambil dari profiles, bukan dari klien.
-- * Harga bahan (item_costs, purchase_prices) hanya untuk manajer + purchasing.
-- * Resep dan menu (menu_items, recipe_lines) hanya untuk manajer.
-- * Stok adalah ledger (stock_movements). Tidak ada update/delete; koreksi lewat mutasi baru.
-- * Semua penulisan alur pembelian dan stok lewat fungsi RPC yang memeriksa role dan status,
--   supaya aturan transisi tidak bisa dilewati dari browser.

-- ---------------------------------------------------------------------------
-- Tipe
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('manajer', 'gudang', 'purchasing');
create type public.pr_status as enum ('diajukan', 'diproses', 'dipesan', 'dikirim', 'sebagian', 'selesai', 'dibatalkan');
create type public.movement_type as enum ('saldo_awal', 'terima', 'keluar', 'rusak', 'opname', 'pakai_resep');
create type public.item_category as enum ('bahan_baku', 'bumbu', 'kemasan', 'lainnya');

-- ---------------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nama text not null,
  role public.app_role not null,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  sku text unique,
  nama text not null,
  kategori public.item_category not null default 'bahan_baku',
  satuan_dasar text not null,
  stok_minimum numeric(14, 3) not null default 0 check (stok_minimum >= 0),
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.unit_conversions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  satuan text not null,
  faktor numeric(14, 4) not null check (faktor > 0),
  unique (item_id, satuan)
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  kontak text,
  created_at timestamptz not null default now()
);

create sequence public.pr_nomor_seq;

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  nomor text not null unique default ('PR-' || lpad(nextval('public.pr_nomor_seq')::text, 5, '0')),
  status public.pr_status not null default 'diajukan',
  dibuat_oleh uuid references public.profiles (id) on delete set null,
  tgl_butuh date,
  catatan text,
  supplier_id uuid references public.suppliers (id) on delete set null,
  eta date,
  no_surat_jalan text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchase_request_lines (
  id uuid primary key default gen_random_uuid(),
  pr_id uuid not null references public.purchase_requests (id) on delete cascade,
  item_id uuid not null references public.items (id),
  satuan text not null,
  faktor numeric(14, 4) not null check (faktor > 0),
  qty numeric(14, 3) not null check (qty > 0),
  qty_diterima_dasar numeric(14, 3) not null default 0 check (qty_diterima_dasar >= 0)
);
create index on public.purchase_request_lines (pr_id);
create index on public.purchase_request_lines (item_id);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.items (id),
  qty numeric(14, 3) not null check (qty <> 0),
  tipe public.movement_type not null,
  pr_id uuid references public.purchase_requests (id) on delete set null,
  catatan text,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.stock_movements (item_id, created_at desc);

-- Harga: manajer + purchasing
create table public.purchase_prices (
  line_id uuid primary key references public.purchase_request_lines (id) on delete cascade,
  harga_per_satuan numeric(14, 2) not null check (harga_per_satuan >= 0),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.item_costs (
  item_id uuid primary key references public.items (id) on delete cascade,
  harga_rata numeric(14, 4) not null default 0 check (harga_rata >= 0),
  harga_terakhir numeric(14, 4),
  updated_at timestamptz not null default now()
);

-- Resep: manajer saja
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  harga_jual numeric(14, 2) check (harga_jual >= 0),
  is_sub_resep boolean not null default false,
  hasil_qty numeric(14, 3) not null default 1 check (hasil_qty > 0),
  hasil_satuan text not null default 'porsi',
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.recipe_lines (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references public.menu_items (id) on delete cascade,
  item_id uuid references public.items (id),
  sub_menu_id uuid references public.menu_items (id),
  qty numeric(14, 3) not null check (qty > 0),
  yield_pct numeric(5, 2) not null default 100 check (yield_pct > 0 and yield_pct <= 100),
  check ((item_id is null) <> (sub_menu_id is null)),
  check (sub_menu_id is null or sub_menu_id <> menu_id)
);
create index on public.recipe_lines (menu_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  aksi text not null,
  tabel text not null,
  row_id text,
  data_lama jsonb,
  data_baru jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- Fungsi bantu
-- ---------------------------------------------------------------------------

create function public.current_app_role()
returns public.app_role
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and aktif
$$;

create function public.unit_factor(p_item_id uuid, p_satuan text)
returns numeric
language plpgsql stable security definer set search_path = public
as $$
declare
  v_dasar text;
  v_faktor numeric;
begin
  select satuan_dasar into v_dasar from public.items where id = p_item_id;
  if v_dasar is null then
    raise exception 'Bahan tidak ditemukan.';
  end if;
  if p_satuan is null or p_satuan = v_dasar then
    return 1;
  end if;
  select faktor into v_faktor from public.unit_conversions where item_id = p_item_id and satuan = p_satuan;
  if v_faktor is null then
    raise exception 'Satuan "%" belum punya konversi untuk bahan ini.', p_satuan;
  end if;
  return v_faktor;
end $$;

create function public.require_role(variadic p_roles public.app_role[])
returns public.app_role
language plpgsql stable security definer set search_path = public
as $$
declare
  v_role public.app_role := public.current_app_role();
begin
  if v_role is null or not (v_role = any (p_roles)) then
    raise exception 'Akses ditolak untuk role ini.' using errcode = '42501';
  end if;
  return v_role;
end $$;

-- ---------------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------------

-- Profil hanya dibuat bila role ada di app_metadata (hanya bisa diisi service role).
-- Pendaftaran mandiri tanpa role tidak mendapat akses apa pun.
create function public.handle_new_user()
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
    on conflict (id) do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger purchase_requests_touch
  before update on public.purchase_requests
  for each row execute function public.touch_updated_at();

create function public.audit_row()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_log (user_id, aksi, tabel, row_id, data_lama, data_baru)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'line_id', v_row ->> 'item_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end $$;

create trigger audit after insert or update or delete on public.profiles for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.items for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.purchase_requests for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.purchase_request_lines for each row execute function public.audit_row();
create trigger audit after insert on public.stock_movements for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.purchase_prices for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.item_costs for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.menu_items for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.recipe_lines for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- View posisi stok (tanpa harga). security_invoker: RLS tabel dasar tetap berlaku.
-- ---------------------------------------------------------------------------

create view public.stock_positions with (security_invoker = true) as
select
  i.id as item_id,
  i.sku,
  i.nama,
  i.kategori,
  i.satuan_dasar,
  i.stok_minimum,
  i.aktif,
  coalesce(m.qty, 0)::numeric(14, 3) as di_gudang,
  coalesce(o.dalam_proses, 0)::numeric(14, 3) as dalam_proses,
  coalesce(o.dalam_pengiriman, 0)::numeric(14, 3) as dalam_pengiriman
from public.items i
left join (
  select item_id, sum(qty) as qty from public.stock_movements group by item_id
) m on m.item_id = i.id
left join (
  select
    l.item_id,
    sum(case when r.status in ('diajukan', 'diproses', 'dipesan') then l.qty * l.faktor else 0 end) as dalam_proses,
    sum(case when r.status in ('dikirim', 'sebagian') then greatest(l.qty * l.faktor - l.qty_diterima_dasar, 0) else 0 end) as dalam_pengiriman
  from public.purchase_request_lines l
  join public.purchase_requests r on r.id = l.pr_id
  group by l.item_id
) o on o.item_id = i.id;

-- ---------------------------------------------------------------------------
-- RPC: alur pembelian dan stok
-- ---------------------------------------------------------------------------

-- Gudang/manajer membuat permintaan. p_lines: [{"item_id": uuid, "satuan": text, "qty": number}]
create function public.create_purchase_request(p_tgl_butuh date, p_catatan text, p_lines jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_pr_id uuid;
  v_line jsonb;
  v_item public.items;
  v_qty numeric;
begin
  perform public.require_role('gudang', 'manajer');
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Isi minimal satu bahan.';
  end if;

  insert into public.purchase_requests (dibuat_oleh, tgl_butuh, catatan)
  values (auth.uid(), p_tgl_butuh, nullif(trim(p_catatan), ''))
  returning id into v_pr_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    select * into v_item from public.items where id = (v_line ->> 'item_id')::uuid and aktif;
    if v_item.id is null then
      raise exception 'Bahan tidak ditemukan atau nonaktif.';
    end if;
    v_qty := (v_line ->> 'qty')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Jumlah untuk % harus lebih dari 0.', v_item.nama;
    end if;
    insert into public.purchase_request_lines (pr_id, item_id, satuan, faktor, qty)
    values (
      v_pr_id,
      v_item.id,
      coalesce(nullif(v_line ->> 'satuan', ''), v_item.satuan_dasar),
      public.unit_factor(v_item.id, coalesce(nullif(v_line ->> 'satuan', ''), v_item.satuan_dasar)),
      v_qty
    );
  end loop;

  return v_pr_id;
end $$;

-- Purchasing/manajer mengubah pesanan sebelum dikirim.
-- p_lines: [{"line_id": uuid, "qty": number, "harga": number|null}]
create function public.update_order(p_pr_id uuid, p_supplier_id uuid, p_lines jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_pr public.purchase_requests;
  v_line jsonb;
  v_line_id uuid;
  v_qty numeric;
  v_harga numeric;
begin
  perform public.require_role('purchasing', 'manajer');
  select * into v_pr from public.purchase_requests where id = p_pr_id for update;
  if v_pr.id is null then
    raise exception 'Permintaan tidak ditemukan.';
  end if;
  if v_pr.status not in ('diajukan', 'diproses', 'dipesan') then
    raise exception 'Pesanan yang sudah dikirim, selesai, atau dibatalkan tidak bisa diubah.';
  end if;
  if p_supplier_id is not null and not exists (select 1 from public.suppliers where id = p_supplier_id) then
    raise exception 'Supplier tidak ditemukan.';
  end if;

  update public.purchase_requests set supplier_id = p_supplier_id where id = p_pr_id;

  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_line_id := (v_line ->> 'line_id')::uuid;
    if not exists (select 1 from public.purchase_request_lines where id = v_line_id and pr_id = p_pr_id) then
      raise exception 'Baris pesanan tidak valid.';
    end if;
    v_qty := (v_line ->> 'qty')::numeric;
    if v_qty is not null then
      if v_qty <= 0 then
        raise exception 'Jumlah pesanan harus lebih dari 0.';
      end if;
      update public.purchase_request_lines set qty = v_qty where id = v_line_id and qty <> v_qty;
    end if;
    v_harga := (v_line ->> 'harga')::numeric;
    if v_harga is not null then
      if v_harga < 0 then
        raise exception 'Harga tidak boleh negatif.';
      end if;
      insert into public.purchase_prices (line_id, harga_per_satuan, updated_by, updated_at)
      values (v_line_id, v_harga, auth.uid(), now())
      on conflict (line_id) do update
        set harga_per_satuan = excluded.harga_per_satuan, updated_by = excluded.updated_by, updated_at = now()
        where public.purchase_prices.harga_per_satuan <> excluded.harga_per_satuan;
    end if;
  end loop;
end $$;

-- Transisi status. Purchasing/manajer memajukan pesanan; pembuat (gudang) boleh membatalkan
-- permintaannya sendiri selama masih "diajukan".
create function public.set_pr_status(p_pr_id uuid, p_status public.pr_status, p_eta date default null, p_no_surat_jalan text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_role public.app_role := public.require_role('purchasing', 'manajer', 'gudang');
  v_pr public.purchase_requests;
  v_ok boolean := false;
begin
  select * into v_pr from public.purchase_requests where id = p_pr_id for update;
  if v_pr.id is null then
    raise exception 'Permintaan tidak ditemukan.';
  end if;

  if v_role in ('purchasing', 'manajer') then
    v_ok := (v_pr.status = 'diajukan' and p_status = 'diproses')
         or (v_pr.status in ('diajukan', 'diproses') and p_status = 'dipesan')
         or (v_pr.status = 'dipesan' and p_status = 'dikirim')
         or (v_pr.status in ('diajukan', 'diproses', 'dipesan') and p_status = 'dibatalkan');
  elsif v_role = 'gudang' then
    v_ok := v_pr.status = 'diajukan' and p_status = 'dibatalkan' and v_pr.dibuat_oleh is not distinct from auth.uid() and v_pr.dibuat_oleh is not null;
  end if;

  -- coalesce: perbandingan dengan NULL menghasilkan NULL, dan "if not NULL" tidak menolak.
  if not coalesce(v_ok, false) then
    raise exception 'Perubahan status dari "%" ke "%" tidak diizinkan.', v_pr.status, p_status;
  end if;
  if p_status = 'dipesan' and v_pr.supplier_id is null then
    raise exception 'Pilih supplier dulu sebelum menandai dipesan.';
  end if;

  update public.purchase_requests
  set status = p_status,
      eta = case when p_status = 'dikirim' then coalesce(p_eta, eta) else eta end,
      no_surat_jalan = case when p_status = 'dikirim' then coalesce(nullif(trim(p_no_surat_jalan), ''), no_surat_jalan) else no_surat_jalan end
  where id = p_pr_id;
end $$;

-- Gudang/manajer mencatat barang diterima. p_lines: [{"line_id": uuid, "qty": number}] dalam satuan baris.
-- p_tutup = true menutup permintaan walau belum semua diterima (sisa tidak akan datang).
create function public.receive_goods(p_pr_id uuid, p_lines jsonb, p_tutup boolean default false, p_catatan text default null)
returns public.pr_status
language plpgsql security definer set search_path = public
as $$
declare
  v_pr public.purchase_requests;
  v_in jsonb;
  v_line public.purchase_request_lines;
  v_qd numeric;
  v_sisa numeric;
  v_before numeric;
  v_price numeric;
  v_any boolean := false;
  v_status public.pr_status;
begin
  perform public.require_role('gudang', 'manajer');
  select * into v_pr from public.purchase_requests where id = p_pr_id for update;
  if v_pr.id is null then
    raise exception 'Permintaan tidak ditemukan.';
  end if;
  if v_pr.status not in ('dikirim', 'sebagian') then
    raise exception 'Barang hanya bisa diterima setelah pesanan ditandai dikirim.';
  end if;

  for v_in in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    select * into v_line from public.purchase_request_lines
      where id = (v_in ->> 'line_id')::uuid and pr_id = p_pr_id for update;
    if v_line.id is null then
      raise exception 'Baris pesanan tidak valid.';
    end if;
    v_qd := coalesce((v_in ->> 'qty')::numeric, 0) * v_line.faktor;
    continue when v_qd = 0;
    if v_qd < 0 then
      raise exception 'Jumlah diterima tidak boleh negatif.';
    end if;
    v_sisa := v_line.qty * v_line.faktor - v_line.qty_diterima_dasar;
    if v_qd > v_sisa + 0.0005 then
      raise exception 'Jumlah diterima melebihi sisa pesanan.';
    end if;

    select coalesce(sum(qty), 0) into v_before from public.stock_movements where item_id = v_line.item_id;

    insert into public.stock_movements (item_id, qty, tipe, pr_id, catatan, user_id)
    values (v_line.item_id, v_qd, 'terima', p_pr_id, nullif(trim(p_catatan), ''), auth.uid());

    update public.purchase_request_lines set qty_diterima_dasar = qty_diterima_dasar + v_qd where id = v_line.id;

    -- Harga rata-rata tertimbang per satuan dasar.
    select harga_per_satuan / v_line.faktor into v_price from public.purchase_prices where line_id = v_line.id;
    if v_price is not null then
      insert into public.item_costs (item_id, harga_rata, harga_terakhir, updated_at)
      values (v_line.item_id, v_price, v_price, now())
      on conflict (item_id) do update set
        harga_rata = case
          when v_before <= 0 then v_price
          else (v_before * public.item_costs.harga_rata + v_qd * v_price) / (v_before + v_qd)
        end,
        harga_terakhir = v_price,
        updated_at = now();
    end if;
    v_any := true;
  end loop;

  if not v_any and not p_tutup then
    raise exception 'Isi minimal satu jumlah diterima.';
  end if;

  if p_tutup or not exists (
    select 1 from public.purchase_request_lines where pr_id = p_pr_id and qty_diterima_dasar < qty * faktor - 0.0005
  ) then
    v_status := 'selesai';
  else
    v_status := 'sebagian';
  end if;

  update public.purchase_requests set status = v_status where id = p_pr_id;
  return v_status;
end $$;

-- Barang keluar atau rusak/basi. p_qty positif dalam p_satuan.
create function public.record_stock_out(p_item_id uuid, p_qty numeric, p_satuan text, p_tipe public.movement_type, p_catatan text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_qd numeric;
  v_now numeric;
begin
  perform public.require_role('gudang', 'manajer');
  if p_tipe not in ('keluar', 'rusak') then
    raise exception 'Tipe mutasi tidak valid.';
  end if;
  if p_qty is null or p_qty <= 0 then
    raise exception 'Jumlah harus lebih dari 0.';
  end if;
  v_qd := p_qty * public.unit_factor(p_item_id, p_satuan);
  select coalesce(sum(qty), 0) into v_now from public.stock_movements where item_id = p_item_id;
  if v_qd > v_now + 0.0005 then
    raise exception 'Stok tidak cukup. Di gudang tinggal %.', trim(to_char(v_now, 'FM999999990.###'));
  end if;
  insert into public.stock_movements (item_id, qty, tipe, catatan, user_id)
  values (p_item_id, -v_qd, p_tipe, nullif(trim(p_catatan), ''), auth.uid());
end $$;

-- Stok opname: isi jumlah fisik (satuan dasar), sistem mencatat selisihnya.
create function public.stock_opname(p_item_id uuid, p_qty_fisik numeric, p_catatan text)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare
  v_now numeric;
  v_delta numeric;
begin
  perform public.require_role('gudang', 'manajer');
  if p_qty_fisik is null or p_qty_fisik < 0 then
    raise exception 'Jumlah fisik tidak boleh kosong atau negatif.';
  end if;
  if not exists (select 1 from public.items where id = p_item_id) then
    raise exception 'Bahan tidak ditemukan.';
  end if;
  select coalesce(sum(qty), 0) into v_now from public.stock_movements where item_id = p_item_id;
  v_delta := p_qty_fisik - v_now;
  if v_delta <> 0 then
    insert into public.stock_movements (item_id, qty, tipe, catatan, user_id)
    values (p_item_id, v_delta, 'opname', nullif(trim(p_catatan), ''), auth.uid());
  end if;
  return v_delta;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.unit_conversions enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchase_requests enable row level security;
alter table public.purchase_request_lines enable row level security;
alter table public.stock_movements enable row level security;
alter table public.purchase_prices enable row level security;
alter table public.item_costs enable row level security;
alter table public.menu_items enable row level security;
alter table public.recipe_lines enable row level security;
alter table public.audit_log enable row level security;

-- Semua role aktif
create policy profiles_read on public.profiles for select to authenticated
  using ((select public.current_app_role()) is not null);
create policy profiles_manage on public.profiles for update to authenticated
  using ((select public.current_app_role()) = 'manajer')
  with check ((select public.current_app_role()) = 'manajer');

create policy items_read on public.items for select to authenticated
  using ((select public.current_app_role()) is not null);
create policy items_manage on public.items for all to authenticated
  using ((select public.current_app_role()) = 'manajer')
  with check ((select public.current_app_role()) = 'manajer');

create policy conversions_read on public.unit_conversions for select to authenticated
  using ((select public.current_app_role()) is not null);
create policy conversions_manage on public.unit_conversions for all to authenticated
  using ((select public.current_app_role()) = 'manajer')
  with check ((select public.current_app_role()) = 'manajer');

create policy pr_read on public.purchase_requests for select to authenticated
  using ((select public.current_app_role()) is not null);
create policy pr_lines_read on public.purchase_request_lines for select to authenticated
  using ((select public.current_app_role()) is not null);
create policy movements_read on public.stock_movements for select to authenticated
  using ((select public.current_app_role()) is not null);

-- Manajer + purchasing
create policy suppliers_read on public.suppliers for select to authenticated
  using ((select public.current_app_role()) in ('manajer', 'purchasing'));
create policy suppliers_manage on public.suppliers for all to authenticated
  using ((select public.current_app_role()) in ('manajer', 'purchasing'))
  with check ((select public.current_app_role()) in ('manajer', 'purchasing'));

create policy prices_read on public.purchase_prices for select to authenticated
  using ((select public.current_app_role()) in ('manajer', 'purchasing'));

create policy costs_read on public.item_costs for select to authenticated
  using ((select public.current_app_role()) in ('manajer', 'purchasing'));
create policy costs_manage on public.item_costs for all to authenticated
  using ((select public.current_app_role()) = 'manajer')
  with check ((select public.current_app_role()) = 'manajer');

-- Manajer saja
create policy menu_manage on public.menu_items for all to authenticated
  using ((select public.current_app_role()) = 'manajer')
  with check ((select public.current_app_role()) = 'manajer');
create policy recipe_manage on public.recipe_lines for all to authenticated
  using ((select public.current_app_role()) = 'manajer')
  with check ((select public.current_app_role()) = 'manajer');
create policy audit_read on public.audit_log for select to authenticated
  using ((select public.current_app_role()) = 'manajer');

-- ---------------------------------------------------------------------------
-- Hak eksekusi fungsi: tidak untuk anon
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
grant execute on function public.current_app_role() to anon, authenticated;
grant execute on function public.create_purchase_request(date, text, jsonb) to authenticated;
grant execute on function public.update_order(uuid, uuid, jsonb) to authenticated;
grant execute on function public.set_pr_status(uuid, public.pr_status, date, text) to authenticated;
grant execute on function public.receive_goods(uuid, jsonb, boolean, text) to authenticated;
grant execute on function public.record_stock_out(uuid, numeric, text, public.movement_type, text) to authenticated;
grant execute on function public.stock_opname(uuid, numeric, text) to authenticated;
