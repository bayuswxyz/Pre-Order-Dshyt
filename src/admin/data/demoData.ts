import type { AdminOrder, CashflowEntry } from '../types';
import {
  formatIDR,
  parsePesananString,
  syncOrderToCashflowList,
} from '../utils/adminLedger';

function createDemoOrder(
  partial: Omit<
    AdminOrder,
    'items' | 'itemsSubtotal' | 'totalNumeric' | 'totalFormatted'
  >
): AdminOrder {
  const items = parsePesananString(partial.pesanan);
  const itemsSubtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const totalNumeric = Math.max(
    0,
    itemsSubtotal + partial.shippingFee - partial.discount
  );

  return {
    ...partial,
    items,
    itemsSubtotal,
    totalNumeric,
    totalFormatted: formatIDR(totalNumeric),
  };
}

export function buildDemoOrders(): AdminOrder[] {
  return [
    createDemoOrder({
      id: 'demo-ord-1',
      createdAt: '2026-12-05T02:15:00.000Z',
      kodeReferensi: 'DSHYT-261205-001',
      nama: 'Nadia Kusuma',
      whatsapp: '081289441102',
      pesanan:
        'Coffee Milk DSHYT (2x: Less Ice, Less Sugar) | Espresso Pouch (1x)',
      shippingFee: 0,
      discount: 0,
      pengiriman: 'Delivery (Kampus)',
      alamat: 'Fakultas Teknik Gedung C Lt. 2',
      catatan: 'Titip di meja resepsionis ya kak',
      invoiceNote: 'Terima kasih sudah ngopi di Kopi D’SHYT!',
      metodePembayaran: 'QR',
      statusPembayaran: 'Lunas',
      statusPesanan: 'Selesai',
      buktiPembayaran: 'qris-nadia-001.jpg',
    }),
    createDemoOrder({
      id: 'demo-ord-2',
      createdAt: '2026-12-05T03:05:00.000Z',
      kodeReferensi: 'DSHYT-261205-002',
      nama: 'Dimas Wijaya',
      whatsapp: '085712349988',
      pesanan:
        'Anti Blanc Dshyt (1x: Normal Ice, Normal Sugar) | Orange Anti Blanc Dshyt (1x: Less Ice, Less Sugar)',
      shippingFee: 0,
      discount: 0,
      pengiriman: 'Delivery (Kampus)',
      alamat: 'Perpustakaan Pusat Lt. 1',
      catatan: '',
      invoiceNote: '',
      metodePembayaran: 'QR',
      statusPembayaran: 'Menunggu Konfirmasi',
      statusPesanan: 'Baru',
      buktiPembayaran: 'qris-dimas-002.jpg',
    }),
    createDemoOrder({
      id: 'demo-ord-3',
      createdAt: '2026-12-05T03:40:00.000Z',
      kodeReferensi: 'DSHYT-261205-003',
      nama: 'Aulia Rahman',
      whatsapp: '082199887766',
      pesanan:
        'Americano Lemon (2x: Normal Ice, No Sugar, Extra Shot Espresso) | Chocolate Vanilla (1x: Less Ice, Normal Sugar)',
      shippingFee: 5000,
      discount: 0,
      pengiriman: 'Delivery (Luar Kampus)',
      alamat: 'Jl. Gerilya No. 14 Kos Pagar Hijau',
      catatan: 'Kabari kalau kurir sudah dekat',
      invoiceNote: 'Ongkir area luar kampus Rp 5.000',
      metodePembayaran: 'Cash',
      statusPembayaran: 'Pending',
      statusPesanan: 'Diproses',
      buktiPembayaran: '-',
    }),
    createDemoOrder({
      id: 'demo-ord-4',
      createdAt: '2026-12-05T04:10:00.000Z',
      kodeReferensi: 'DSHYT-261205-004',
      nama: 'Sinta Permata',
      whatsapp: '081344556677',
      pesanan:
        'Orange Blanc Dshyt (2x: Normal Ice, Less Sugar) | Mochachino (1x: Normal Ice, Normal Sugar)',
      shippingFee: 0,
      discount: 2000,
      pengiriman: 'Ambil di Tempat',
      alamat: "Ambil langsung di booth Kopi D'SHYT",
      catatan: 'Ambil jam 13.30',
      invoiceNote: 'Promo bundle teman kampus',
      metodePembayaran: 'QR',
      statusPembayaran: 'Lunas',
      statusPesanan: 'Siap / Diantar',
      buktiPembayaran: 'qris-sinta-004.jpg',
    }),
    createDemoOrder({
      id: 'demo-ord-5',
      createdAt: '2026-12-04T07:20:00.000Z',
      kodeReferensi: 'DSHYT-261204-005',
      nama: 'Bagas Prakoso',
      whatsapp: '089611223344',
      pesanan:
        'Coffee Vanilla Milk (2x: Normal Ice, Normal Sugar) | Orange Sparkling (2x: Normal Ice, Less Sugar)',
      shippingFee: 0,
      discount: 0,
      pengiriman: 'Delivery (Kampus)',
      alamat: 'Gedung Ekonomi Ruang 304',
      catatan: '',
      invoiceNote: '',
      metodePembayaran: 'Cash',
      statusPembayaran: 'Lunas',
      statusPesanan: 'Selesai',
      buktiPembayaran: '-',
    }),
  ];
}

export function buildDemoCashflow(orders: AdminOrder[]): CashflowEntry[] {
  let entries: CashflowEntry[] = [
    {
      id: 'CF-DEMO-1',
      createdAt: '2026-12-04T01:00:00.000Z',
      entryDate: '2026-12-04',
      type: 'Masuk',
      category: 'Modal Tambahan',
      description: 'Saldo kas operasional awal minggu',
      amount: 150000,
      linkedOrderId: null,
    },
    {
      id: 'CF-DEMO-2',
      createdAt: '2026-12-04T04:00:00.000Z',
      entryDate: '2026-12-04',
      type: 'Keluar',
      category: 'Bahan Baku (Biji Kopi, Susu, Sirup)',
      description: 'Restok susu UHT & sirup jeruk',
      amount: 85000,
      linkedOrderId: null,
    },
    {
      id: 'CF-DEMO-3',
      createdAt: '2026-12-05T00:30:00.000Z',
      entryDate: '2026-12-05',
      type: 'Keluar',
      category: 'Kemasan (Cup, Pouch, Sedotan, Es)',
      description: 'Es batu kristal & cup 16oz',
      amount: 25000,
      linkedOrderId: null,
    },
  ];

  for (const order of orders) {
    entries = syncOrderToCashflowList(order, entries);
  }

  return entries;
}
