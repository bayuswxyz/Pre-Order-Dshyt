import { MENU_ITEMS, type MenuItem } from '../../data/menu';
import { EXTRA_SHOT_PRICE, formatRupiah } from '../../utils/order';
import type {
  AdminOrder,
  AdminOrderStatus,
  AdminPaymentStatus,
  CashflowEntry,
  CashflowRowWithBalance,
  ParsedOrderItem,
  ProductBreakdownRow,
  SalesKpiSummary,
  SupabaseCashflowRow,
  SupabaseOrderRow,
} from '../types';

export const ADMIN_ORDER_STATUSES: AdminOrderStatus[] = [
  'Baru',
  'Diproses',
  'Siap / Diantar',
  'Selesai',
  'Dibatalkan',
];

export const ADMIN_PAYMENT_STATUSES: AdminPaymentStatus[] = [
  'Pending',
  'Menunggu Konfirmasi',
  'Lunas',
  'Dibatalkan',
];

export const CASHFLOW_CATEGORIES = {
  Masuk: ['Penjualan Pre-Order', 'Modal Tambahan', 'Lainnya'],
  Keluar: [
    'Bahan Baku (Biji Kopi, Susu, Sirup)',
    'Kemasan (Cup, Pouch, Sedotan, Es)',
    'Operasional & Kurir',
    'Alat & Perawatan',
    'Lainnya',
  ],
} as const;

export function formatIDR(amount: number): string {
  return formatRupiah(amount);
}

export function formatWIB(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function toJakartaDateKey(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
  } catch {
    // fallback below
  }
  return date.toISOString().slice(0, 10);
}

function normalizeLookupName(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findMenuItemByText(
  rawName: string,
  catalog: MenuItem[] = MENU_ITEMS
): MenuItem | undefined {
  const target = normalizeLookupName(rawName);
  if (!target) return undefined;

  return catalog.find(
    (item) =>
      normalizeLookupName(item.cartKey) === target ||
      normalizeLookupName(item.name) === target ||
      normalizeLookupName(item.id) === target
  );
}

/**
 * Parses storefront `pesanan` string such as:
 * "Coffee Milk DSHYT (2x: Normal Ice, Less Sugar, Extra Shot Espresso) | Espresso Pouch (1x)"
 * Also supports legacy formats like "2x Espresso Pouch" or comma/newline separated entries.
 */
export function parsePesananString(
  pesananText: string,
  catalog: MenuItem[] = MENU_ITEMS
): ParsedOrderItem[] {
  const trimmed = (pesananText || '').trim();
  if (!trimmed) return [];

  const segments = trimmed
    .split(/\s*\|\s*|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ParsedOrderItem[] = [];

  segments.forEach((segment, index) => {
    let rawName = segment;
    let qty = 1;
    let optionsSummary = '';

    // Format A: "Product Name (2x: Normal Ice, Less Sugar)" or "Product Name (2x - Normal Ice)" or "Product Name (2x)"
    const parenMatch = /^(.+?)\s*\((\d+)\s*x(?:\s*[:\-]\s*(.+?))?\)$/i.exec(segment);
    if (parenMatch) {
      rawName = parenMatch[1].trim();
      qty = Math.max(1, Number.parseInt(parenMatch[2], 10) || 1);
      optionsSummary = (parenMatch[3] || '').trim();
    } else {
      // Format B: "2x Product Name"
      const prefixQtyMatch = /^(\d+)\s*[x×]\s*(.+)$/i.exec(segment);
      if (prefixQtyMatch) {
        qty = Math.max(1, Number.parseInt(prefixQtyMatch[1], 10) || 1);
        rawName = prefixQtyMatch[2].trim();
      } else {
        // Format C: "Product Name x2"
        const suffixQtyMatch = /^(.+?)\s*[x×]\s*(\d+)$/i.exec(segment);
        if (suffixQtyMatch) {
          rawName = suffixQtyMatch[1].trim();
          qty = Math.max(1, Number.parseInt(suffixQtyMatch[2], 10) || 1);
        }
      }
    }

    const matched = findMenuItemByText(rawName, catalog);
    const hasExtraShot = /extra\s*shot/i.test(optionsSummary);
    const unitPrice = matched
      ? matched.price + (hasExtraShot ? EXTRA_SHOT_PRICE : 0)
      : 0;

    items.push({
      id: `${matched?.id || 'custom'}-${index}-${qty}`,
      menuId: matched?.id || `custom-${normalizeLookupName(rawName)}`,
      name: matched?.name || rawName,
      cartKey: matched?.cartKey || rawName,
      category: matched?.category || 'Lainnya',
      qty,
      unitPrice,
      subtotal: unitPrice * qty,
      optionsSummary,
    });
  });

  return items;
}

export function serializeParsedItemsToPesanan(items: ParsedOrderItem[]): string {
  return items
    .filter((item) => item.qty > 0)
    .map((item) => {
      const opt = item.optionsSummary.trim();
      return opt ? `${item.cartKey} (${item.qty}x: ${opt})` : `${item.cartKey} (${item.qty}x)`;
    })
    .join(' | ');
}

export function calculateOrderFinancials(
  items: Pick<ParsedOrderItem, 'qty' | 'unitPrice'>[],
  shippingFee: number = 0,
  discount: number = 0
): {
  itemsSubtotal: number;
  shippingFee: number;
  discount: number;
  totalAmount: number;
} {
  const safeSubtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.qty) * Math.max(0, item.unitPrice),
    0
  );
  const safeShipping = Math.max(0, Math.round(shippingFee || 0));
  const safeDiscount = Math.max(0, Math.round(discount || 0));
  const totalAmount = Math.max(0, safeSubtotal + safeShipping - safeDiscount);

  return {
    itemsSubtotal: safeSubtotal,
    shippingFee: safeShipping,
    discount: safeDiscount,
    totalAmount,
  };
}

