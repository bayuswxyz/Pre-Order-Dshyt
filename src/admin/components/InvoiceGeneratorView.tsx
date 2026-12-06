import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock3,
  Download,
  FileDown,
  MessageCircle,
  Save,
} from 'lucide-react';
import type { AdminOrder, AdminOrderStatus } from '../types';
import {
  exportInvoiceToPDF,
  exportInvoiceToPNG,
} from '../utils/adminExport';
import {
  ADMIN_ORDER_STATUSES,
  buildWhatsappReceiptUrl,
  calculateOrderFinancials,
  formatIDR,
  formatWIB,
} from '../utils/adminLedger';

interface InvoiceGeneratorViewProps {
  orders: AdminOrder[];
  selectedOrderId: string;
  onSelectOrderId: (id: string) => void;
  onSaveFinancials: (
    order: AdminOrder,
    patch: { shippingFee: number; discount: number; invoiceNote: string }
  ) => Promise<void>;
  onTogglePaymentStatus: (order: AdminOrder) => Promise<void>;
  onUpdateOrderStatus: (
    order: AdminOrder,
    nextStatus: AdminOrderStatus
  ) => Promise<void>;
}

export function InvoiceGeneratorView({
  orders,
  selectedOrderId,
  onSelectOrderId,
  onSaveFinancials,
  onTogglePaymentStatus,
  onUpdateOrderStatus,
}: InvoiceGeneratorViewProps) {
  const selectedOrder =
    orders.find((o) => o.id === selectedOrderId) ?? orders[0] ?? null;

  const [shippingFeeInput, setShippingFeeInput] = useState('0');
  const [discountInput, setDiscountInput] = useState('0');
  const [invoiceNoteInput, setInvoiceNoteInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState<'png' | 'pdf' | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const invoiceCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedOrder) return;
    setShippingFeeInput(String(selectedOrder.shippingFee));
    setDiscountInput(String(selectedOrder.discount));
    setInvoiceNoteInput(selectedOrder.invoiceNote || '');
    setStatusFeedback(null);
  }, [selectedOrder?.id, selectedOrder?.shippingFee, selectedOrder?.discount, selectedOrder?.invoiceNote]);

  const parsedShipping = Math.max(0, Number.parseInt(shippingFeeInput, 10) || 0);
  const parsedDiscount = Math.max(0, Number.parseInt(discountInput, 10) || 0);

  const previewTotals = useMemo(() => {
    if (!selectedOrder) {
      return { itemsSubtotal: 0, shippingFee: 0, discount: 0, totalAmount: 0 };
    }
    const itemsTotal = selectedOrder.items.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );
    if (itemsTotal === 0 && selectedOrder.itemsSubtotal > 0) {
      return {
        itemsSubtotal: selectedOrder.itemsSubtotal,
        shippingFee: parsedShipping,
        discount: parsedDiscount,
        totalAmount: Math.max(
          0,
          selectedOrder.itemsSubtotal + parsedShipping - parsedDiscount
        ),
      };
    }
    return calculateOrderFinancials(
      selectedOrder.items,
      parsedShipping,
      parsedDiscount
    );
  }, [selectedOrder, parsedShipping, parsedDiscount]);

  async function handleSaveAdjustments() {
    if (!selectedOrder) return;
    setIsSaving(true);
    setStatusFeedback(null);
    try {
      await onSaveFinancials(selectedOrder, {
        shippingFee: parsedShipping,
        discount: parsedDiscount,
        invoiceNote: invoiceNoteInput.trim(),
      });
      setStatusFeedback('Rincian nota berhasil disimpan.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDownloadPNG() {
    if (!invoiceCardRef.current || !selectedOrder) return;
    setIsExporting('png');
    try {
      await exportInvoiceToPNG(
        invoiceCardRef.current,
        selectedOrder.kodeReferensi
      );
    } finally {
      setIsExporting(null);
    }
  }

  async function handleDownloadPDF() {
    if (!invoiceCardRef.current || !selectedOrder) return;
    setIsExporting('pdf');
    try {
      await exportInvoiceToPDF(
        invoiceCardRef.current,
        selectedOrder.kodeReferensi
      );
    } finally {
      setIsExporting(null);
    }
  }

  if (!selectedOrder) {
    return (
      <section className="rounded-xl border border-[#E7E2DA] bg-white p-10 text-center">
        <p className="text-base font-semibold text-[#1A1614]">
          Belum ada pesanan untuk dicetak sebagai nota
        </p>
        <p className="mt-1 text-sm text-[#5E544E]">
          Tambahkan pesanan di Log Penjualan atau tunggu pelanggan memesan dari storefront.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Generator Nota Digital"
      className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start"
    >
      {/* Left Editor Controls */}
      <div className="space-y-5 rounded-xl border border-[#E7E2DA] bg-white p-5 lg:col-span-5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[#1A1614]">
            Pengaturan Nota Digital
          </h2>
          <p className="mt-1 text-xs text-[#6E635C]">
            Pilih transaksi, sesuaikan ongkir atau diskon, lalu unduh nota PNG/PDF untuk dikirim ke WhatsApp pelanggan.
          </p>
        </div>

        <div>
          <label
            htmlFor="invoice-order-select"
            className="block text-xs font-semibold text-[#1A1614]"
          >
            Pilih Pesanan
          </label>
          <select
            id="invoice-order-select"
            value={selectedOrder.id}
            onChange={(e) => onSelectOrderId(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
          >
            {orders.map((ord) => (
              <option key={ord.id} value={ord.id}>
                {ord.kodeReferensi} — {ord.nama} ({formatIDR(ord.totalNumeric)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="invoice-ongkir"
              className="block text-xs font-semibold text-[#1A1614]"
            >
              Ongkir (Rp)
            </label>
            <input
              id="invoice-ongkir"
              type="number"
              min={0}
              step={1}
              value={shippingFeeInput}
              onChange={(e) => setShippingFeeInput(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="invoice-diskon"
              className="block text-xs font-semibold text-[#1A1614]"
            >
              Diskon (Rp)
            </label>
            <input
              id="invoice-diskon"
              type="number"
              min={0}
              step={1}
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="invoice-note"
            className="block text-xs font-semibold text-[#1A1614]"
          >
            Catatan Tambahan di Nota
          </label>
          <textarea
            id="invoice-note"
            rows={2}
            value={invoiceNoteInput}
            onChange={(e) => setInvoiceNoteInput(e.target.value)}
            placeholder="Contoh: Terima kasih sudah memesan Kopi D'SHYT!"
            className="mt-1 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] p-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={() => void handleSaveAdjustments()}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1A1614] px-4 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors cursor-pointer disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isSaving ? 'Menyimpan...' : 'Simpan Ongkir & Catatan'}</span>
        </button>

        {statusFeedback && (
          <p className="text-xs font-semibold text-[#15803D]">{statusFeedback}</p>
        )}

        <div className="border-t border-[#EFEAE2] pt-4 space-y-3">
          <p className="text-xs font-semibold text-[#6E635C]">Status Cepat</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void onTogglePaymentStatus(selectedOrder)}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                selectedOrder.statusPembayaran === 'Lunas'
                  ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                  : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
              }`}
            >
              {selectedOrder.statusPembayaran === 'Lunas' ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{selectedOrder.statusPembayaran}</span>
            </button>

            <select
              aria-label="Status pengerjaan pesanan"
              value={selectedOrder.statusPesanan}
              onChange={(e) =>
                void onUpdateOrderStatus(
                  selectedOrder,
                  e.target.value as AdminOrderStatus
                )
              }
              className="h-10 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            >
              {ADMIN_ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[#EFEAE2] pt-4">
          <button
            type="button"
            disabled={isExporting !== null}
            onClick={() => void handleDownloadPNG()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-white px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isExporting === 'png' ? 'Membuat...' : 'Unduh PNG'}</span>
          </button>
          <button
            type="button"
            disabled={isExporting !== null}
            onClick={() => void handleDownloadPDF()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] px-3 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer disabled:opacity-60"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isExporting === 'pdf' ? 'Membuat...' : 'Unduh PDF'}</span>
          </button>
        </div>

        {(() => {
          const waReceiptUrl = buildWhatsappReceiptUrl({
            ...selectedOrder,
            shippingFee: previewTotals.shippingFee,
            discount: previewTotals.discount,
            totalNumeric: previewTotals.totalAmount,
            invoiceNote: invoiceNoteInput.trim(),
          });
          return waReceiptUrl ? (
            <a
              href={waReceiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white hover:bg-[#166534] transition-colors cursor-pointer"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Kirim Nota ke WhatsApp Customer</span>
            </a>
          ) : (
            <p className="rounded-lg border border-[#E7E2DA] bg-[#FAF8F5] px-3 py-2 text-center text-[11px] text-[#786D65]">
              Nomor WhatsApp customer belum diisi untuk pesanan ini.
            </p>
          );
        })()}
      </div>

      {/* Right Printable Receipt Preview */}
      <div className="lg:col-span-7">
        <div
          ref={invoiceCardRef}
          id="invoice-capture-card"
          className="mx-auto max-w-[560px] rounded-xl border border-[#E7E2DA] bg-white p-6 sm:p-8 text-[#1A1614]"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#E7E2DA] pb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9A3412]">
                Struk Pre-Order Resmi
              </p>
              <h3 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold text-[#1A1614]">
                Kopi D&apos;SHYT
              </h3>
              <p className="mt-0.5 text-xs text-[#6E635C]">
                Ngopi Lah nak, Nanti sakit 😂 · Kampus &amp; Sekitar
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-xs font-bold text-[#1A1614]">
                {selectedOrder.kodeReferensi}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6E635C]">
                {formatWIB(selectedOrder.createdAt)}
              </p>
              <p
                className={`mt-1.5 text-xs font-bold ${
                  selectedOrder.statusPembayaran === 'Lunas'
                    ? 'text-[#15803D]'
                    : 'text-[#B45309]'
                }`}
              >
                {selectedOrder.statusPembayaran.toUpperCase()} ·{' '}
                {selectedOrder.metodePembayaran}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-b border-[#EFEAE2] pb-5 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[#6E635C]">Pemesan</p>
              <p className="mt-0.5 text-sm font-bold text-[#1A1614]">
                {selectedOrder.nama}
              </p>
              <p className="font-mono text-[#5E544E]">{selectedOrder.whatsapp}</p>
            </div>
            <div>
              <p className="text-[#6E635C]">Pengiriman</p>
              <p className="mt-0.5 font-semibold text-[#1A1614]">
                {selectedOrder.pengiriman}
              </p>
              <p className="text-[#5E544E]">{selectedOrder.alamat}</p>
            </div>
          </div>

          <div className="mt-5">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E2DA] text-[#6E635C]">
                  <th className="pb-2 font-semibold">Menu</th>
                  <th className="pb-2 text-right font-semibold">Qty</th>
                  <th className="pb-2 text-right font-semibold">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE2]">
                {selectedOrder.items.length > 0 ? (
                  selectedOrder.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#1A1614]">{item.name}</p>
                        {item.optionsSummary && (
                          <p className="text-[11px] text-[#6E635C]">
                            {item.optionsSummary}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#5E544E]">
                        {item.qty}x
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#1A1614]">
                        {item.subtotal > 0 ? formatIDR(item.subtotal) : '-'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="py-2.5" colSpan={2}>
                      {selectedOrder.pesanan}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatIDR(previewTotals.itemsSubtotal)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 space-y-2 border-t border-[#E7E2DA] pt-4 text-xs">
            <div className="flex items-center justify-between text-[#5E544E]">
              <span>Subtotal Menu</span>
              <span className="font-mono tabular-nums">
                {formatIDR(previewTotals.itemsSubtotal)}
              </span>
            </div>
            {previewTotals.shippingFee > 0 && (
              <div className="flex items-center justify-between text-[#5E544E]">
                <span>Ongkos Kirim</span>
                <span className="font-mono tabular-nums">
                  +{formatIDR(previewTotals.shippingFee)}
                </span>
              </div>
            )}
            {previewTotals.discount > 0 && (
              <div className="flex items-center justify-between text-[#15803D]">
                <span>Diskon</span>
                <span className="font-mono tabular-nums">
                  -{formatIDR(previewTotals.discount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-[#EFEAE2] pt-3 text-base font-bold text-[#1A1614]">
              <span>Total Bayar</span>
              <span className="font-mono tabular-nums text-[#C2410C]">
                {formatIDR(previewTotals.totalAmount)}
              </span>
            </div>
          </div>

          {(selectedOrder.catatan || invoiceNoteInput.trim()) && (
            <div className="mt-5 rounded-lg bg-[#FAF8F5] p-3 text-xs text-[#5E544E]">
              {selectedOrder.catatan && (
                <p>
                  <span className="font-semibold text-[#1A1614]">Catatan Pemesan:</span>{' '}
                  {selectedOrder.catatan}
                </p>
              )}
              {invoiceNoteInput.trim() && (
                <p className={selectedOrder.catatan ? 'mt-1' : ''}>
                  <span className="font-semibold text-[#1A1614]">Catatan Nota:</span>{' '}
                  {invoiceNoteInput.trim()}
                </p>
              )}
            </div>
          )}

          <p className="mt-6 border-t border-dashed border-[#DDD6CC] pt-4 text-center text-[11px] text-[#786D65]">
            Terima kasih sudah mendukung Kopi D&apos;SHYT. Simpan nota digital ini sebagai bukti pesanan.
          </p>
        </div>
      </div>
    </section>
  );
}
