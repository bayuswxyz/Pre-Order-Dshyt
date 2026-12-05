-- Langkah 3: Kolom Tambahan Orders (Nota Digital), Tabel Arus Kas, & Policy Admin
-- Jalankan query ini di Supabase Dashboard -> SQL Editor -> New Query

-- 1. Tambah kolom ongkir, diskon, dan catatan nota pada tabel public.orders
alter table public.orders
  add column if not exists shipping_fee integer not null default 0 check (shipping_fee >= 0),
  add column if not exists discount integer not null default 0 check (discount >= 0),
  add column if not exists invoice_note text not null default '';

-- 2. Policy akses penuh tabel orders untuk Admin yang login (Supabase Auth)
drop policy if exists "Allow admin select orders" on public.orders;
create policy "Allow admin select orders"
  on public.orders
  for select
  to authenticated
  using (true);

drop policy if exists "Allow admin update orders" on public.orders;
create policy "Allow admin update orders"
  on public.orders
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Allow admin delete orders" on public.orders;
create policy "Allow admin delete orders"
  on public.orders
  for delete
  to authenticated
  using (true);

-- 3. Buat tabel arus kas (pemasukan otomatis dari pesanan Lunas + pengeluaran/pemasukan manual)
create table if not exists public.cashflow_entries (
  id text primary key,
  created_at timestamptz not null default now(),
  entry_date date not null default current_date,
  type text not null check (type in ('Masuk', 'Keluar')),
  category text not null,
  description text not null,
  amount integer not null check (amount >= 0),
  linked_order_id uuid unique references public.orders(id) on delete cascade
);

create index if not exists cashflow_entries_date_idx
  on public.cashflow_entries (entry_date desc, created_at desc);

alter table public.cashflow_entries enable row level security;

drop policy if exists "Allow admin all cashflow" on public.cashflow_entries;
create policy "Allow admin all cashflow"
  on public.cashflow_entries
  for all
  to authenticated
  using (true)
  with check (true);
