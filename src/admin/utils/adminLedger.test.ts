import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsappReceiptMessage,
  buildWhatsappReceiptUrl,
  calculateOrderFinancials,
  computeCashflowWithBalance,
  computeProductBreakdown,
  computeSalesKpi,
  parsePesananString,
  sanitizeWhatsappLink,
  serializeParsedItemsToPesanan,
  syncOrderToCashflowList,
} from './adminLedger';
import type { AdminOrder, CashflowEntry } from '../types';

function makeOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  const pesanan =
    overrides.pesanan ??
    'Coffee Milk DSHYT (2x: Normal Ice, Less Sugar, Extra Shot Espresso) | Espresso Pouch (1x)';
  const items = overrides.items ?? parsePesananString(pesanan);
  const subtotal = items.reduce((s, it) => s + it.subtotal, 0);
  const shippingFee = overrides.shippingFee ?? 0;
  const discount = overrides.discount ?? 0;
  const totalNumeric = overrides.totalNumeric ?? subtotal + shippingFee - discount;

  return {
    id: overrides.id ?? 'ord-1',
    createdAt: overrides.createdAt ?? '2026-12-05T03:00:00.000Z',
    kodeReferensi: overrides.kodeReferensi ?? 'DSHYT-261205-001',
    nama: overrides.nama ?? 'Raka Pratama',
    whatsapp: overrides.whatsapp ?? '081234567890',
    pesanan,
    items,
    itemsSubtotal: subtotal,
    shippingFee,
    discount,
    totalNumeric,
    totalFormatted: `Rp ${totalNumeric.toLocaleString('id-ID')}`,
    pengiriman: overrides.pengiriman ?? 'Delivery (Kampus)',
    alamat: overrides.alamat ?? 'Gedung Teknik Lt. 2',
    catatan: overrides.catatan ?? '',
    invoiceNote: overrides.invoiceNote ?? '',
    metodePembayaran: overrides.metodePembayaran ?? 'QR',
    statusPembayaran: overrides.statusPembayaran ?? 'Lunas',
    statusPesanan: overrides.statusPesanan ?? 'Baru',
    buktiPembayaran: overrides.buktiPembayaran ?? '-',
  };
}

test('parsePesananString parses customized storefront orders and Espresso Pouch cleanly', () => {
  const parsed = parsePesananString(
    'Coffee Milk DSHYT (2x: Normal Ice, Less Sugar, Extra Shot Espresso) | Espresso Pouch (3x)'
  );
  assert.equal(parsed.length, 2);

  assert.equal(parsed[0].menuId, 'coffee-milk-dshyt');
  assert.equal(parsed[0].qty, 2);
  // 13000 + 9000 extra shot = 22000
  assert.equal(parsed[0].unitPrice, 22000);
  assert.equal(parsed[0].subtotal, 44000);
  assert.equal(parsed[0].optionsSummary, 'Normal Ice, Less Sugar, Extra Shot Espresso');

  assert.equal(parsed[1].menuId, 'espresso-pouch');
  assert.equal(parsed[1].qty, 3);
  assert.equal(parsed[1].unitPrice, 10000);
  assert.equal(parsed[1].subtotal, 30000);
  assert.equal(parsed[1].optionsSummary, '');
});

test('serializeParsedItemsToPesanan round-trips with parsePesananString', () => {
  const original = 'Anti Blanc Dshyt (1x: Less Ice, Normal Sugar) | Espresso Pouch (2x)';
  const parsed = parsePesananString(original);
  const serialized = serializeParsedItemsToPesanan(parsed);
  assert.equal(serialized, original);
});

test('calculateOrderFinancials respects shipping fee, discount, and non-negative floor', () => {
  const res = calculateOrderFinancials(
    [{ qty: 2, unitPrice: 13000 }],
    5000,
    3000
  );
  assert.equal(res.itemsSubtotal, 26000);
  assert.equal(res.totalAmount, 28000);

  const floored = calculateOrderFinancials([{ qty: 1, unitPrice: 10000 }], 0, 50000);
  assert.equal(floored.totalAmount, 0);
});

