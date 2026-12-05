import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Pencil,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminOrder,
  AdminOrderStatus,
  AdminPaymentStatus,
} from '../types';
import {
  ADMIN_ORDER_STATUSES,
  computeSalesKpi,
  formatIDR,
  formatWIB,
  sanitizeWhatsappLink,
} from '../utils/adminLedger';

interface SalesLogViewProps {
  orders: AdminOrder[];
  onTogglePaymentStatus: (order: AdminOrder) => Promise<void>;
  onUpdateOrderStatus: (
    order: AdminOrder,
    nextStatus: AdminOrderStatus
  ) => Promise<void>;
  onEditOrder: (order: AdminOrder) => void;
  onOpenInvoice: (orderId: string) => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onOpenNewOrder: () => void;
  onOpenImport: () => void;
  onOpenCashierQr: (order: AdminOrder) => void;
  onExportCSV: (filteredOrders: AdminOrder[]) => void;
  onExportXLSX: () => void;
}

const PAYMENT_STATUS_STYLE: Record<AdminPaymentStatus, string> = {
  Lunas: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0] hover:bg-[#DCFCE7]',
  'Menunggu Konfirmasi':
    'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]',
  Pending: 'bg-[#FAF8F5] text-[#5E544E] border-[#DDD6CC] hover:bg-[#EFEAE2]',
  Dibatalkan: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]',
};