export function mapSupabaseRowToAdminOrder(
  row: SupabaseOrderRow,
  catalog: MenuItem[] = MENU_ITEMS
): AdminOrder {
  const items = parsePesananString(row.pesanan, catalog);
  const parsedSubtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const shippingFee = Math.max(0, Number(row.shipping_fee ?? 0) || 0);
  const discount = Math.max(0, Number(row.discount ?? 0) || 0);
  const storedTotal = Math.max(0, Number(row.total_numeric) || 0);
  const itemsSubtotal =
    parsedSubtotal > 0 ? parsedSubtotal : Math.max(0, storedTotal - shippingFee + discount);

  return {
    id: row.id,
    createdAt: row.created_at,
    kodeReferensi: row.kode_referensi,
    nama: row.nama,
    whatsapp: row.whatsapp,
    pesanan: row.pesanan,
    items,
    itemsSubtotal,
    shippingFee,
    discount,
    totalNumeric: storedTotal,
    totalFormatted: row.total_formatted || formatIDR(storedTotal),
    pengiriman: row.pengiriman,
    alamat: row.alamat,
    catatan: row.catatan || '',
    invoiceNote: row.invoice_note || '',
    metodePembayaran: row.metode_pembayaran,
    statusPembayaran: row.status_pembayaran,
    statusPesanan: row.status_pesanan,
    buktiPembayaran: row.bukti_pembayaran || '-',
  };
}

export function mapSupabaseCashflowRow(row: SupabaseCashflowRow): CashflowEntry {
  return {
    id: row.id,
    createdAt: row.created_at,
    entryDate: row.entry_date,
    type: row.type,
    category: row.category,
    description: row.description,
    amount: Math.max(0, Number(row.amount) || 0),
    linkedOrderId: row.linked_order_id,
  };
}

export function buildLinkedCashflowEntry(order: AdminOrder): CashflowEntry {
  return {
    id: `CF-ORD-${order.id}`,
    createdAt: order.createdAt,
    entryDate: toJakartaDateKey(order.createdAt),
    type: 'Masuk',
    category: 'Penjualan Pre-Order',
    description: `Pembayaran ${order.kodeReferensi} · ${order.nama} (${order.metodePembayaran})`,
    amount: order.totalNumeric,
    linkedOrderId: order.id,
  };
}