test('computeSalesKpi and computeProductBreakdown aggregate active vs cancelled orders accurately', () => {
  const orders: AdminOrder[] = [
    makeOrder({ id: '1', statusPembayaran: 'Lunas', statusPesanan: 'Selesai' }), // 2 Coffee Milk + 1 Espresso = 74.000
    makeOrder({
      id: '2',
      pesanan: 'Orange Blanc Dshyt (2x: Normal Ice, Normal Sugar)',
      statusPembayaran: 'Pending',
      statusPesanan: 'Diproses',
    }), // 24.000
    makeOrder({
      id: '3',
      pesanan: 'Mochachino (5x)',
      statusPembayaran: 'Dibatalkan',
      statusPesanan: 'Dibatalkan',
    }), // excluded
  ];

  const kpi = computeSalesKpi(orders);
  assert.equal(kpi.totalOrders, 2);
  assert.equal(kpi.totalCups, 5);
  assert.equal(kpi.paidRevenue, 54000);
  assert.equal(kpi.pendingRevenue, 24000);
  assert.equal(kpi.activeQueueCount, 1);

  const breakdown = computeProductBreakdown(orders, undefined, false);
  const coffeeMilk = breakdown.find((r) => r.menuId === 'coffee-milk-dshyt');
  const mocha = breakdown.find((r) => r.menuId === 'mochachino');
  assert.equal(coffeeMilk?.qtySold, 2);
  assert.equal(mocha?.qtySold, 0);
});

test('syncOrderToCashflowList and computeCashflowWithBalance track paid orders and balance', () => {
  const paidOrder = makeOrder({ id: 'ord-10', statusPembayaran: 'Lunas' });
  const initial: CashflowEntry[] = [
    {
      id: 'CF-1',
      createdAt: '2026-12-04T10:00:00.000Z',
      entryDate: '2026-12-04',
      type: 'Keluar',
      category: 'Bahan Baku (Biji Kopi, Susu, Sirup)',
      description: 'Beli susu UHT 1 dus',
      amount: 50000,
    },
  ];

  const afterPaid = syncOrderToCashflowList(paidOrder, initial);
  const cashflowSummary = computeCashflowWithBalance(afterPaid);
  assert.equal(cashflowSummary.totalIncome, 54000);
  assert.equal(cashflowSummary.totalExpense, 50000);
  assert.equal(cashflowSummary.netBalance, 4000);

  const revertedOrder = { ...paidOrder, statusPembayaran: 'Pending' as const };
  const afterUnpaid = syncOrderToCashflowList(revertedOrder, afterPaid);
  assert.equal(afterUnpaid.length, 1);
});

test('sanitizeWhatsappLink formats Indonesian local 08xx numbers to wa.me/628xx', () => {
  assert.equal(
    sanitizeWhatsappLink('0812-3456-7890'),
    'https://wa.me/6281234567890'
  );
  assert.equal(sanitizeWhatsappLink('invalid'), '');
});

test('buildWhatsappReceiptMessage and buildWhatsappReceiptUrl format full digital receipt link', () => {
  const order = makeOrder({
    kodeReferensi: 'DSHYT-261206-010',
    nama: 'Raka Pratama',
    whatsapp: '0812-9988-7766',
    shippingFee: 3000,
    discount: 2000,
    totalNumeric: 55000,
    statusPembayaran: 'Lunas',
    statusPesanan: 'Siap / Diantar',
    invoiceNote: 'Silakan ambil di booth utama.',
  });

  const text = buildWhatsappReceiptMessage(order);
  assert.match(text, /DSHYT-261206-010/);
  assert.match(text, /Raka Pratama/);
  assert.match(text, /2x Coffee Milk D'SHYT/);
  assert.match(text, /Ongkir: Rp 3\.000/);
  assert.match(text, /Diskon: -Rp 2\.000/);
  assert.match(text, /Total Bayar: Rp 55\.000/);
  assert.match(text, /QR \(LUNAS\)/);
  assert.match(text, /Silakan ambil di booth utama\./);

  const url = buildWhatsappReceiptUrl(order);
  assert.ok(url.startsWith('https://wa.me/6281299887766?text='));
  assert.ok(decodeURIComponent(url).includes('DSHYT-261206-010'));

  assert.equal(
    buildWhatsappReceiptUrl(makeOrder({ whatsapp: '-' })),
    ''
  );
});
