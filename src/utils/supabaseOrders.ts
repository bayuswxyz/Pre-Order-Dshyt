import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DeliveryType, OrderSubmissionPayload, PaymentMethod, PaymentStatus } from './order';

export interface SupabaseEnvConfig {
  url?: string;
  anonKey?: string;
}

export interface SupabaseOrderInsertRecord {
  kode_referensi: string;
  nama: string;
  whatsapp: string;
  pesanan: string;
  total_formatted: string;
  total_numeric: number;
  pengiriman: DeliveryType;
  alamat: string;
  catatan: string;
  metode_pembayaran: PaymentMethod;
  status_pembayaran: PaymentStatus;
  status_pesanan: 'Baru';
  bukti_pembayaran: string;
}

export interface SupabaseOrderErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export interface OrdersInsertClient {
  from: (table: string) => {
    insert: (values: SupabaseOrderInsertRecord) => Promise<{ error: SupabaseOrderErrorLike | null }>;
  };
}

let cachedClientKey = '';
let cachedClient: SupabaseClient | null = null;

export function readSupabaseEnvConfig(override?: SupabaseEnvConfig): {
  url: string;
  anonKey: string;
} {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, string | undefined> }).env
      : undefined;

  const url = (override?.url ?? metaEnv?.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = (override?.anonKey ?? metaEnv?.VITE_SUPABASE_ANON_KEY ?? '').trim();

  return { url, anonKey };
}

export function isSupabaseConfigured(override?: SupabaseEnvConfig): boolean {
  const { url, anonKey } = readSupabaseEnvConfig(override);
  if (!url || !anonKey) return false;
  if (!/^https?:\/\/.+/i.test(url)) return false;
  if (/your[-_ ]?supabase/i.test(url) || /your[-_ ]?anon/i.test(anonKey)) return false;
  return true;
}

export function getSupabaseClient(override?: SupabaseEnvConfig): SupabaseClient {
  const { url, anonKey } = readSupabaseEnvConfig(override);
  if (!isSupabaseConfigured({ url, anonKey })) {
    throw new Error('Konfigurasi Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) belum diisi.');
  }

  const nextKey = `${url}::${anonKey}`;
  if (!cachedClient || cachedClientKey !== nextKey) {
    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
    cachedClientKey = nextKey;
  }

  return cachedClient;
}

export function buildSupabaseOrderRecord(
  payload: OrderSubmissionPayload
): SupabaseOrderInsertRecord {
  const isCash = payload.metodePembayaran === 'Cash';

  return {
    kode_referensi: payload.kodeReferensi.trim(),
    nama: payload.nama.trim(),
    whatsapp: payload.whatsapp.trim(),
    pesanan: payload.pesanan.trim(),
    total_formatted: payload.total,
    total_numeric: Math.max(0, Math.round(payload.totalNumeric)),
    pengiriman: payload.pengiriman,
    alamat: payload.alamat.trim(),
    catatan: payload.catatan.trim(),
    metode_pembayaran: isCash ? 'Cash' : 'QR',
    status_pembayaran: isCash ? 'Pending' : payload.statusPembayaran,
    status_pesanan: 'Baru',
    bukti_pembayaran: isCash ? '-' : payload.buktiPembayaran || '-',
  };
}

export function formatSupabaseOrderError(
  error: unknown,
  metodePembayaran: PaymentMethod
): string {
  const errObj = (typeof error === 'object' && error !== null ? error : {}) as SupabaseOrderErrorLike;
  const code = typeof errObj.code === 'string' ? errObj.code.trim() : '';
  const rawMessage =
    error instanceof Error
      ? error.message.trim()
      : typeof errObj.message === 'string'
        ? errObj.message.trim()
        : '';
  const lower = rawMessage.toLowerCase();

  if (
    !rawMessage ||
    lower === 'failed to fetch' ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('fetch')
  ) {
    if (metodePembayaran === 'QR') {
      return 'Gagal mengirim pesanan QR ke database Supabase. Periksa koneksi internet Anda lalu coba lagi.';
    }
    return 'Gagal terhubung ke database Supabase. Periksa koneksi internet Anda lalu coba kirim ulang.';
  }

  if (code === '42501' || lower.includes('row-level security')) {
    return 'Izin insert ke tabel orders di Supabase ditolak (RLS). Pastikan policy INSERT publik sudah aktif.';
  }

  if (code === '42P01' || (lower.includes('relation') && lower.includes('orders'))) {
    return 'Tabel orders belum ditemukan di Supabase. Jalankan SQL Langkah 1 terlebih dahulu.';
  }

  if (code === '23505' || lower.includes('duplicate key')) {
    return 'Kode referensi pesanan sudah tercatat. Silakan kirim ulang untuk membuat kode baru.';
  }

  if (lower.includes('invalid api key') || lower.includes('jwt')) {
    return 'Kunci API Supabase (VITE_SUPABASE_ANON_KEY) tidak valid. Periksa kembali pengaturan environment variable.';
  }

  return `Gagal menyimpan pesanan ke Supabase: ${rawMessage}`;
}

export async function submitOrderToSupabase(
  payload: OrderSubmissionPayload,
  options?: {
    client?: OrdersInsertClient;
    env?: SupabaseEnvConfig;
  }
): Promise<SupabaseOrderInsertRecord> {
  const client = options?.client ?? getSupabaseClient(options?.env);
  const record = buildSupabaseOrderRecord(payload);

  const { error } = await client.from('orders').insert(record);
  if (error) {
    throw new Error(formatSupabaseOrderError(error, payload.metodePembayaran));
  }

  return record;
}
