import { createClient, type Session, type User } from '@supabase/supabase-js';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  readSupabaseEnvConfig,
} from '../../utils/supabaseOrders';
import type {
  AdminAccount,
  AdminOrder,
  AdminOrderFormPayload,
  AdminOrderStatus,
  AdminPaymentStatus,
  CashflowEntry,
  SupabaseCashflowRow,
  SupabaseOrderRow,
} from '../types';
import {
  buildAdminEmailRedirectUrl,
  isMissingAdminSchemaError,
  normalizeAdminEmail,
  validateAdminRegistrationInput,
} from '../utils/adminAuthHelpers';
import type { ParsedSpreadsheetRow } from '../utils/spreadsheetImport';
import {
  buildLinkedCashflowEntry,
  calculateOrderFinancials,
  formatIDR,
  generateAdminOrderCode,
  mapSupabaseCashflowRow,
  mapSupabaseRowToAdminOrder,
  serializeParsedItemsToPesanan,
} from '../utils/adminLedger';

function readAllowedAdminEmails(): string[] {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, string | undefined> }).env
      : undefined;
  const raw = (metaEnv?.VITE_ADMIN_EMAILS ?? '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAuthorizedAdminUser(user: User | null | undefined): boolean {
  if (!user) return false;
  const allowed = readAllowedAdminEmails();
  if (allowed.length === 0) return true;
  const email = (user.email || '').trim().toLowerCase();
  return Boolean(email && allowed.includes(email));
}

export function formatSupabaseAdminError(error: unknown, fallback: string): string {
  const errObj = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: string;
    message?: string;
  };
  const code = (errObj.code || '').trim();
  const message =
    error instanceof Error
      ? error.message.trim()
      : typeof errObj.message === 'string'
        ? errObj.message.trim()
        : '';
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Email atau kata sandi admin salah. Periksa kembali akun di Supabase Authentication.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email admin belum dikonfirmasi di Supabase Auth. Centang Auto Confirm User saat membuat user.';
  }
  if (lower.includes('permission denied')) {
    return `Izin tabel Supabase belum diberikan (${message}). Jalankan ulang query SQL setup Admin terbaru (termasuk bagian GRANT akses tabel) di Supabase SQL Editor.`;
  }
  if (code === '42501' || lower.includes('row-level security')) {
    if (lower.includes('table "orders"')) {
      return `Akses INSERT/UPDATE tabel orders ditolak RLS (${message || '42501'}). Jalankan ulang SQL setup Admin terbaru (kebijakan "Allow admin insert orders") di Supabase SQL Editor.`;
    }
    return `Akses ditolak oleh RLS Supabase (${message || '42501'}). Jalankan query SQL setup Admin terbaru di Supabase SQL Editor dan pastikan email Anda terdaftar di tabel admin_accounts.`;
  }
  if (code === '42703' || (lower.includes('column') && lower.includes('does not exist'))) {
    return 'Kolom admin baru (shipping_fee / discount / invoice_note) belum ada. Jalankan SQL Langkah 3 di Supabase SQL Editor.';
  }
  if (code === '42P01' || lower.includes('does not exist')) {
    return 'Tabel orders atau cashflow_entries belum dibuat. Jalankan SQL Langkah 1 & Langkah 3 di Supabase.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Gagal terhubung ke server Supabase. Periksa koneksi internet Anda.';
  }
  return message || fallback;
}

export async function checkAdminSetupStatus(): Promise<{
  hasAnyAdmin: boolean;
  rbacSchemaReady: boolean;
}> {
  if (!isSupabaseConfigured()) {
    return { hasAnyAdmin: false, rbacSchemaReady: false };
  }
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('has_any_admin');
  if (error) {
    if (isMissingAdminSchemaError(error)) {
      return { hasAnyAdmin: true, rbacSchemaReady: false };
    }
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal memeriksa status pendaftaran admin.')
    );
  }
  return { hasAnyAdmin: Boolean(data), rbacSchemaReady: true };
}

