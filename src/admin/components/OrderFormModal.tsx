import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { MENU_ITEMS, type MenuItem } from '../../data/menu';
import {
  EXTRA_SHOT_PRICE,
  ICE_LEVELS,
  SUGAR_LEVELS,
  type DeliveryType,
  type IceLevel,
  type PaymentMethod,
  type SugarLevel,
} from '../../utils/order';
import type {
  AdminOrder,
  AdminOrderFormPayload,
  AdminOrderStatus,
  AdminPaymentStatus,
  ParsedOrderItem,
} from '../types';
import {
  ADMIN_ORDER_STATUSES,
  ADMIN_PAYMENT_STATUSES,
  calculateOrderFinancials,
  formatIDR,
} from '../utils/adminLedger';

interface OrderFormModalProps {
  isOpen: boolean;
  editingOrder: AdminOrder | null;
  onClose: () => void;
  onSave: (
    payload: AdminOrderFormPayload,
    options: { openInvoiceAfter: boolean; editingOrderId?: string }
  ) => Promise<void>;
}

const DELIVERY_TYPES: DeliveryType[] = [
  'Delivery (Kampus)',
  'Delivery (Luar Kampus)',
  'Ambil di Tempat',
];

export function OrderFormModal({
  isOpen,
  editingOrder,
  onClose,
  onSave,
}: OrderFormModalProps) {
  const [nama, setNama] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pengiriman, setPengiriman] = useState<DeliveryType>('Delivery (Kampus)');
  const [alamat, setAlamat] = useState('');
  const [metodePembayaran, setMetodePembayaran] = useState<PaymentMethod>('QR');
  const [statusPembayaran, setStatusPembayaran] =
    useState<AdminPaymentStatus>('Pending');
  const [statusPesanan, setStatusPesanan] = useState<AdminOrderStatus>('Baru');
  const [shippingFee, setShippingFee] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [catatan, setCatatan] = useState('');
  const [invoiceNote, setInvoiceNote] = useState('');
  const [items, setItems] = useState<ParsedOrderItem[]>([]);

  // Quick menu item adder state
  const [selectedMenuId, setSelectedMenuId] = useState<string>(MENU_ITEMS[0].id);
  const [iceLevel, setIceLevel] = useState<IceLevel>('Normal Ice');
  const [sugarLevel, setSugarLevel] = useState<SugarLevel>('Normal Sugar');
  const [extraShot, setExtraShot] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingOrder) {
      setNama(editingOrder.nama);
      setWhatsapp(editingOrder.whatsapp);
      setPengiriman(editingOrder.pengiriman);
      setAlamat(editingOrder.alamat);
      setMetodePembayaran(editingOrder.metodePembayaran);
      setStatusPembayaran(editingOrder.statusPembayaran);
      setStatusPesanan(editingOrder.statusPesanan);
      setShippingFee(String(editingOrder.shippingFee));
      setDiscount(String(editingOrder.discount));
      setCatatan(editingOrder.catatan);
      setInvoiceNote(editingOrder.invoiceNote);
      setItems(editingOrder.items);
    } else {
      setNama('');
      setWhatsapp('');
      setPengiriman('Delivery (Kampus)');
      setAlamat('');
      setMetodePembayaran('QR');
      setStatusPembayaran('Pending');
      setStatusPesanan('Baru');
      setShippingFee('0');
      setDiscount('0');
      setCatatan('');
      setInvoiceNote('');
      setItems([]);
    }
  }, [isOpen, editingOrder]);

  const selectedMenuItem: MenuItem =
    MENU_ITEMS.find((m) => m.id === selectedMenuId) ?? MENU_ITEMS[0];

  const financials = useMemo(
    () =>
      calculateOrderFinancials(
        items,
        Number.parseInt(shippingFee, 10) || 0,
        Number.parseInt(discount, 10) || 0
      ),
    [items, shippingFee, discount]
  );

  if (!isOpen) return null;

  function handleAddMenuItem() {
    const isNoCustom = Boolean(selectedMenuItem.disableCustomization);
    const optionsSummary = isNoCustom
      ? ''
      : [iceLevel, sugarLevel, extraShot ? 'Extra Shot Espresso' : '']
          .filter(Boolean)
          .join(', ');

    const unitPrice =
      selectedMenuItem.price +
      (!isNoCustom && extraShot ? EXTRA_SHOT_PRICE : 0);

    setItems((prev) => {
      const idx = prev.findIndex(
        (entry) =>
          entry.menuId === selectedMenuItem.id &&
          entry.optionsSummary === optionsSummary
      );
      if (idx >= 0) {
        return prev.map((entry, i) =>
          i === idx
            ? {
                ...entry,
                qty: entry.qty + 1,
                subtotal: (entry.qty + 1) * entry.unitPrice,
              }
            : entry
        );
      }

      return [
        ...prev,
        {
          id: `${selectedMenuItem.id}-${Date.now()}-${prev.length}`,
          menuId: selectedMenuItem.id,
          name: selectedMenuItem.name,
          cartKey: selectedMenuItem.cartKey,
          category: selectedMenuItem.category,
          qty: 1,
          unitPrice,
          subtotal: unitPrice,
          optionsSummary,
        },
      ];
    });
  }

  function handleStepItemQty(id: string, delta: number) {
    setItems((prev) =>
      prev
        .map((entry) => {
          if (entry.id !== id) return entry;
          const nextQty = entry.qty + delta;
          if (nextQty <= 0) return null;
          return {
            ...entry,
            qty: nextQty,
            subtotal: nextQty * entry.unitPrice,
          };
        })
        .filter((entry): entry is ParsedOrderItem => entry !== null)
    );
  }

  async function submitOrder(openInvoiceAfter: boolean) {
    setFormError(null);
    if (!nama.trim()) {
      setFormError('Nama pemesan wajib diisi.');
      return;
    }
    const digits = whatsapp.replace(/[^\d]/g, '');
    if (pengiriman !== 'Ambil di Tempat' && digits.length < 9) {
      setFormError('Nomor WhatsApp minimal 9 digit untuk pesanan delivery.');
      return;
    }
    if (digits.length > 0 && digits.length < 9) {
      setFormError('Jika diisi, nomor WhatsApp minimal 9 digit.');
      return;
    }
    if (items.length === 0) {
      setFormError('Tambahkan minimal 1 menu ke dalam pesanan.');
      return;
    }
    if (pengiriman !== 'Ambil di Tempat' && !alamat.trim()) {
      setFormError('Detail alamat pengantaran wajib diisi.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          nama: nama.trim(),
          whatsapp: whatsapp.trim() || '-',
          items,
          shippingFee: Math.max(0, Number.parseInt(shippingFee, 10) || 0),
          discount: Math.max(0, Number.parseInt(discount, 10) || 0),
          pengiriman,
          alamat:
            alamat.trim() ||
            (pengiriman === 'Ambil di Tempat'
              ? "Ambil langsung di booth Kopi D'SHYT"
              : ''),
          catatan: catatan.trim(),
          invoiceNote: invoiceNote.trim(),
          metodePembayaran,
          statusPembayaran,
          statusPesanan,
        },
        {
          openInvoiceAfter,
          editingOrderId: editingOrder?.id,
        }
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan pesanan.'
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitOrder(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1614]/55 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[92vh] w-full max-w-[740px] overflow-y-auto rounded-xl border border-[#E7E2DA] bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#EFEAE2] pb-4">
          <div>
            <h2
              id="order-modal-title"
              className="font-[family-name:var(--font-display)] text-xl font-bold text-[#1A1614]"
            >
              {editingOrder
                ? `Edit Pesanan ${editingOrder.kodeReferensi}`
                : 'Tambah Pesanan Baru (Admin)'}
            </h2>
            <p className="mt-0.5 text-xs text-[#6E635C]">
              Pilih menu, atur status pembayaran &amp; pengantaran, atau buat nota manual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form pesanan"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6E635C] hover:bg-[#EFEAE2] hover:text-[#1A1614] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-5">
          {/* Customer Details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-nama"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Nama Pemesan
              </label>
              <input
                id="modal-nama"
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Nama lengkap pemesan"
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="modal-wa"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Nomor WhatsApp{' '}
                {pengiriman === 'Ambil di Tempat' && (
                  <span className="font-normal text-[#786D65]">(Opsional di booth)</span>
                )}
              </label>
              <input
                id="modal-wa"
                type="tel"
                required={pengiriman !== 'Ambil di Tempat'}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder={
                  pengiriman === 'Ambil di Tempat'
                    ? 'Opsional · 0812xxxxxxxx'
                    : '0812xxxxxxxx'
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-pengiriman"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Pengiriman
              </label>
              <select
                id="modal-pengiriman"
                value={pengiriman}
                onChange={(e) => setPengiriman(e.target.value as DeliveryType)}
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              >
                {DELIVERY_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-alamat"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Lokasi / Alamat
              </label>
              <input
                id="modal-alamat"
                type="text"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                placeholder="Gedung kampus / alamat kos"
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Menu Builder */}
          <div className="rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] p-4 space-y-3">
            <p className="text-xs font-bold text-[#1A1614]">
              Pilih &amp; Tambah Item Menu
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <select
                  aria-label="Pilih menu kopi"
                  value={selectedMenuId}
                  onChange={(e) => setSelectedMenuId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#DDD6CC] bg-white px-3 text-xs font-semibold text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                >
                  {MENU_ITEMS.map((menu) => (
                    <option key={menu.id} value={menu.id}>
                      {menu.name} — {formatIDR(menu.price)}
                    </option>
                  ))}
                </select>
              </div>

              {!selectedMenuItem.disableCustomization && (
                <>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Level es"
                      value={iceLevel}
                      onChange={(e) => setIceLevel(e.target.value as IceLevel)}
                      className="h-10 w-full rounded-lg border border-[#DDD6CC] bg-white px-2.5 text-xs text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                    >
                      {ICE_LEVELS.map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Level gula"
                      value={sugarLevel}
                      onChange={(e) => setSugarLevel(e.target.value as SugarLevel)}
                      className="h-10 w-full rounded-lg border border-[#DDD6CC] bg-white px-2.5 text-xs text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                    >
                      {SUGAR_LEVELS.map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={handleAddMenuItem}
                  aria-label="Tambah item ke daftar pesanan"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#1A1614] px-3 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {!selectedMenuItem.disableCustomization && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#5E544E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={extraShot}
                  onChange={(e) => setExtraShot(e.target.checked)}
                  className="accent-[#C2410C]"
                />
                <span>Tambah Extra Shot Espresso (+{formatIDR(EXTRA_SHOT_PRICE)})</span>
              </label>
            )}

            {/* Selected Items List */}
            {items.length > 0 ? (
              <ul className="divide-y divide-[#E7E2DA] rounded-lg border border-[#E7E2DA] bg-white">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1A1614]">{item.name}</p>
                      {item.optionsSummary && (
                        <p className="text-[11px] text-[#6E635C]">
                          {item.optionsSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-semibold tabular-nums text-[#1A1614]">
                        {formatIDR(item.subtotal)}
                      </span>
                      <div className="inline-flex items-center gap-1 rounded-md border border-[#E7E2DA] bg-[#FAF8F5] p-0.5">
                        <button
                          type="button"
                          onClick={() => handleStepItemQty(item.id, -1)}
                          aria-label={`Kurangi ${item.name}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#5E544E] hover:bg-white cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-6 text-center font-mono font-semibold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStepItemQty(item.id, 1)}
                          aria-label={`Tambah ${item.name}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#5E544E] hover:bg-white cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#786D65]">
                Belum ada item dipilih. Pilih menu di atas lalu klik tombol +.
              </p>
            )}
          </div>

          {/* Payment & Order Status + Ongkir/Discount */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="modal-metode"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Metode Pembayaran
              </label>
              <select
                id="modal-metode"
                value={metodePembayaran}
                onChange={(e) =>
                  setMetodePembayaran(e.target.value as PaymentMethod)
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              >
                <option value="QR">QR / QRIS</option>
                <option value="Cash">Cash (Tunai)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-status-bayar"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Status Pembayaran
              </label>
              <select
                id="modal-status-bayar"
                value={statusPembayaran}
                onChange={(e) =>
                  setStatusPembayaran(e.target.value as AdminPaymentStatus)
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              >
                {ADMIN_PAYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-status-order"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Status Pesanan
              </label>
              <select
                id="modal-status-order"
                value={statusPesanan}
                onChange={(e) =>
                  setStatusPesanan(e.target.value as AdminOrderStatus)
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              >
                {ADMIN_ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label
                htmlFor="modal-ongkir"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Ongkir (Rp)
              </label>
              <input
                id="modal-ongkir"
                type="number"
                min={0}
                step={1}
                value={shippingFee}
                onChange={(e) => setShippingFee(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="modal-diskon"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Diskon (Rp)
              </label>
              <input
                id="modal-diskon"
                type="number"
                min={0}
                step={1}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="modal-catatan"
                className="block text-xs font-semibold text-[#1A1614]"
              >
                Catatan Pesanan (Opsional)
              </label>
              <input
                id="modal-catatan"
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Titip di lobi / request khusus"
                className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#EFEAE2] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-[#6E635C]">Total Akhir</p>
              <p className="font-mono text-xl font-bold tabular-nums text-[#C2410C]">
                {formatIDR(financials.totalAmount)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="h-10 rounded-lg border border-[#DDD6CC] bg-white px-4 text-xs font-semibold text-[#5E544E] hover:text-[#1A1614] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void submitOrder(true)}
                className="h-10 rounded-lg border border-[#1A1614] bg-white px-4 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] cursor-pointer disabled:opacity-60"
              >
                Simpan &amp; Buka Nota
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="h-10 rounded-lg bg-[#C2410C] px-5 text-xs font-semibold text-white hover:bg-[#9A3412] cursor-pointer disabled:opacity-60"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan Pesanan'}
              </button>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {formError}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
