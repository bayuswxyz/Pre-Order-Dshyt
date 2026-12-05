import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupabaseOrderRecord,
  formatSupabaseOrderError,
  isSupabaseConfigured,
  submitOrderToSupabase,
  type OrdersInsertClient,
  type SupabaseOrderInsertRecord,
} from './supabaseOrders';
import type { OrderSubmissionPayload } from './order';

const SAMPLE_PAYLOAD: OrderSubmissionPayload = {
  nama: '  Bayu Satrio  ',
  whatsapp: '081234567890',
  pesanan: 'Espresso Pouch (2x) | Coffee Milk DSHYT (1x: Less Ice, Less Sugar)',
  total: 'Rp 33.000',
  totalNumeric: 33000,
  pengiriman: 'Delivery (Kampus)',
  alamat: 'Fakultas Teknik Lt. 2',
  catatan: 'Titip di lobby',
  metodePembayaran: 'QR',
  statusPembayaran: 'Menunggu Konfirmasi',
  buktiPembayaran: '-',
  fileData: '',
  fileName: '',
  fileType: '',
  kodeReferensi: 'DSHYT-SUPA01',
};

test('isSupabaseConfigured validates URL and anon key cleanly', () => {
  assert.equal(isSupabaseConfigured({ url: '', anonKey: '' }), false);
  assert.equal(
    isSupabaseConfigured({ url: 'https://your-supabase.supabase.co', anonKey: 'abc' }),
    false
  );
  assert.equal(
    isSupabaseConfigured({ url: 'not-a-url', anonKey: 'sb_publishable_123' }),
    false
  );
  assert.equal(
    isSupabaseConfigured({
      url: 'https://xyzcompany.supabase.co',
      anonKey: 'sb_publishable_12345',
    }),
    true
  );
});

test('buildSupabaseOrderRecord maps OrderSubmissionPayload 1-to-1 to public.orders columns', () => {
  const record = buildSupabaseOrderRecord(SAMPLE_PAYLOAD);
  assert.deepEqual(record, {
    kode_referensi: 'DSHYT-SUPA01',
    nama: 'Bayu Satrio',
    whatsapp: '081234567890',
    pesanan: 'Espresso Pouch (2x) | Coffee Milk DSHYT (1x: Less Ice, Less Sugar)',
    total_formatted: 'Rp 33.000',
    total_numeric: 33000,
    pengiriman: 'Delivery (Kampus)',
    alamat: 'Fakultas Teknik Lt. 2',
    catatan: 'Titip di lobby',
    metode_pembayaran: 'QR',
    status_pembayaran: 'Menunggu Konfirmasi',
    status_pesanan: 'Baru',
    bukti_pembayaran: '-',
  });

  const cashRecord = buildSupabaseOrderRecord({
    ...SAMPLE_PAYLOAD,
    metodePembayaran: 'Cash',
    statusPembayaran: 'Menunggu Konfirmasi',
    buktiPembayaran: 'https://example.com/stale',
  });
  assert.equal(cashRecord.metode_pembayaran, 'Cash');
  assert.equal(cashRecord.status_pembayaran, 'Pending');
  assert.equal(cashRecord.bukti_pembayaran, '-');
});

test('submitOrderToSupabase inserts mapped record and translates Supabase errors cleanly', async () => {
  const inserted: SupabaseOrderInsertRecord[] = [];
  const okClient: OrdersInsertClient = {
    from(table) {
      assert.equal(table, 'orders');
      return {
        async insert(values) {
          inserted.push(values);
          return { error: null };
        },
      };
    },
  };

  const result = await submitOrderToSupabase(SAMPLE_PAYLOAD, { client: okClient });
  assert.equal(inserted.length, 1);
  assert.equal(result.kode_referensi, 'DSHYT-SUPA01');
  assert.equal(result.total_numeric, 33000);

  const rlsClient: OrdersInsertClient = {
    from() {
      return {
        async insert() {
          return {
            error: {
              code: '42501',
              message: 'new row violates row-level security policy for table "orders"',
            },
          };
        },
      };
    },
  };

  await assert.rejects(
    () => submitOrderToSupabase(SAMPLE_PAYLOAD, { client: rlsClient }),
    /policy INSERT publik/i
  );

  assert.match(
    formatSupabaseOrderError({ code: '42P01', message: 'relation "public.orders" does not exist' }, 'Cash'),
    /Tabel orders belum ditemukan/i
  );
  assert.match(
    formatSupabaseOrderError({ code: '23505', message: 'duplicate key value violates unique constraint' }, 'Cash'),
    /Kode referensi pesanan sudah tercatat/i
  );
  assert.match(
    formatSupabaseOrderError(new TypeError('Failed to fetch'), 'QR'),
    /database Supabase/i
  );
});