export async function verifyAndBootstrapAdminSession(
  user: User | null | undefined
): Promise<{ authorized: boolean; rbacSchemaReady: boolean; claimedOwner: boolean }> {
  if (!user || !isAuthorizedAdminUser(user)) {
    return { authorized: false, rbacSchemaReady: true, claimedOwner: false };
  }

  const client = getSupabaseClient();
  const { data: isAdmin, error: checkError } = await client.rpc('is_admin_user');
  if (checkError) {
    if (isMissingAdminSchemaError(checkError)) {
      return { authorized: true, rbacSchemaReady: false, claimedOwner: false };
    }
    throw new Error(
      formatSupabaseAdminError(checkError, 'Gagal memverifikasi izin akses admin.')
    );
  }

  if (isAdmin === true) {
    return { authorized: true, rbacSchemaReady: true, claimedOwner: false };
  }

  // If no admin exists yet in admin_accounts, allow this verified user to claim first owner role atomically
  const { data: anyAdmin, error: anyErr } = await client.rpc('has_any_admin');
  if (!anyErr && anyAdmin === false) {
    const metadataName =
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : '';
    const { error: claimErr } = await client.rpc('claim_first_admin', {
      p_full_name: metadataName,
    });
    if (!claimErr) {
      return { authorized: true, rbacSchemaReady: true, claimedOwner: true };
    }
  }

  return { authorized: false, rbacSchemaReady: true, claimedOwner: false };
}

export async function getAdminSession(): Promise<Session | null> {
  if (!isSupabaseConfigured()) return null;
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new Error(formatSupabaseAdminError(error, 'Gagal memeriksa sesi admin.'));
  }
  return data.session;
}

let authTransitionLock = false;

export function isAuthTransitionInProgress(): boolean {
  return authTransitionLock;
}

export function subscribeAdminAuth(
  callback: (session: Session | null) => void
): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const client = getSupabaseClient();
  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return () => subscription.unsubscribe();
}

export async function signInAdminWithPassword(
  email: string,
  password: string
): Promise<{ session: Session; rbacSchemaReady: boolean; claimedOwner: boolean }> {
  const client = getSupabaseClient();
  authTransitionLock = true;
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.session) {
      throw new Error(
        formatSupabaseAdminError(error, 'Gagal masuk ke dashboard admin.')
      );
    }

    const check = await verifyAndBootstrapAdminSession(data.session.user);
    if (!check.authorized) {
      await client.auth.signOut();
      throw new Error(
        'Akun ini belum terdaftar di daftar admin resmi. Minta Owner menambahkan email Anda di tab Kelola Admin.'
      );
    }

    return {
      session: data.session,
      rbacSchemaReady: check.rbacSchemaReady,
      claimedOwner: check.claimedOwner,
    };
  } finally {
    authTransitionLock = false;
  }
}