export function SalesLogView({
  orders,
  onTogglePaymentStatus,
  onUpdateOrderStatus,
  onEditOrder,
  onOpenInvoice,
  onDeleteOrder,
  onOpenNewOrder,
  onOpenImport,
  onOpenCashierQr,
  onExportCSV,
  onExportXLSX,
}: SalesLogViewProps) {
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('Semua');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('Semua');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const kpi = useMemo(() => computeSalesKpi(orders), [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (paymentFilter !== 'Semua' && order.statusPembayaran !== paymentFilter) {
        return false;
      }
      if (
        orderStatusFilter !== 'Semua' &&
        order.statusPesanan !== orderStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        order.nama.toLowerCase().includes(q) ||
        order.whatsapp.toLowerCase().includes(q) ||
        order.kodeReferensi.toLowerCase().includes(q) ||
        order.pesanan.toLowerCase().includes(q) ||
        order.alamat.toLowerCase().includes(q)
      );
    });
  }, [orders, search, paymentFilter, orderStatusFilter]);

  async function handleTogglePay(order: AdminOrder) {
    setBusyOrderId(order.id);
    try {
      await onTogglePaymentStatus(order);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleChangeOrderStatus(
    order: AdminOrder,
    nextStatus: AdminOrderStatus
  ) {
    setBusyOrderId(order.id);
    try {
      await onUpdateOrderStatus(order, nextStatus);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleConfirmDelete(orderId: string) {
    setBusyOrderId(orderId);
    try {
      await onDeleteOrder(orderId);
      setConfirmDeleteId(null);
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <section aria-label="Log Penjualan Kopi D'SHYT" className="space-y-6">
      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Total Pesanan Aktif</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1A1614]">
            {kpi.totalOrders}
          </p>
          <p className="mt-1 text-xs text-[#786D65] font-mono tabular-nums">
            {kpi.totalCups} cup terjual
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Pemasukan Lunas</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#15803D]">
            {formatIDR(kpi.paidRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#786D65] font-mono tabular-nums">
            {kpi.paidOrdersCount} transaksi lunas
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Menunggu Pelunasan</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#B45309]">
            {formatIDR(kpi.pendingRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#786D65]">
            Pending &amp; Konfirmasi QRIS
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Antrean Produksi</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#C2410C]">
            {kpi.activeQueueCount}
          </p>
          <p className="mt-1 text-xs text-[#786D65]">
            Baru · Diproses · Siap / Diantar
          </p>
        </div>
      </div>

      {/* Filter & Export Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E7E2DA] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#786D65]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, WA, kode, atau menu..."
              aria-label="Cari pesanan di log penjualan"
              className="h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] pl-9 pr-8 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus pencarian pesanan"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#786D65] hover:text-[#1A1614] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter status pembayaran"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
          >
            <option value="Semua">Semua Bayar</option>
            <option value="Lunas">Lunas</option>
            <option value="Menunggu Konfirmasi">Menunggu Konfirmasi</option>
            <option value="Pending">Pending</option>
            <option value="Dibatalkan">Dibatalkan</option>
          </select>

          <select
            aria-label="Filter status pesanan"
            value={orderStatusFilter}
            onChange={(e) => setOrderStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
          >
            <option value="Semua">Semua Status Pesanan</option>
            {ADMIN_ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#C2410C]/40 bg-[#FFF7ED] px-3.5 text-xs font-semibold text-[#C2410C] hover:bg-[#FFEDD5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import CSV / Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => onExportCSV(filteredOrders)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3.5 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportXLSX}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1A1614] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E2DA] bg-white">
        {filteredOrders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-semibold text-[#1A1614]">
              Belum ada pesanan yang cocok
            </p>
            <p className="mt-1 text-sm text-[#5E544E]">
              {orders.length === 0
                ? 'Pesanan dari halaman Pre-Order atau entri admin akan muncul di sini.'
                : 'Coba ubah kata kunci pencarian atau reset filter status.'}
            </p>
            {orders.length === 0 ? (
              <button
                type="button"
                onClick={onOpenNewOrder}
                className="mt-4 inline-flex h-10 items-center rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
              >
                Tambah Pesanan Pertama
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPaymentFilter('Semua');
                  setOrderStatusFilter('Semua');
                }}
                className="mt-4 inline-flex h-10 items-center rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-4 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <table className="w-full min-w-[980px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E2DA] bg-[#FAF8F5] text-xs font-semibold text-[#6E635C]">
                <th className="px-4 py-3">Referensi &amp; Waktu</th>
                <th className="px-4 py-3">Pemesan &amp; Pengiriman</th>
                <th className="px-4 py-3">Detail Menu</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status Pesanan</th>
                <th className="px-4 py-3">Pembayaran</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE2]">
              {filteredOrders.map((order) => {
                const waUrl = sanitizeWhatsappLink(
                  order.whatsapp,
                  `Halo ${order.nama}, ini dari Kopi D'SHYT terkait pesanan ${order.kodeReferensi}.`
                );
                const isBusy = busyOrderId === order.id;

                return (
                  <tr
                    key={order.id}
                    className="align-top hover:bg-[#FAF8F5]/70 transition-colors"
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-[#1A1614]">
                        {order.kodeReferensi}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#786D65]">
                        {formatWIB(order.createdAt)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 max-w-[230px]">
                      <p className="font-semibold text-[#1A1614]">{order.nama}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5E544E]">
                        <span className="font-mono tabular-nums">{order.whatsapp}</span>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Chat WhatsApp ${order.nama}`}
                            className="inline-flex items-center gap-0.5 font-semibold text-[#15803D] hover:underline"
                          >
                            <span>WA</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#6E635C]">
                        {order.pengiriman} · {order.alamat}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 max-w-[280px]">
                      {order.items.length > 0 ? (
                        <ul className="space-y-1 text-xs">
                          {order.items.map((item) => (
                            <li key={item.id}>
                              <span className="font-semibold text-[#1A1614]">
                                {item.qty}x {item.name}
                              </span>
                              {item.optionsSummary && (
                                <span className="text-[#6E635C]">
                                  {' '}
                                  ({item.optionsSummary})
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#5E544E]">{order.pesanan}</p>
                      )}
                      {order.catatan && (
                        <p className="mt-1 text-[11px] italic text-[#786D65]">
                          Catatan: {order.catatan}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className="font-mono font-bold tabular-nums text-[#1A1614]">
                        {formatIDR(order.totalNumeric)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#786D65]">
                        {order.metodePembayaran}
                        {order.shippingFee > 0 ? ` · Ongkir ${formatIDR(order.shippingFee)}` : ''}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <select
                        aria-label={`Ubah status pesanan ${order.nama}`}
                        value={order.statusPesanan}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleChangeOrderStatus(
                            order,
                            e.target.value as AdminOrderStatus
                          )
                        }
                        className="h-9 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-2.5 text-xs font-semibold text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none disabled:opacity-60 cursor-pointer"
                      >
                        {ADMIN_ORDER_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePay(order)}
                        aria-label={`Ubah status bayar ${order.nama} (saat ini ${order.statusPembayaran})`}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                          PAYMENT_STATUS_STYLE[order.statusPembayaran] ||
                          PAYMENT_STATUS_STYLE.Pending
                        }`}
                      >
                        {order.statusPembayaran === 'Lunas' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{order.statusPembayaran}</span>
                      </button>
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {confirmDeleteId === order.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmDelete(order.id)}
                            className="h-8 rounded-md bg-[#B91C1C] px-2.5 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                          >
                            Hapus
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 rounded-md border border-[#DDD6CC] bg-white px-2.5 text-xs font-semibold text-[#5E544E] hover:text-[#1A1614] cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {order.statusPembayaran !== 'Lunas' &&
                            order.statusPembayaran !== 'Dibatalkan' && (
                              <button
                                type="button"
                                onClick={() => onOpenCashierQr(order)}
                                aria-label={`Tunjukkan QR bayar ${order.nama}`}
                                title="Tunjukkan QR Pembayaran TemanQRIS"
                                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer ${
                                  order.statusPesanan === 'Siap / Diantar'
                                    ? 'bg-[#C2410C] text-white hover:bg-[#9A3412]'
                                    : 'border border-[#C2410C]/35 bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                                }`}
                              >
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>QR</span>
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(order.id)}
                            aria-label={`Buka nota digital ${order.nama}`}
                            title="Nota Digital"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#5E544E] hover:bg-[#EFEAE2] hover:text-[#1A1614] transition-colors cursor-pointer"
                          >
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditOrder(order)}
                            aria-label={`Edit pesanan ${order.nama}`}
                            title="Edit Pesanan"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#5E544E] hover:bg-[#EFEAE2] hover:text-[#1A1614] transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(order.id)}
                            aria-label={`Hapus pesanan ${order.nama}`}
                            title="Hapus Pesanan"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#5E544E] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
