-- Langkah Lengkap Admin, Izin Tabel (GRANT), & Keamanan RLS
-- Jalankan query ini di Supabase Dashboard -> SQL Editor -> New Query

-- 0. Pastikan kolom tambahan orders & tabel cashflow_entries sudah ada
alter table public.orders
  add column if not exists shipping_fee integer not null default 0 check (shipping_fee >= 0),
  add column if not exists discount integer not null default 0 check (discount >= 0),
  add column if not exists invoice_note text not null default '';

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

alter table public.orders enable row level security;
alter table public.cashflow_entries enable row level security;

-- 1. Tabel daftar email admin resmi
create table if not exists public.admin_accounts (
  email text primary key,
  full_name text not null default '',
  role text not null default 'admin' check (role in ('owner', 'admin')),
  added_by text not null default '',
  created_at timestamptz not null default now()
);

alter table public.admin_accounts enable row level security;

-- 1b. Berikan hak akses tabel (GRANT) agar role authenticated/anon bisa diproses oleh RLS
grant usage on schema public to anon, authenticated;

revoke all on table public.admin_accounts from anon, public;
grant select, insert, delete on table public.admin_accounts to authenticated;

revoke all on table public.cashflow_entries from anon, public;
grant select, insert, update, delete on table public.cashflow_entries to authenticated;

revoke all on table public.orders from public;
grant insert on table public.orders to anon;
grant select, insert, update, delete on table public.orders to authenticated;

-- 2. Fungsi pengecekan apakah user saat ini terdaftar sebagai admin
create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_accounts
    where lower(email) = lower(coalesce(
      nullif(auth.jwt() ->> 'email', ''),
      (select u.email from auth.users u where u.id = auth.uid()),
      ''
    ))
  );
$$;

revoke all on function public.is_admin_user() from public;
grant execute on function public.is_admin_user() to authenticated;

-- 3. Fungsi pengecekan apakah sudah ada minimal 1 admin (tanpa membocorkan data admin)
create or replace function public.has_any_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_accounts);
$$;

revoke all on function public.has_any_admin() from public;
grant execute on function public.has_any_admin() to anon, authenticated;

-- 4. Fungsi atomik untuk klaim admin pertama (otomatis terkunci permanen setelah ada 1 admin)
create or replace function public.claim_first_admin(p_full_name text default '')
returns public.admin_accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_name text;
  v_row public.admin_accounts;
begin
  v_email := lower(btrim(coalesce(
    nullif(auth.jwt() ->> 'email', ''),
    (select u.email from auth.users u where u.id = auth.uid()),
    ''
  )));
  if v_email = '' then
    raise exception 'Anda harus login atau verifikasi email terlebih dahulu untuk klaim admin.';
  end if;

  lock table public.admin_accounts in share row exclusive mode;

  if exists (select 1 from public.admin_accounts) then
    raise exception 'Akun admin pertama sudah terdaftar. Pendaftaran publik telah dikunci.';
  end if;

  v_name := coalesce(nullif(btrim(p_full_name), ''), split_part(v_email, '@', 1));

  insert into public.admin_accounts (email, full_name, role, added_by)
  values (v_email, v_name, 'owner', 'first-setup')
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.claim_first_admin(text) from public;
grant execute on function public.claim_first_admin(text) to authenticated;

-- 5. Policy akses tabel admin_accounts hanya untuk admin terdaftar
drop policy if exists "Admins can view admin accounts" on public.admin_accounts;
create policy "Admins can view admin accounts"
  on public.admin_accounts
  for select
  to authenticated
  using (public.is_admin_user());

drop policy if exists "Admins can add admin accounts" on public.admin_accounts;
create policy "Admins can add admin accounts"
  on public.admin_accounts
  for insert
  to authenticated
  with check (
    public.is_admin_user()
    and email = lower(btrim(email))
    and char_length(email) > 3
    and role = 'admin'
  );

drop policy if exists "Admins can delete non-owner admin accounts" on public.admin_accounts;
create policy "Admins can delete non-owner admin accounts"
  on public.admin_accounts
  for delete
  to authenticated
  using (
    public.is_admin_user()
    and role <> 'owner'
    and lower(email) <> lower(coalesce(
      nullif(auth.jwt() ->> 'email', ''),
      (select u.email from auth.users u where u.id = auth.uid()),
      ''
    ))
  );

-- 6. Policy orders & cashflow_entries khusus admin terdaftar
drop policy if exists "Allow admin insert orders" on public.orders;
create policy "Allow admin insert orders"
  on public.orders
  for insert
  to authenticated
  with check (public.is_admin_user());

drop policy if exists "Allow admin select orders" on public.orders;
create policy "Allow admin select orders"
  on public.orders
  for select
  to authenticated
  using (public.is_admin_user());

drop policy if exists "Allow admin update orders" on public.orders;
create policy "Allow admin update orders"
  on public.orders
  for update
  to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());

drop policy if exists "Allow admin delete orders" on public.orders;
create policy "Allow admin delete orders"
  on public.orders
  for delete
  to authenticated
  using (public.is_admin_user());

drop policy if exists "Allow admin all cashflow" on public.cashflow_entries;
create policy "Allow admin all cashflow"
  on public.cashflow_entries
  for all
  to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());