export function syncOrderToCashflowList(
  order: AdminOrder,
  entries: CashflowEntry[]
): CashflowEntry[] {
  const withoutOrder = entries.filter((entry) => entry.linkedOrderId !== order.id);
  if (order.statusPembayaran !== 'Lunas' || order.statusPesanan === 'Dibatalkan') {
    return withoutOrder;
  }
  return [buildLinkedCashflowEntry(order), ...withoutOrder];
}

export function computeSalesKpi(orders: AdminOrder[]): SalesKpiSummary {
  let totalOrders = 0;
  let totalCups = 0;
  let grossRevenue = 0;
  let paidRevenue = 0;
  let pendingRevenue = 0;
  let paidOrdersCount = 0;
  let activeQueueCount = 0;

  for (const order of orders) {
    if (order.statusPesanan === 'Dibatalkan' || order.statusPembayaran === 'Dibatalkan') {
      continue;
    }
    totalOrders += 1;
    grossRevenue += order.totalNumeric;
    for (const item of order.items) {
      totalCups += item.qty;
    }

    if (order.statusPembayaran === 'Lunas') {
      paidRevenue += order.totalNumeric;
      paidOrdersCount += 1;
    } else {
      pendingRevenue += order.totalNumeric;
    }

    if (
      order.statusPesanan === 'Baru' ||
      order.statusPesanan === 'Diproses' ||
      order.statusPesanan === 'Siap / Diantar'
    ) {
      activeQueueCount += 1;
    }
  }

  return {
    totalOrders,
    totalCups,
    grossRevenue,
    paidRevenue,
    pendingRevenue,
    paidOrdersCount,
    activeQueueCount,
  };
}

export function computeProductBreakdown(
  orders: AdminOrder[],
  catalog: MenuItem[] = MENU_ITEMS,
  paidOnly: boolean = false
): ProductBreakdownRow[] {
  const map = new Map<string, ProductBreakdownRow>();

  for (const item of catalog) {
    map.set(item.id, {
      menuId: item.id,
      name: item.name,
      category: item.category,
      unitPrice: item.price,
      qtySold: 0,
      revenue: 0,
      sharePercent: 0,
    });
  }

  for (const order of orders) {
    if (order.statusPesanan === 'Dibatalkan' || order.statusPembayaran === 'Dibatalkan') {
      continue;
    }
    if (paidOnly && order.statusPembayaran !== 'Lunas') {
      continue;
    }

    for (const item of order.items) {
      const existing = map.get(item.menuId);
      if (existing) {
        existing.qtySold += item.qty;
        existing.revenue += item.subtotal > 0 ? item.subtotal : item.qty * existing.unitPrice;
      } else {
        map.set(item.menuId, {
          menuId: item.menuId,
          name: item.name,
          category: item.category,
          unitPrice: item.unitPrice,
          qtySold: item.qty,
          revenue: item.subtotal,
          sharePercent: 0,
        });
      }
    }
  }

  const rows = Array.from(map.values());
  const totalQty = rows.reduce((sum, r) => sum + r.qtySold, 0);

  return rows
    .map((row) => ({
      ...row,
      sharePercent: totalQty > 0 ? Math.round((row.qtySold / totalQty) * 100) : 0,
    }))
    .sort((a, b) => b.qtySold - a.qtySold || b.revenue - a.revenue || a.name.localeCompare(b.name));
}