export async function registerFirstAdminAccount(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{
  session: Session | null;
  needsEmailConfirmation: boolean;
  message: string;
}> {
  const validation = validateAdminRegistrationInput({
    ...input,
    requirePassword: true,
  });
  if (!validation.valid) {
    throw new Error(validation.error || 'Data pendaftaran tidak valid.');
  }

  const status = await checkAdminSetupStatus();
  if (!status.rbacSchemaReady) {
    throw new Error(
      'Tabel & fungsi daftar admin belum dibuat di Supabase. Jalankan query SQL Langkah 4 terlebih dahulu.'
    );
  }
  if (status.hasAnyAdmin) {
    throw new Error(
      'Akun admin pertama sudah terdaftar. Pendaftaran publik otomatis dikunci.'
    );
  }

  const client = getSupabaseClient();
  authTransitionLock = true;
  try {
    const emailRedirectTo = buildAdminEmailRedirectUrl();
    const { data, error } = await client.auth.signUp({
      email: validation.normalizedEmail,
      password: input.password,
      options: {
        emailRedirectTo,
        data: {
          full_name: validation.cleanName,
        },
      },
    });

    if (error) {
      throw new Error(
        formatSupabaseAdminError(error, 'Gagal mendaftarkan akun admin pertama.')
      );
    }

    if (data.session) {
      const { error: claimErr } = await client.rpc('claim_first_admin', {
        p_full_name: validation.cleanName,
      });
      if (claimErr) {
        await client.auth.signOut();
        throw new Error(
          formatSupabaseAdminError(
            claimErr,
            'Gagal mengunci peran admin pertama.'
          )
        );
      }
      return {
        session: data.session,
        needsEmailConfirmation: false,
        message: 'Akun Owner / Admin Pertama berhasil dibuat dan aktif.',
      };
    }

    return {
      session: null,
      needsEmailConfirmation: true,
      message:
        'Akun dibuat! Cek email Anda untuk klik tautan konfirmasi, lalu kembali ke halaman ini untuk login.',
    };
  } finally {
    authTransitionLock = false;
  }
}

export async function signOutAdmin(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const client = getSupabaseClient();
  await client.auth.signOut();
}

export async function fetchAllOrdersAndCashflow(): Promise<{
  orders: AdminOrder[];
  cashflow: CashflowEntry[];
  missingCashflowTable: boolean;
}> {
  const client = getSupabaseClient();

  const [ordersRes, cashflowRes] = await Promise.all([
    client
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false }),
    client
      .from('cashflow_entries')
      .select('*')
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (ordersRes.error) {
    throw new Error(
      formatSupabaseAdminError(ordersRes.error, 'Gagal mengambil data pesanan dari Supabase.')
    );
  }

  const orders = ((ordersRes.data || []) as SupabaseOrderRow[]).map((row) =>
    mapSupabaseRowToAdminOrder(row)
  );

  if (cashflowRes.error) {
    const code = (cashflowRes.error as { code?: string }).code || '';
    const msg = (cashflowRes.error.message || '').toLowerCase();
    if (code === '42P01' || msg.includes('does not exist') || msg.includes('schema cache')) {
      return { orders, cashflow: [], missingCashflowTable: true };
    }
    throw new Error(
      formatSupabaseAdminError(
        cashflowRes.error,
        'Gagal mengambil data arus kas dari Supabase.'
      )
    );
  }

  const cashflow = ((cashflowRes.data || []) as SupabaseCashflowRow[]).map(
    mapSupabaseCashflowRow
  );

  return { orders, cashflow, missingCashflowTable: false };
}

async function syncOrderCashflowInSupabase(order: AdminOrder): Promise<void> {
  const client = getSupabaseClient();
  const shouldRecordIncome =
    order.statusPembayaran === 'Lunas' && order.statusPesanan !== 'Dibatalkan';

  if (!shouldRecordIncome) {
    const { error } = await client
      .from('cashflow_entries')
      .delete()
      .eq('linked_order_id', order.id);
    if (error) {
      throw new Error(
        formatSupabaseAdminError(error, 'Gagal menyinkronkan penghapusan arus kas.')
      );
    }
    return;
  }

  const entry = buildLinkedCashflowEntry(order);
  const { error } = await client.from('cashflow_entries').upsert(
    {
      id: entry.id,
      entry_date: entry.entryDate,
      type: entry.type,
      category: entry.category,
      description: entry.description,
      amount: entry.amount,
      linked_order_id: order.id,
    },
    { onConflict: 'linked_order_id' }
  );

  if (error) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menyinkronkan pemasukan ke arus kas.')
    );
  }
}

