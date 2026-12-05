import type { MenuCategory } from '../data/menu';
import type { DeliveryType, PaymentMethod } from '../utils/order';

export type AdminTab = 'sales' | 'products' | 'cashflow' | 'invoice' | 'admins';

export interface AdminAccount {
  email: string;
  fullName: string;
  role: 'owner' | 'admin';
  addedBy: string;
  createdAt: string;
}

export type AdminPaymentStatus =
  | 'Pending'
  | 'Menunggu Konfirmasi'
  | 'Lunas'
  | 'Dibatalkan';

export type AdminOrderStatus =
  | 'Baru'
  | 'Diproses'
  | 'Siap / Diantar'
  | 'Selesai'
  | 'Dibatalkan';

export interface ParsedOrderItem {
  id: string;
  menuId: string;
  name: string;
  cartKey: string;
  category: Exclude<MenuCategory, 'Semua'> | 'Lainnya';
  qty: number;
  unitPrice: number;
  subtotal: number;
  optionsSummary: string;
}

export interface AdminOrder {
  id: string;
  createdAt: string;
  kodeReferensi: string;
  nama: string;
  whatsapp: string;
  pesanan: string;
  items: ParsedOrderItem[];
  itemsSubtotal: number;
  shippingFee: number;
  discount: number;
  totalNumeric: number;
  totalFormatted: string;
  pengiriman: DeliveryType;
  alamat: string;
  catatan: string;
  invoiceNote: string;
  metodePembayaran: PaymentMethod;
  statusPembayaran: AdminPaymentStatus;
  statusPesanan: AdminOrderStatus;
  buktiPembayaran: string;
}

export interface AdminOrderFormPayload {
  nama: string;
  whatsapp: string;
  items: ParsedOrderItem[];
  shippingFee: number;
  discount: number;
  pengiriman: DeliveryType;
  alamat: string;
  catatan: string;
  invoiceNote: string;
  metodePembayaran: PaymentMethod;
  statusPembayaran: AdminPaymentStatus;
  statusPesanan: AdminOrderStatus;
  buktiPembayaran?: string;
}

export interface CashflowEntry {
  id: string;
  createdAt: string;
  entryDate: string; // YYYY-MM-DD
  type: 'Masuk' | 'Keluar';
  category: string;
  description: string;
  amount: number;
  linkedOrderId?: string | null;
}

export interface CashflowRowWithBalance extends CashflowEntry {
  runningBalance: number;
}

export interface ProductBreakdownRow {
  menuId: string;
  name: string;
  category: Exclude<MenuCategory, 'Semua'> | 'Lainnya';
  unitPrice: number;
  qtySold: number;
  revenue: number;
  sharePercent: number;
}

export interface SalesKpiSummary {
  totalOrders: number;
  totalCups: number;
  grossRevenue: number;
  paidRevenue: number;
  pendingRevenue: number;
  paidOrdersCount: number;
  activeQueueCount: number;
}

export interface SupabaseOrderRow {
  id: string;
  created_at: string;
  kode_referensi: string;
  nama: string;
  whatsapp: string;
  pesanan: string;
  total_formatted: string;
  total_numeric: number;
  pengiriman: DeliveryType;
  alamat: string;
  catatan: string | null;
  metode_pembayaran: PaymentMethod;
  status_pembayaran: AdminPaymentStatus;
  status_pesanan: AdminOrderStatus;
  bukti_pembayaran: string | null;
  shipping_fee?: number | null;
  discount?: number | null;
  invoice_note?: string | null;
}

export interface SupabaseCashflowRow {
  id: string;
  created_at: string;
  entry_date: string;
  type: 'Masuk' | 'Keluar';
  category: string;
  description: string;
  amount: number;
  linked_order_id: string | null;
}