export function computeCashflowWithBalance(entries: CashflowEntry[]): {
  rows: CashflowRowWithBalance[];
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
} {
  const sortedAsc = [...entries].sort((a, b) => {
    const dateCmp = a.entryDate.localeCompare(b.entryDate);
    if (dateCmp !== 0) return dateCmp;
    return a.createdAt.localeCompare(b.createdAt);
  });

  let running = 0;
  let totalIncome = 0;
  let totalExpense = 0;

  const ascWithBalance: CashflowRowWithBalance[] = sortedAsc.map((entry) => {
    if (entry.type === 'Masuk') {
      running += entry.amount;
      totalIncome += entry.amount;
    } else {
      running -= entry.amount;
      totalExpense += entry.amount;
    }
    return {
      ...entry,
      runningBalance: running,
    };
  });

  // Display newest first for ledger ergonomics while keeping accurate chronological balance
  const rows = [...ascWithBalance].reverse();
  return {
    rows,
    totalIncome,
    totalExpense,
    netBalance: running,
  };
}

export function sanitizeWhatsappLink(rawPhone: string, message?: string): string {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (!digits) return '';
  let international = digits;
  if (digits.startsWith('0')) {
    international = `62${digits.slice(1)}`;
  } else if (!digits.startsWith('62') && digits.startsWith('8')) {
    international = `62${digits}`;
  }
  const base = `https://wa.me/${international}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export type WhatsappReceiptOrder = Pick<
  AdminOrder,
  | 'kodeReferensi'
  | 'nama'
  | 'whatsapp'
  | 'createdAt'
  | 'pesanan'
  | 'items'
  | 'itemsSubtotal'
  | 'shippingFee'
  | 'discount'
  | 'totalNumeric'
  | 'metodePembayaran'
  | 'statusPembayaran'
  | 'statusPesanan'
  | 'pengiriman'
  | 'alamat'
  | 'catatan'
  | 'invoiceNote'
>;

export function buildWhatsappReceiptMessage(order: WhatsappReceiptOrder): string {
  const itemLines =
    order.items.length > 0
      ? order.items.map((item) => {
          const opt = item.optionsSummary ? ` (${item.optionsSummary})` : '';
          return `• ${item.qty}x ${item.name}${opt} — ${formatIDR(item.subtotal)}`;
        })
      : [`• ${order.pesanan}`];

  const lines: string[] = [
    "*NOTA DIGITAL — KOPI D'SHYT*",
    `Kode: ${order.kodeReferensi}`,
    `Waktu: ${formatWIB(order.createdAt)} WIB`,
    `Pemesan: ${order.nama}`,
    `Pengiriman: ${order.pengiriman}${order.alamat && order.alamat !== '-' ? ` (${order.alamat})` : ''}`,
    '',
    '*Detail Pesanan:*',
    ...itemLines,
    '',
    `Subtotal: ${formatIDR(order.itemsSubtotal)}`,
  ];

  if (order.shippingFee > 0) {
    lines.push(`Ongkir: ${formatIDR(order.shippingFee)}`);
  }
  if (order.discount > 0) {
    lines.push(`Diskon: -${formatIDR(order.discount)}`);
  }

  lines.push(`*Total Bayar: ${formatIDR(order.totalNumeric)}*`);
  lines.push(
    `Pembayaran: ${order.metodePembayaran} (${order.statusPembayaran.toUpperCase()})`
  );
  lines.push(`Status: ${order.statusPesanan}`);

  const noteText =
    order.invoiceNote.trim() ||
    (order.catatan && order.catatan !== '-' ? order.catatan.trim() : '');
  if (noteText) {
    lines.push('', `Catatan: ${noteText}`);
  } else {
    lines.push('', "Terima kasih sudah memesan di Kopi D'SHYT!");
  }

  return lines.join('\n');
}

export function buildWhatsappReceiptUrl(order: WhatsappReceiptOrder): string {
  return sanitizeWhatsappLink(order.whatsapp, buildWhatsappReceiptMessage(order));
}

export function generateAdminOrderCode(existingOrders: AdminOrder[]): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  let seq = existingOrders.length + 1;
  const existingCodes = new Set(existingOrders.map((o) => o.kodeReferensi));
  let candidate = `DSHYT-${y}${m}${d}-${String(seq).padStart(3, '0')}`;
  while (existingCodes.has(candidate)) {
    seq += 1;
    candidate = `DSHYT-${y}${m}${d}-${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}