export async function createSupabaseAdminOrder(
  payload: AdminOrderFormPayload,
  existingOrders: AdminOrder[]
): Promise<AdminOrder> {
  const client = getSupabaseClient();
  const { totalAmount } = calculateOrderFinancials(
    payload.items,
    payload.shippingFee,
    payload.discount
  );
  const pesananText = serializeParsedItemsToPesanan(payload.items);
  const kodeReferensi = generateAdminOrderCode(existingOrders);

  const { data, error } = await client
    .from('orders')
    .insert({
      kode_referensi: kodeReferensi,
      nama: payload.nama.trim(),
      whatsapp: payload.whatsapp.trim(),
      pesanan: pesananText,
      total_formatted: formatIDR(totalAmount),
      total_numeric: totalAmount,
      pengiriman: payload.pengiriman,
      alamat: payload.alamat.trim() || "Ambil langsung di booth Kopi D'SHYT",
      catatan: payload.catatan.trim(),
      invoice_note: payload.invoiceNote.trim(),
      shipping_fee: Math.max(0, Math.round(payload.shippingFee)),
      discount: Math.max(0, Math.round(payload.discount)),
      metode_pembayaran: payload.metodePembayaran,
      status_pembayaran: payload.statusPembayaran,
      status_pesanan: payload.statusPesanan,
      bukti_pembayaran: payload.buktiPembayaran || '-',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menyimpan pesanan baru ke Supabase.')
    );
  }

  const created = mapSupabaseRowToAdminOrder(data as SupabaseOrderRow);
  await syncOrderCashflowInSupabase(created);
  return created;
}

export async function updateSupabaseAdminOrder(
  orderId: string,
  payload: AdminOrderFormPayload
): Promise<AdminOrder> {
  const client = getSupabaseClient();
  const { totalAmount } = calculateOrderFinancials(
    payload.items,
    payload.shippingFee,
    payload.discount
  );
  const pesananText = serializeParsedItemsToPesanan(payload.items);

  const { data, error } = await client
    .from('orders')
    .update({
      nama: payload.nama.trim(),
      whatsapp: payload.whatsapp.trim(),
      pesanan: pesananText,
      total_formatted: formatIDR(totalAmount),
      total_numeric: totalAmount,
      pengiriman: payload.pengiriman,
      alamat: payload.alamat.trim() || "Ambil langsung di booth Kopi D'SHYT",
      catatan: payload.catatan.trim(),
      invoice_note: payload.invoiceNote.trim(),
      shipping_fee: Math.max(0, Math.round(payload.shippingFee)),
      discount: Math.max(0, Math.round(payload.discount)),
      metode_pembayaran: payload.metodePembayaran,
      status_pembayaran: payload.statusPembayaran,
      status_pesanan: payload.statusPesanan,
    })
    .eq('id', orderId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal memperbarui pesanan di Supabase.')
    );
  }

  const updated = mapSupabaseRowToAdminOrder(data as SupabaseOrderRow);
  await syncOrderCashflowInSupabase(updated);
  return updated;
}

export async function updateSupabasePaymentStatus(
  order: AdminOrder,
  nextStatus: AdminPaymentStatus
): Promise<AdminOrder> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('orders')
    .update({ status_pembayaran: nextStatus })
    .eq('id', order.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal memperbarui status pembayaran.')
    );
  }

  const updated = mapSupabaseRowToAdminOrder(data as SupabaseOrderRow);
  await syncOrderCashflowInSupabase(updated);
  return updated;
}

export async function updateSupabaseOrderStatus(
  order: AdminOrder,
  nextStatus: AdminOrderStatus
): Promise<AdminOrder> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('orders')
    .update({ status_pesanan: nextStatus })
    .eq('id', order.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal memperbarui status pesanan.')
    );
  }

  const updated = mapSupabaseRowToAdminOrder(data as SupabaseOrderRow);
  await syncOrderCashflowInSupabase(updated);
  return updated;
}

export async function updateSupabaseOrderFinancials(
  order: AdminOrder,
  patch: { shippingFee: number; discount: number; invoiceNote: string }
): Promise<AdminOrder> {
  const client = getSupabaseClient();
  const { totalAmount } = calculateOrderFinancials(
    order.items,
    patch.shippingFee,
    patch.discount
  );

  const { data, error } = await client
    .from('orders')
    .update({
      shipping_fee: Math.max(0, Math.round(patch.shippingFee)),
      discount: Math.max(0, Math.round(patch.discount)),
      invoice_note: patch.invoiceNote.trim(),
      total_numeric: totalAmount,
      total_formatted: formatIDR(totalAmount),
    })
    .eq('id', order.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menyimpan rincian ongkir & diskon.')
    );
  }

  const updated = mapSupabaseRowToAdminOrder(data as SupabaseOrderRow);
  await syncOrderCashflowInSupabase(updated);
  return updated;
}

