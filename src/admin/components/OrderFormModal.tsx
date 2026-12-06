import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  Coffee,
  FileText,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  MENU_CATEGORIES,
  MENU_ITEMS,
  type MenuCategory,
  type MenuItem,
} from '../../data/menu';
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
import {
  addPosMenuItem,
  computeCashChange,
  countPosMenuQuantities,
  countTotalPosCups,
  getQuickCashSuggestions,
  stepPosItemQty,
} from '../utils/posCashier';

interface OrderFormModalProps {
  isOpen: boolean;
  editingOrder: AdminOrder | null;
  onClose: () => void;
  onSave: (
    payload: AdminOrderFormPayload,
    options: { openInvoiceAfter: boolean; editingOrderId?: string }
  ) => Promise<void>;
}

const DELIVERY_OPTIONS: Array<{ value: DeliveryType; shortLabel: string }> = [
  { value: 'Ambil di Tempat', shortLabel: 'Ambil di Booth' },
  { value: 'Delivery (Kampus)', shortLabel: 'Delivery Kampus' },
  { value: 'Delivery (Luar Kampus)', shortLabel: 'Luar Kampus' },
];

export function OrderFormModal({
  isOpen,
  editingOrder,
  onClose,
  onSave,
}: OrderFormModalProps) {
  const [nama, setNama] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pengiriman, setPengiriman] = useState<DeliveryType>('Ambil di Tempat');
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

  // POS Catalog & Quick Modifier Bar
  const [activeCategory, setActiveCategory] = useState<MenuCategory>('Semua');
  const [menuSearch, setMenuSearch] = useState('');
  const [iceLevel, setIceLevel] = useState<IceLevel>('Normal Ice');
  const [sugarLevel, setSugarLevel] = useState<SugarLevel>('Normal Sugar');
  const [extraShot, setExtraShot] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Cash Register Calculator & Advanced Panel
  const [cashTenderedRaw, setCashTenderedRaw] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setActiveCategory('Semua');
    setMenuSearch('');
    setIceLevel('Normal Ice');
    setSugarLevel('Normal Sugar');
    setExtraShot(false);
    setCashTenderedRaw('');

    if (editingOrder) {
      setNama(editingOrder.nama);
      setWhatsapp(editingOrder.whatsapp === '-' ? '' : editingOrder.whatsapp);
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
      setShowAdvanced(
        editingOrder.shippingFee > 0 ||
          editingOrder.discount > 0 ||
          Boolean(editingOrder.invoiceNote)
      );
    } else {
      setNama('');
      setWhatsapp('');
      setPengiriman('Ambil di Tempat');
      setAlamat('');
      setMetodePembayaran('QR');
      setStatusPembayaran('Pending');
      setStatusPesanan('Baru');
      setShippingFee('0');
      setDiscount('0');
      setCatatan('');
      setInvoiceNote('');
      setItems([]);
      setShowAdvanced(false);
    }
  }, [isOpen, editingOrder]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return MENU_ITEMS.filter((item) => {
      if (activeCategory !== 'Semua' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, menuSearch]);

  const menuQtyMap = useMemo(() => countPosMenuQuantities(items), [items]);
  const totalCups = useMemo(() => countTotalPosCups(items), [items]);

  const financials = useMemo(
    () =>
      calculateOrderFinancials(
        items,
        Number.parseInt(shippingFee, 10) || 0,
        Number.parseInt(discount, 10) || 0
      ),
    [items, shippingFee, discount]
  );

  const quickCashSuggestions = useMemo(
    () => getQuickCashSuggestions(financials.totalAmount),
    [financials.totalAmount]
  );

  const cashCalc = useMemo(
    () =>
      computeCashChange(
        financials.totalAmount,
        Number.parseInt(cashTenderedRaw, 10) || 0
      ),
    [financials.totalAmount, cashTenderedRaw]
  );

  if (!isOpen) return null;

  const isDefaultPreset =
    iceLevel === 'Normal Ice' && sugarLevel === 'Normal Sugar' && !extraShot;

  function handleTapMenu(menu: MenuItem) {
    setFormError(null);
    setItems((prev) =>
      addPosMenuItem(prev, menu, { iceLevel, sugarLevel, extraShot })
    );
  }

  function handleStepItemQty(id: string, delta: number) {
    setItems((prev) => stepPosItemQty(prev, id, delta));
  }

  function handleResetPreset() {
    setIceLevel('Normal Ice');
    setSugarLevel('Normal Sugar');
    setExtraShot(false);
  }

  function handleSelectPaymentMethod(nextMethod: PaymentMethod) {
    setMetodePembayaran(nextMethod);
    if (!editingOrder) {
      if (nextMethod === 'Cash' && pengiriman === 'Ambil di Tempat') {
        setStatusPembayaran('Lunas');
      } else {
        setStatusPembayaran('Pending');
      }
    }
  }

  async function submitOrder(options: {
    openInvoiceAfter?: boolean;
    overrideOrderStatus?: AdminOrderStatus;
    overridePaymentStatus?: AdminPaymentStatus;
  }) {
    setFormError(null);
    const trimmedName = nama.trim();
    if (!trimmedName) {
      setFormError('Isi nama pemesan atau ketuk "Walk-in" di kolom nama.');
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
      setFormError('Pilih minimal 1 menu di katalog kiri sebelum menyimpan.');
      return;
    }
    if (pengiriman !== 'Ambil di Tempat' && !alamat.trim()) {
      setFormError('Detail lokasi pengantaran wajib diisi untuk delivery.');
      return;
    }

    const finalOrderStatus = options.overrideOrderStatus ?? statusPesanan;
    const finalPaymentStatus = options.overridePaymentStatus ?? statusPembayaran;

    setIsSaving(true);
    try {
      await onSave(
        {
          nama: trimmedName,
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
          statusPembayaran: finalPaymentStatus,
          statusPesanan: finalOrderStatus,
        },
        {
          openInvoiceAfter: Boolean(options.openInvoiceAfter),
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
    void submitOrder({});
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1614]/60 p-2 sm:p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[94vh] w-full max-w-[1160px] flex-col overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#FAF8F5]">
        {/* POS Top Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E7E2DA] bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2
              id="order-modal-title"
              className="truncate font-[family-name:var(--font-display)] text-lg font-bold text-[#1A1614] sm:text-xl"
            >
              {editingOrder
                ? `Edit Pesanan ${editingOrder.kodeReferensi}`
                : 'Kasir Kopi D’SHYT · Input Pesanan'}
            </h2>
            <p className="truncate text-xs text-[#6E635C]">
              Ketuk kartu menu untuk tambah ke struk · Pilih masuk antrean atau langsung bayar QRIS
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kasir pesanan"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E7E2DA] bg-[#FAF8F5] text-[#5E544E] hover:bg-[#EFEAE2] hover:text-[#1A1614] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Pane POS Body */}
        <form
          onSubmit={handleFormSubmit}
          className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden"
        >
          {/* LEFT PANE: Menu Catalog + Quick Flavor Presets */}
          <div className="flex min-h-0 flex-col border-b border-[#E7E2DA] bg-[#FAF8F5] lg:col-span-7 lg:border-b-0 lg:border-r">
            {/* Search & Category Strip */}
            <div className="space-y-3 border-b border-[#E7E2DA] bg-white/80 p-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div
                  role="tablist"
                  aria-label="Filter kategori menu kasir"
                  className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFEAE2] p-1"
                >
                  {MENU_CATEGORIES.map((category) => {
                    const isActive = activeCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveCategory(category)}
                        className={`h-8 rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-white text-[#1A1614]'
                            : 'text-[#5E544E] hover:text-[#1A1614]'
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:max-w-[220px]">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#786D65]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Cari menu..."
                    aria-label="Cari menu di kasir"
                    className="h-9 w-full rounded-lg border border-[#DDD6CC] bg-white pl-8 pr-3 text-xs text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Racikan Preset Bar */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                <span className="font-semibold text-[#5E544E]">Racikan ketuk:</span>

                <select
                  aria-label="Preset level es"
                  value={iceLevel}
                  onChange={(e) => setIceLevel(e.target.value as IceLevel)}
                  className="h-8 rounded-md border border-[#DDD6CC] bg-white px-2 text-xs font-medium text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                >
                  {ICE_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Preset level gula"
                  value={sugarLevel}
                  onChange={(e) => setSugarLevel(e.target.value as SugarLevel)}
                  className="h-8 rounded-md border border-[#DDD6CC] bg-white px-2 text-xs font-medium text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                >
                  {SUGAR_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  aria-pressed={extraShot}
                  onClick={() => setExtraShot((prev) => !prev)}
                  className={`h-8 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    extraShot
                      ? 'border-[#C2410C] bg-[#FFF7ED] text-[#C2410C]'
                      : 'border-[#DDD6CC] bg-white text-[#5E544E] hover:text-[#1A1614]'
                  }`}
                >
                  + Extra Shot ({formatIDR(EXTRA_SHOT_PRICE)})
                </button>

                {!isDefaultPreset && (
                  <button
                    type="button"
                    onClick={handleResetPreset}
                    className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#6E635C] hover:bg-[#EFEAE2] hover:text-[#1A1614] whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset Normal</span>
                  </button>
                )}
              </div>
            </div>

            {/* Menu Tile Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {filteredMenu.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DDD6CC] bg-white py-12 text-center">
                  <Coffee className="h-7 w-7 text-[#9C9189]" aria-hidden="true" />
                  <p className="mt-2 text-sm font-semibold text-[#1A1614]">
                    Menu tidak ditemukan
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('Semua');
                      setMenuSearch('');
                    }}
                    className="mt-3 h-9 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-4 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] cursor-pointer"
                  >
                    Tampilkan Semua Menu
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredMenu.map((menu) => {
                    const qtyInCart = menuQtyMap[menu.id] || 0;
                    const imgBroken = Boolean(failedImages[menu.id]);

                    return (
                      <button
                        key={menu.id}
                        type="button"
                        onClick={() => handleTapMenu(menu)}
                        aria-label={`Tambah ${menu.name} ${formatIDR(menu.price)}`}
                        className={`group relative flex items-stretch gap-3 overflow-hidden rounded-xl border p-2 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                          qtyInCart > 0
                            ? 'border-[#C2410C] bg-white'
                            : 'border-[#E7E2DA] bg-white hover:border-[#C2410C]/60'
                        }`}
                      >
                        <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg bg-[#F3EFE9]">
                          {!imgBroken ? (
                            <img
                              src={menu.imageUrl}
                              alt={menu.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [menu.id]: true,
                                }))
                              }
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-[#EFEAE2] text-[#786D65]">
                              <Coffee className="h-6 w-6" aria-hidden="true" />
                            </div>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[11px] text-[#6E635C]">
                                {menu.category}
                                {menu.disableCustomization ? ' · Siap Saji' : ''}
                              </p>
                              {qtyInCart > 0 && (
                                <span className="shrink-0 rounded-md bg-[#C2410C] px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
                                  {qtyInCart}x
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug text-[#1A1614]">
                              {menu.name}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2">
                            <span className="font-mono text-xs font-bold tabular-nums text-[#C2410C]">
                              {formatIDR(menu.price)}
                            </span>
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#FAF8F5] text-[#1A1614] group-hover:bg-[#C2410C] group-hover:text-white transition-colors">
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANE: Cashier Bill / Struk & Payment Terminal */}
          <div className="flex min-h-0 flex-col bg-white lg:col-span-5">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {/* Order Type Segmented Switch */}
              <div>
                <span className="block text-[11px] font-semibold text-[#6E635C]">
                  Tipe Pesanan
                </span>
                <div
                  role="radiogroup"
                  aria-label="Tipe pesanan"
                  className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#EFEAE2] p-1"
                >
                  {DELIVERY_OPTIONS.map((opt) => {
                    const active = pengiriman === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPengiriman(opt.value)}
                        className={`h-8 rounded-md px-2 text-xs font-semibold whitespace-nowrap truncate transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#1A1614]'
                            : 'text-[#5E544E] hover:text-[#1A1614]'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Customer Info */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="modal-nama"
                      className="text-xs font-semibold text-[#1A1614]"
                    >
                      Nama Pemesan
                    </label>
                    {!editingOrder && (
                      <button
                        type="button"
                        onClick={() => setNama('Pelanggan Booth')}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C2410C] hover:underline cursor-pointer"
                      >
                        <UserCheck className="h-3 w-3" aria-hidden="true" />
                        <span>Walk-in</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="modal-nama"
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Nama pelanggan / Walk-in"
                    className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-wa"
                    className="block text-xs font-semibold text-[#1A1614]"
                  >
                    WhatsApp{' '}
                    {pengiriman === 'Ambil di Tempat' && (
                      <span className="font-normal text-[#786D65]">(Opsional)</span>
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
                        ? 'Opsional di booth'
                        : '0812xxxxxxxx'
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-xs text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {pengiriman !== 'Ambil di Tempat' && (
                <div>
                  <label
                    htmlFor="modal-alamat"
                    className="block text-xs font-semibold text-[#1A1614]"
                  >
                    Lokasi / Alamat Pengantaran
                  </label>
                  <input
                    id="modal-alamat"
                    type="text"
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                    placeholder="Gedung kampus / kos tujuan"
                    className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {/* Struk / Cart Items */}
              <div className="space-y-2 border-t border-[#EFEAE2] pt-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#1A1614]">
                    Struk Pesanan{' '}
                    <span className="font-mono font-normal tabular-nums text-[#6E635C]">
                      · {totalCups} cup
                    </span>
                  </p>
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setItems([])}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Kosongkan</span>
                    </button>
                  )}
                </div>

                {items.length > 0 ? (
                  <ul className="divide-y divide-[#EFEAE2] rounded-xl border border-[#E7E2DA] bg-[#FAF8F5]">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-[#1A1614]">
                            {item.name}
                          </p>
                          <p className="truncate text-[11px] text-[#6E635C]">
                            {item.optionsSummary
                              ? `${item.optionsSummary} · `
                              : ''}
                            <span className="font-mono tabular-nums">
                              @{formatIDR(item.unitPrice)}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold tabular-nums text-[#1A1614]">
                            {formatIDR(item.subtotal)}
                          </span>
                          <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#DDD6CC] bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => handleStepItemQty(item.id, -1)}
                              aria-label={`Kurangi ${item.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#5E544E] hover:bg-[#FAF8F5] hover:text-[#1A1614] cursor-pointer"
                            >
                              <Minus className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStepItemQty(item.id, 1)}
                              aria-label={`Tambah ${item.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#5E544E] hover:bg-[#FAF8F5] hover:text-[#1A1614] cursor-pointer"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#DDD6CC] bg-[#FAF8F5] px-4 py-5 text-xs text-[#6E635C]">
                    <ShoppingBag
                      className="h-5 w-5 shrink-0 text-[#9C9189]"
                      aria-hidden="true"
                    />
                    <span>
                      Belum ada menu dipilih. Ketuk item menu di sebelah kiri untuk menambahkan ke struk.
                    </span>
                  </div>
                )}

                <input
                  id="modal-catatan"
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  aria-label="Catatan pesanan"
                  placeholder="Catatan tambahan / request khusus (opsional)..."
                  className="h-9 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Payment Method & Cash Change Calculator */}
              <div className="space-y-3 border-t border-[#EFEAE2] pt-3">
                <span className="block text-xs font-bold text-[#1A1614]">
                  Metode Pembayaran
                </span>
                <div
                  role="radiogroup"
                  aria-label="Metode pembayaran kasir"
                  className="grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={metodePembayaran === 'QR'}
                    onClick={() => handleSelectPaymentMethod('QR')}
                    className={`flex h-11 items-center justify-center gap-2 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      metodePembayaran === 'QR'
                        ? 'border-[#C2410C] bg-[#FFF7ED] text-[#C2410C]'
                        : 'border-[#DDD6CC] bg-[#FAF8F5] text-[#5E544E] hover:text-[#1A1614]'
                    }`}
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    <span>QRIS / TemanQRIS</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={metodePembayaran === 'Cash'}
                    onClick={() => handleSelectPaymentMethod('Cash')}
                    className={`flex h-11 items-center justify-center gap-2 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      metodePembayaran === 'Cash'
                        ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                        : 'border-[#DDD6CC] bg-[#FAF8F5] text-[#5E544E] hover:text-[#1A1614]'
                    }`}
                  >
                    <Banknote className="h-4 w-4" aria-hidden="true" />
                    <span>Cash (Tunai)</span>
                  </button>
                </div>

                {metodePembayaran === 'Cash' && (
                  <div className="space-y-2.5 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="pos-cash-tendered"
                        className="text-xs font-semibold text-[#1A1614]"
                      >
                        Uang Diterima (Kasir)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setStatusPembayaran((prev) =>
                            prev === 'Lunas' ? 'Pending' : 'Lunas'
                          )
                        }
                        className={`h-7 rounded-md border px-2.5 text-[11px] font-semibold cursor-pointer ${
                          statusPembayaran === 'Lunas'
                            ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                            : 'border-[#DDD6CC] bg-white text-[#5E544E]'
                        }`}
                      >
                        Status: {statusPembayaran}
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {quickCashSuggestions.map((amt, idx) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashTenderedRaw(String(amt))}
                          className={`h-8 rounded-md border px-1.5 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                            Number.parseInt(cashTenderedRaw, 10) === amt
                              ? 'border-[#1A1614] bg-[#1A1614] text-white'
                              : 'border-[#DDD6CC] bg-white text-[#1A1614] hover:bg-[#EFEAE2]'
                          }`}
                        >
                          {idx === 0 && amt === financials.totalAmount
                            ? 'Uang Pas'
                            : formatIDR(amt)}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        id="pos-cash-tendered"
                        type="number"
                        min={0}
                        step={500}
                        value={cashTenderedRaw}
                        onChange={(e) => setCashTenderedRaw(e.target.value)}
                        placeholder="Nominal tunai..."
                        aria-label="Nominal uang tunai diterima"
                        className="h-9 rounded-lg border border-[#DDD6CC] bg-white px-3 font-mono text-xs text-[#1A1614] focus:border-[#15803D] focus:outline-none"
                      />
                      <div className="flex items-center justify-between rounded-lg border border-[#E7E2DA] bg-white px-3">
                        <span className="text-[11px] text-[#6E635C]">
                          {cashCalc.shortfall > 0 && cashTenderedRaw
                            ? 'Kurang'
                            : 'Kembalian'}
                        </span>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            cashCalc.shortfall > 0 && cashTenderedRaw
                              ? 'text-[#B91C1C]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {cashCalc.shortfall > 0 && cashTenderedRaw
                            ? formatIDR(cashCalc.shortfall)
                            : formatIDR(cashCalc.change)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Expandable Advanced Options (Ongkir / Diskon / Status) */}
                <div>
                  <button
                    type="button"
                    aria-expanded={showAdvanced}
                    onClick={() => setShowAdvanced((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E544E] hover:text-[#1A1614] cursor-pointer"
                  >
                    {showAdvanced ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      Opsi Tambahan (Ongkir, Diskon &amp; Status Antrean)
                    </span>
                  </button>

                  {showAdvanced && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] p-3">
                      <div>
                        <label
                          htmlFor="modal-status-order"
                          className="block text-[11px] font-semibold text-[#1A1614]"
                        >
                          Status Pesanan
                        </label>
                        <select
                          id="modal-status-order"
                          value={statusPesanan}
                          onChange={(e) =>
                            setStatusPesanan(e.target.value as AdminOrderStatus)
                          }
                          className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-white px-2 text-xs text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                        >
                          {ADMIN_ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="modal-status-bayar"
                          className="block text-[11px] font-semibold text-[#1A1614]"
                        >
                          Status Pembayaran
                        </label>
                        <select
                          id="modal-status-bayar"
                          value={statusPembayaran}
                          onChange={(e) =>
                            setStatusPembayaran(
                              e.target.value as AdminPaymentStatus
                            )
                          }
                          className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-white px-2 text-xs text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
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
                          htmlFor="modal-ongkir"
                          className="block text-[11px] font-semibold text-[#1A1614]"
                        >
                          Ongkir (Rp)
                        </label>
                        <input
                          id="modal-ongkir"
                          type="number"
                          min={0}
                          step={500}
                          value={shippingFee}
                          onChange={(e) => setShippingFee(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-white px-2.5 font-mono text-xs text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="modal-diskon"
                          className="block text-[11px] font-semibold text-[#1A1614]"
                        >
                          Diskon (Rp)
                        </label>
                        <input
                          id="modal-diskon"
                          type="number"
                          min={0}
                          step={500}
                          value={discount}
                          onChange={(e) => setDiscount(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-[#DDD6CC] bg-white px-2.5 font-mono text-xs text-[#1A1614] focus:border-[#C2410C] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sticky Cashier Checkout Footer */}
            <div className="border-t border-[#E7E2DA] bg-white p-4 space-y-3">
              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]"
                >
                  {formError}
                </p>
              )}

              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-[#6E635C]">
                    Total Tagihan ({totalCups} item)
                  </p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-[#C2410C]">
                    {formatIDR(financials.totalAmount)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void submitOrder({ openInvoiceAfter: true })}
                  title="Simpan pesanan lalu buka Nota Digital"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Simpan &amp; Nota</span>
                </button>
              </div>

              {metodePembayaran === 'QR' &&
              statusPembayaran !== 'Lunas' &&
              statusPembayaran !== 'Dibatalkan' ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-[#1A1614] bg-white px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {isSaving
                      ? 'Menyimpan...'
                      : editingOrder
                        ? 'Simpan Perubahan'
                        : 'Masuk Antrean (Baru)'}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      void submitOrder({
                        overrideOrderStatus: 'Siap / Diantar',
                      })
                    }
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    <span>Siap &amp; Tunjukkan QR</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSaving}
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-[#DDD6CC] bg-white px-3 text-xs font-semibold text-[#5E544E] hover:text-[#1A1614] whitespace-nowrap cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex h-11 items-center justify-center rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] whitespace-nowrap cursor-pointer disabled:opacity-60 sm:col-span-2"
                  >
                    {isSaving
                      ? 'Menyimpan...'
                      : editingOrder
                        ? 'Simpan Perubahan'
                        : 'Simpan Transaksi Kasir'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
