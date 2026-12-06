import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  FlaskConical,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import type { AdminOrder } from '../types';
import {
  buildWhatsappReceiptUrl,
  formatIDR,
  formatWIB,
} from '../utils/adminLedger';
import {
  checkKasirTemanQrisStatus,
  createKasirTemanQrisPayment,
  simulateSandboxTemanQrisPayment,
  TemanQrisConfigError,
  type CashierTemanQrisPayment,
} from '../services/temanqrisClient';

interface CashierQrModalProps {
  order: AdminOrder | null;
  accessToken?: string;
  demoMode: boolean;
  onClose: () => void;
  onPaymentConfirmed: (order: AdminOrder) => Promise<void>;
  onMarkCompletedAndClose: (order: AdminOrder) => Promise<void>;
  onOpenInvoice: (orderId: string) => void;
}

export function CashierQrModal({
  order,
  accessToken,
  demoMode,
  onClose,
  onPaymentConfirmed,
  onMarkCompletedAndClose,
  onOpenInvoice,
}: CashierQrModalProps) {
  const [payment, setPayment] = useState<CashierTemanQrisPayment | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!order) {
      setPayment(null);
      setIsPaid(false);
      setConfigError(null);
      setErrorMsg(null);
      return;
    }

    if (order.statusPembayaran === 'Lunas') {
      setIsPaid(true);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsPaid(false);
    setConfigError(null);
    setErrorMsg(null);
    setIsLoading(true);

    void (async () => {
      try {
        const res = await createKasirTemanQrisPayment(order, {
          accessToken,
          demoMode,
        });
        if (cancelled) return;
        if (res.alreadyPaid) {
          setIsPaid(true);
          await onPaymentConfirmed(order);
        } else {
          setPayment(res.payment);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof TemanQrisConfigError) {
          setConfigError(err.message);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal membuat QRIS TemanQRIS.'
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [order?.id, accessToken, demoMode]);

  // Poll live status every 3s while QR is active & unpaid
  useEffect(() => {
    if (!order || !payment || isPaid || demoMode) return;

    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const statusRes = await checkKasirTemanQrisStatus(
            order.kodeReferensi,
            { accessToken, demoMode }
          );
          if (statusRes.paid) {
            setIsPaid(true);
            await onPaymentConfirmed(order);
          }
        } catch {
          // keep polling quietly
        }
      })();
    }, 3000);

    return () => window.clearInterval(timer);
  }, [order, payment, isPaid, accessToken, demoMode, onPaymentConfirmed]);

  if (!order) return null;

  async function handleManualCheck() {
    if (!order || isChecking) return;
    setIsChecking(true);
    setErrorMsg(null);
    try {
      const statusRes = await checkKasirTemanQrisStatus(order.kodeReferensi, {
        accessToken,
        demoMode,
      });
      if (statusRes.paid) {
        setIsPaid(true);
        await onPaymentConfirmed(order);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memeriksa status pembayaran.'
      );
    } finally {
      setIsChecking(false);
    }
  }

  async function handleSandboxSimulate() {
    if (!order || isSimulating) return;
    setIsSimulating(true);
    setErrorMsg(null);
    try {
      const res = await simulateSandboxTemanQrisPayment(order.kodeReferensi, {
        accessToken,
        demoMode,
      });
      if (res.paid) {
        setIsPaid(true);
        await onPaymentConfirmed(order);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Simulasi Sandbox gagal.'
      );
    } finally {
      setIsSimulating(false);
    }
  }

  async function handleManualMarkPaid() {
    if (!order || isChecking) return;
    setIsChecking(true);
    try {
      setIsPaid(true);
      await onPaymentConfirmed(order);
    } finally {
      setIsChecking(false);
    }
  }

  async function handleCompleteOrder() {
    if (!order || isCompleting) return;
    setIsCompleting(true);
    try {
      await onMarkCompletedAndClose(order);
    } finally {
      setIsCompleting(false);
    }
  }

  const displayAmount = payment?.totalAmount ?? order.totalNumeric;
  const hasUniqueCode =
    Boolean(payment) &&
    payment!.totalAmount > order.totalNumeric &&
    payment!.totalAmount !== order.totalNumeric;
  const waReceiptUrl = buildWhatsappReceiptUrl({
    ...order,
    statusPembayaran: isPaid ? 'Lunas' : order.statusPembayaran,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cashier-qr-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1614]/65 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E7E2DA] bg-[#FAF8F5] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E7E2DA] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isPaid
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#FFF7ED] text-[#C2410C]'
              }`}
            >
              {isPaid ? (
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              ) : (
                <QrCode className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                id="cashier-qr-title"
                className="font-[family-name:var(--font-display)] text-lg font-bold text-[#1A1614]"
              >
                {isPaid
                  ? 'Pembayaran QRIS Lunas!'
                  : 'Tunjukkan QR ke Customer'}
              </h2>
              <p className="font-mono text-xs text-[#6E635C]">
                {order.kodeReferensi} · {order.nama}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tampilan QR kasir"
            className="rounded-lg p-1.5 text-[#6E635C] hover:bg-[#EFEAE2] hover:text-[#1A1614] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Customer Order Card */}
          <div className="rounded-xl border border-[#E7E2DA] bg-white p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#6E635C]">Pesanan</span>
              <span className="font-semibold text-[#C2410C]">
                {order.statusPesanan}
              </span>
            </div>
            <p className="mt-1 font-medium text-[#1A1614]">{order.pesanan}</p>
            <div className="mt-2.5 flex items-baseline justify-between border-t border-[#F0ECE6] pt-2.5">
              <span className="font-semibold text-[#5E544E]">Total Bayar</span>
              <span className="font-mono text-xl font-bold tabular-nums text-[#1A1614]">
                {formatIDR(displayAmount)}
              </span>
            </div>
            {hasUniqueCode && (
              <p className="mt-1 text-[11px] font-medium text-[#B45309]">
                Termasuk kode verifikasi unik TemanQRIS (pesanan {formatIDR(order.totalNumeric)}). Customer wajib bayar sesuai nominal pas di atas.
              </p>
            )}
          </div>

          {isPaid ? (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-5 text-center space-y-3">
              <CheckCircle2
                className="mx-auto h-12 w-12 text-[#15803D]"
                aria-hidden="true"
              />
              <div>
                <p className="text-base font-bold text-[#15803D]">
                  Pembayaran Diterima &amp; Terkonfirmasi
                </p>
                <p className="mt-1 text-xs text-[#166534]">
                  Status pesanan otomatis berubah menjadi <strong>Lunas</strong> dan pemasukan sudah dicatat ke Arus Kas.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  disabled={isCompleting}
                  onClick={() => void handleCompleteOrder()}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white hover:bg-[#166534] cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isCompleting
                      ? 'Menyimpan...'
                      : 'Tandai Pesanan Selesai & Tutup'}
                  </span>
                </button>
                {waReceiptUrl && (
                  <a
                    href={waReceiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[#15803D] bg-white px-4 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7]/50 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Kirim Nota ke WA Customer</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenInvoice(order.id);
                  }}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-white px-4 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] cursor-pointer"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Nota Digital</span>
                </button>
              </div>
            </div>
          ) : isLoading ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#E7E2DA] bg-white py-12 text-center">
              <Loader2
                className="h-8 w-8 animate-spin text-[#C2410C]"
                aria-hidden="true"
              />
              <p className="mt-3 text-xs font-semibold text-[#1A1614]">
                Membuat kode QRIS TemanQRIS...
              </p>
            </div>
          ) : configError ? (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E] space-y-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">TemanQRIS Belum Dikonfigurasi</p>
                  <p className="mt-1 leading-relaxed">{configError}</p>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed">
                Tambahkan <span className="font-mono font-semibold">TEMANQRIS_API_KEY</span> dan{' '}
                <span className="font-mono font-semibold">TEMANQRIS_WEBHOOK_SECRET</span> di pengaturan Secrets server agar QRIS otomatis aktif.
              </p>
              <button
                type="button"
                disabled={isChecking}
                onClick={() => void handleManualMarkPaid()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A1614] px-3 text-xs font-semibold text-white hover:bg-[#C2410C] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tandai Lunas Manual Sementara</span>
              </button>
            </div>
          ) : errorMsg && !payment ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B91C1C] space-y-3">
              <p className="font-semibold">{errorMsg}</p>
              <button
                type="button"
                disabled={isChecking}
                onClick={() => void handleManualMarkPaid()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A1614] px-3 text-xs font-semibold text-white hover:bg-[#C2410C] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tandai Lunas Manual</span>
              </button>
            </div>
          ) : payment ? (
            <div className="space-y-3">
              {/* Crisp QRIS Display for Customer Scanning */}
              <div className="flex flex-col items-center rounded-xl border border-[#E7E2DA] bg-white p-5 text-center">
                {payment.mode !== 'live' && (
                  <span className="mb-2 inline-flex items-center gap-1 rounded-md bg-[#FFF7ED] px-2.5 py-1 text-[11px] font-semibold text-[#C2410C]">
                    <FlaskConical className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {payment.mode === 'demo' ? 'Mode Demo Lokal' : 'Mode Sandbox TemanQRIS'}
                    </span>
                  </span>
                )}

                <img
                  src={payment.qrImage}
                  alt={`QRIS TemanQRIS ${order.kodeReferensi} sebesar ${formatIDR(displayAmount)}`}
                  className="h-60 w-60 rounded-xl border border-[#EFEAE2] bg-white p-2 object-contain"
                />

                <p className="mt-3 text-xs font-semibold text-[#1A1614]">
                  Scan QRIS di atas dengan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking
                </p>
                {payment.expiresAt && (
                  <p className="mt-1 text-[11px] text-[#786D65]">
                    Berlaku hingga {formatWIB(payment.expiresAt)} WIB
                  </p>
                )}

                {payment.paymentUrl && (
                  <a
                    href={payment.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline"
                  >
                    <span>Buka Link Pembayaran TemanQRIS</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {errorMsg}
                </p>
              )}

              {/* Polling Indicator & Actions */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E7E2DA] bg-white px-3 py-2 text-xs text-[#5E544E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-[#C2410C]"
                      aria-hidden="true"
                    />
                    <span>Menunggu pembayaran (cek otomatis)...</span>
                  </span>
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => void handleManualCheck()}
                    className="inline-flex items-center gap-1 font-semibold text-[#1A1614] hover:text-[#C2410C] cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isChecking ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Cek</span>
                  </button>
                </div>

                {(payment.mode === 'sandbox' || payment.mode === 'demo') && (
                  <button
                    type="button"
                    disabled={isSimulating}
                    onClick={() => void handleSandboxSimulate()}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A1614] px-4 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isSimulating
                        ? 'Mensimulasikan...'
                        : 'Simulasi Bayar Lunas (Sandbox)'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