export async function deleteSupabaseAdminOrder(orderId: string): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client.from('orders').delete().eq('id', orderId);
  if (error) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menghapus pesanan dari Supabase.')
    );
  }
}

export async function createSupabaseCashflowEntry(
  input: Omit<CashflowEntry, 'id' | 'createdAt' | 'linkedOrderId'>
): Promise<CashflowEntry> {
  const client = getSupabaseClient();
  const id = `CF-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const { data, error } = await client
    .from('cashflow_entries')
    .insert({
      id,
      entry_date: input.entryDate,
      type: input.type,
      category: input.category,
      description: input.description.trim(),
      amount: Math.max(0, Math.round(input.amount)),
      linked_order_id: null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menyimpan catatan arus kas.')
    );
  }

  return mapSupabaseCashflowRow(data as SupabaseCashflowRow);
}

export async function deleteSupabaseCashflowEntry(entryId: string): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client
    .from('cashflow_entries')
    .delete()
    .eq('id', entryId);
  if (error) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menghapus catatan arus kas.')
    );
  }
}

interface SupabaseAdminAccountRow {
  email: string;
  full_name: string;
  role: 'owner' | 'admin';
  added_by: string;
  created_at: string;
}

function mapAdminAccountRow(row: SupabaseAdminAccountRow): AdminAccount {
  return {
    email: row.email,
    fullName: row.full_name || row.email.split('@')[0],
    role: row.role,
    addedBy: row.added_by || '',
    createdAt: row.created_at,
  };
}

export async function fetchAdminAccounts(): Promise<{
  accounts: AdminAccount[];
  rbacSchemaReady: boolean;
}> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('admin_accounts')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingAdminSchemaError(error)) {
      return { accounts: [], rbacSchemaReady: false };
    }
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal memuat daftar akun admin.')
    );
  }

  return {
    accounts: ((data || []) as SupabaseAdminAccountRow[]).map(mapAdminAccountRow),
    rbacSchemaReady: true,
  };
}

export async function addAndRegisterAdminAccount(input: {
  fullName: string;
  email: string;
  password: string;
  createAuthCredentials: boolean;
  addedByEmail: string;
}): Promise<{ account: AdminAccount; note: string }> {
  const validation = validateAdminRegistrationInput({
    fullName: input.fullName,
    email: input.email,
    password: input.password,
    requirePassword: input.createAuthCredentials,
  });

  if (!validation.valid) {
    throw new Error(validation.error || 'Data admin baru tidak valid.');
  }

  const client = getSupabaseClient();
  const { data, error } = await client
    .from('admin_accounts')
    .insert({
      email: validation.normalizedEmail,
      full_name: validation.cleanName,
      role: 'admin',
      added_by: normalizeAdminEmail(input.addedByEmail),
    })
    .select('*')
    .single();

  if (error || !data) {
    if ((error as { code?: string } | null)?.code === '23505') {
      throw new Error('Email ini sudah terdaftar sebagai admin.');
    }
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal menambahkan admin ke database.')
    );
  }

  const account = mapAdminAccountRow(data as SupabaseAdminAccountRow);

  if (!input.createAuthCredentials) {
    return {
      account,
      note: `Email ${account.email} ditambahkan ke daftar izin admin.`,
    };
  }

  // Use isolated client so registering a teammate does NOT replace active admin session
  const { url, anonKey } = readSupabaseEnvConfig();
  const tempAuthClient = createClient(url, anonKey, {
    auth: {
      storageKey: 'kopi-dshyt-admin-invite-temp',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const emailRedirectTo = buildAdminEmailRedirectUrl();
  const { data: signUpData, error: signUpErr } = await tempAuthClient.auth.signUp({
    email: validation.normalizedEmail,
    password: input.password,
    options: {
      emailRedirectTo,
      data: { full_name: validation.cleanName },
    },
  });

  if (signUpErr) {
    const lower = signUpErr.message.toLowerCase();
    if (lower.includes('already registered')) {
      return {
        account,
        note: `${account.email} sudah memiliki akun Auth dan kini resmi terdaftar sebagai admin.`,
      };
    }
    return {
      account,
      note: `${account.email} ditambahkan ke daftar admin, namun gagal membuat kata sandi otomatis (${signUpErr.message}). Rekan Anda bisa dibuatkan akun lewat Supabase Auth.`,
    };
  }

  if (signUpData.session) {
    return {
      account,
      note: `Akun admin ${account.email} berhasil dibuat dan langsung aktif untuk login.`,
    };
  }

  return {
    account,
    note: `Akun admin ${account.email} dibuat. Minta rekan Anda klik tautan konfirmasi yang dikirim ke emailnya sebelum login.`,
  };
}

export async function removeSupabaseAdminAccount(email: string): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client
    .from('admin_accounts')
    .delete()
    .eq('email', normalizeAdminEmail(email));

  if (error) {
    throw new Error(
      formatSupabaseAdminError(error, 'Gagal mencabut akses admin.')
    );
  }
}

export async function importSupabaseAdminOrders(
  rows: ParsedSpreadsheetRow[]
): Promise<{ importedOrders: AdminOrder[]; syncedCashflowCount: number }> {
  if (rows.length === 0) {
    return { importedOrders: [], syncedCashflowCount: 0 };
  }

  const client = getSupabaseClient();
  const importedOrders: AdminOrder[] = [];
  const chunkSize = 50;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize).map((row) => ({
      created_at: row.createdAt,
      kode_referensi: row.kodeReferensi,
      nama: row.nama,
      whatsapp: row.whatsapp,
      pesanan: row.pesanan,
      total_formatted: row.totalFormatted,
      total_numeric: row.totalNumeric,
      pengiriman: row.pengiriman,
      alamat: row.alamat,
      catatan: row.catatan,
      invoice_note: row.invoiceNote,
      shipping_fee: row.shippingFee,
      discount: row.discount,
      metode_pembayaran: row.metodePembayaran,
      status_pembayaran: row.statusPembayaran,
      status_pesanan: row.statusPesanan,
      bukti_pembayaran: row.buktiPembayaran || '-',
    }));

    const { data, error } = await client
      .from('orders')
      .upsert(chunk, { onConflict: 'kode_referensi', ignoreDuplicates: true })
      .select('*');

    if (error) {
      throw new Error(
        formatSupabaseAdminError(
          error,
          'Gagal mengimport baris transaksi ke tabel orders Supabase.'
        )
      );
    }

    const mapped = ((data || []) as SupabaseOrderRow[]).map((row) =>
      mapSupabaseRowToAdminOrder(row)
    );
    importedOrders.push(...mapped);
  }

  const paidOrders = importedOrders.filter(
    (order) =>
      order.statusPembayaran === 'Lunas' && order.statusPesanan !== 'Dibatalkan'
  );

  if (paidOrders.length > 0) {
    for (let i = 0; i < paidOrders.length; i += chunkSize) {
      const cfChunk = paidOrders.slice(i, i + chunkSize).map((order) => {
        const entry = buildLinkedCashflowEntry(order);
        return {
          id: entry.id,
          entry_date: entry.entryDate,
          type: entry.type,
          category: entry.category,
          description: entry.description,
          amount: entry.amount,
          linked_order_id: order.id,
        };
      });

      const { error: cfErr } = await client
        .from('cashflow_entries')
        .upsert(cfChunk, { onConflict: 'linked_order_id' });

      if (cfErr) {
        throw new Error(
          formatSupabaseAdminError(
            cfErr,
            'Pesanan tersimpan, namun gagal menyinkronkan arus kas otomatis.'
          )
        );
      }
    }
  }

  return {
    importedOrders,
    syncedCashflowCount: paidOrders.length,
  };
}
