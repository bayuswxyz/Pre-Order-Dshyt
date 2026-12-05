-- Langkah 1: Tabel Database Pesanan Kopi D'SHYT + Keamanan RLS
-- Jalankan query ini di Supabase Dashboard -> SQL Editor -> New Query

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kode_referensi text not null unique,
  nama text not null,
  whatsapp text not null,
  pesanan text not null,
  total_formatted text not null,
  total_numeric integer not null check (total_numeric >= 0),
  pengiriman text not null check (
    pengiriman in (
      'Delivery (Kampus)',
      'Delivery (Luar Kampus)',
      'Ambil di Tempat'
    )
  ),
  alamat text not null,
  catatan text not null default '',
  metode_pembayaran text not null check (
    metode_pembayaran in ('Cash', 'QR')
  ),
  status_pembayaran text not null default 'Pending' check (
    status_pembayaran in (
      'Pending',
      'Menunggu Konfirmasi',
      'Lunas',
      'Dibatalkan'
    )
  ),
  status_pesanan text not null default 'Baru' check (
    status_pesanan in (
      'Baru',
      'Diproses',
      'Siap / Diantar',
      'Selesai',
      'Dibatalkan'
    )
  ),
  bukti_pembayaran text not null default '-'
);

create index if not exists orders_created_at_idx
  on public.orders (created_at desc);

create index if not exists orders_status_pembayaran_idx
  on public.orders (status_pembayaran);

-- Aktifkan Row Level Security (RLS)
alter table public.orders enable row level security;

-- Pelanggan umum hanya boleh mengirim pesanan baru (INSERT),
-- dan tidak bisa membaca/mengubah pesanan milik pelanggan lain.
drop policy if exists "Allow public insert orders" on public.orders;
create policy "Allow public insert orders"
  on public.orders
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(nama)) > 0
    and char_length(btrim(whatsapp)) >= 9
    and char_length(btrim(pesanan)) > 0
    and total_numeric > 0
  );
