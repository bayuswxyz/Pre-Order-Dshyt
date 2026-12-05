import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { AdminOrder } from '../types';
import { downloadSpreadsheetTemplateCSV } from '../utils/adminExport';
import { formatIDR, formatWIB } from '../utils/adminLedger';
import {
  parseSpreadsheetOrders,
  type ParsedSpreadsheetRow,
} from '../utils/spreadsheetImport';

interface ImportOrdersModalProps {
  isOpen: boolean;
  existingOrders: AdminOrder[];
  onClose: () => void;
  onImport: (rows: ParsedSpreadsheetRow[]) => Promise<void>;
}

export function ImportOrdersModal({
  isOpen,
  existingOrders,
  onClose,
  onImport,
}: ImportOrdersModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [defaultCompleted, setDefaultCompleted] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseSpreadsheetOrders(rawText, {
      existingOrders,
      defaultCompletedForLegacy: defaultCompleted,
      skipDuplicates,
    });
  }, [rawText, existingOrders, defaultCompleted, skipDuplicates]);

  if (!isOpen) return null;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    const file = event.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isUnsupportedBinary =
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.ods') ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.zip');
    const hasAllowedExt =
      lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt');
    const hasTextMime =
      file.type === 'text/csv' ||
      file.type === 'text/tab-separated-values' ||
      file.type === 'text/plain' ||
      file.type === 'application/csv' ||
      file.type === 'application/vnd.ms-excel';
    const isExtensionlessText = !lower.includes('.') && (!file.type || hasTextMime);

    if (isUnsupportedBinary || (!hasAllowedExt && !hasTextMime && !isExtensionlessText)) {
      setErrorMsg(
        'Gunakan file .csv atau .tsv dari Google Sheets (File -> Download -> Comma-separated values .csv), atau langsung copy-paste isi tabel ke kotak di bawah.'
      );
      event.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      if (text.includes('\u0000')) {
        setErrorMsg(
          'File terlihat bukan teks CSV/TSV. Simpan sebagai .csv dari Google Sheets atau langsung copy-paste baris tabel.'
        );
        return;
      }
      setFileName(file.name);
      setRawText(text);
    } catch {
      setErrorMsg('Gagal membaca file CSV. Pastikan file tidak rusak.');
    } finally {
      event.target.value = '';
    }
  }

  async function handleConfirmImport() {
    if (!summary || summary.readyRows.length === 0) {
      setErrorMsg('Belum ada baris valid yang siap diimport.');
      return;
    }

    setErrorMsg(null);
    setIsImporting(true);
    try {
      await onImport(summary.readyRows);
      setRawText('');
      setFileName(null);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengimport data spreadsheet.'
      );
    } finally {
      setIsImporting(false);
    }
  }

  function handleResetAndClose() {
    if (isImporting) return;
    setErrorMsg(null);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-orders-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1614]/50 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E7E2DA] bg-[#FAF8F5] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E7E2DA] bg-white px-6 py-4">
          <div>
            <h2
              id="import-orders-title"
              className="font-[family-name:var(--font-display)] text-xl font-bold text-[#1A1614]"
            >
              Import Transaksi dari Spreadsheet
            </h2>
            <p className="mt-0.5 text-xs text-[#6E635C]">
              Upload file <span className="font-mono">.csv</span> dari Google Sheets atau langsung copy-paste baris tabel Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Tutup modal import"
            className="rounded-lg p-1.5 text-[#6E635C] hover:bg-[#EFEAE2] hover:text-[#1A1614] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Quick Instructions + Upload / Template Actions */}
          <div className="flex flex-col gap-3 rounded-xl border border-[#E7E2DA] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-xs text-[#5E544E]">
              <p className="font-semibold text-[#1A1614]">
                2 Cara Mudah Dari Google Sheets:
              </p>
              <p>
                1) <span className="font-semibold">File → Download → .csv</span> lalu upload di sini, ATAU{' '}
                2) Blok semua baris (termasuk judul kolom), tekan <span className="font-mono">Ctrl+C</span>, lalu tempel di kotak di bawah.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadSpreadsheetTemplateCSV}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Template CSV</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/plain"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
                aria-label="Pilih file CSV spreadsheet"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1A1614] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{fileName ? 'Ganti File CSV' : 'Pilih File CSV'}</span>
              </button>
            </div>
          </div>

          {/* Paste / Raw Preview Area */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="spreadsheet-paste-input"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1614]"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                <span>
                  {fileName
                    ? `Data terbaca dari: ${fileName}`
                    : 'Atau Tempel (Paste) Langsung Tabel Google Sheets / Excel di Sini'}
                </span>
              </label>
              {rawText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawText('');
                    setFileName(null);
                    setErrorMsg(null);
                  }}
                  className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Bersihkan
                </button>
              )}
            </div>
            <textarea
              id="spreadsheet-paste-input"
              rows={5}
              value={rawText}
              onChange={(e) => {
                setFileName(null);
                setErrorMsg(null);
                setRawText(e.target.value);
              }}
              placeholder={
                'Timestamp\tKode Referensi\tNama\tWhatsApp\tPesanan\tTotal\tPengiriman\tAlamat\tMetode Pembayaran\tStatus Pembayaran\n2026-12-01 10:00\tDSHYT-OLD-01\tBudi\t08123456789\tCoffee Milk D\'SHYT (2x)\t26000\tDelivery (Kampus)\tFT Lt. 2\tQR\tLunas'
              }
              className="mt-1.5 w-full rounded-xl border border-[#DDD6CC] bg-white p-3 font-mono text-xs text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:outline-none"
            />
          </div>

          {/* Options */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-6">
            <label className="inline-flex items-center gap-2 text-xs text-[#5E544E] cursor-pointer">
              <input
                type="checkbox"
                checked={defaultCompleted}
                onChange={(e) => setDefaultCompleted(e.target.checked)}
                className="accent-[#C2410C]"
              />
              <span>
                Tandai baris tanpa kolom Status sebagai <strong>Lunas &amp; Selesai</strong> (arsip transaksi lama)
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-[#5E544E] cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="accent-[#C2410C]"
              />
              <span>Lewati kode referensi yang sudah ada</span>
            </label>
          </div>

          {/* Validation / Parse Summary */}
          {summary?.fatalError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs font-medium text-[#B91C1C]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{summary.fatalError}</span>
            </div>
          )}

          {summary && !summary.fatalError && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 font-semibold text-[#15803D]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{summary.readyRows.length} siap diimport</span>
                </span>
                {summary.duplicateRows.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 font-semibold text-[#B45309]">
                    <span>{summary.duplicateRows.length} duplikat dilewati</span>
                  </span>
                )}
                {summary.invalidRows.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 font-semibold text-[#B91C1C]">
                    <span>{summary.invalidRows.length} baris tidak valid</span>
                  </span>
                )}
              </div>

              {/* Preview Table */}
              <div className="max-h-60 overflow-auto rounded-xl border border-[#E7E2DA] bg-white">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#E7E2DA] bg-[#FAF8F5] text-[#6E635C]">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Kode &amp; Tanggal</th>
                      <th className="px-3 py-2">Pemesan</th>
                      <th className="px-3 py-2">Pesanan</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE2]">
                    {summary.rows.slice(0, 100).map((row) => (
                      <tr
                        key={`${row.rowNumber}-${row.kodeReferensi}`}
                        className={
                          row.error
                            ? 'bg-[#FEF2F2]/60'
                            : row.isDuplicate && skipDuplicates
                              ? 'bg-[#FFFBEB]/50 opacity-70'
                              : ''
                        }
                      >
                        <td className="px-3 py-2 font-mono text-[#786D65]">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#1A1614]">
                            {row.kodeReferensi}
                          </p>
                          <p className="text-[11px] text-[#786D65]">
                            {formatWIB(row.createdAt)}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-[#1A1614]">{row.nama}</p>
                          <p className="font-mono text-[11px] text-[#786D65]">
                            {row.whatsapp}
                          </p>
                        </td>
                        <td className="px-3 py-2 max-w-[240px] text-[#5E544E]">
                          {row.pesanan || (
                            <span className="italic text-[#B91C1C]">(Kosong)</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                          {formatIDR(row.totalNumeric)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {row.error ? (
                            <span className="font-semibold text-[#B91C1C]">
                              {row.error}
                            </span>
                          ) : row.isDuplicate && skipDuplicates ? (
                            <span className="font-semibold text-[#B45309]">
                              Duplikat (dilewati)
                            </span>
                          ) : (
                            <span className="font-semibold text-[#15803D]">
                              {row.statusPembayaran} · {row.statusPesanan}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {summary.rows.length > 100 && (
                <p className="text-[11px] text-[#786D65]">
                  Menampilkan pratinjau 100 baris pertama dari total {summary.rows.length} baris.
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E7E2DA] bg-white px-6 py-4">
          <div className="flex items-center gap-1.5 text-xs text-[#6E635C]">
            <FileSpreadsheet className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <span>Pesanan Lunas otomatis masuk ke Arus Kas &amp; Performa Produk.</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isImporting}
              onClick={handleResetAndClose}
              className="h-10 rounded-lg border border-[#DDD6CC] bg-white px-4 text-xs font-semibold text-[#5E544E] hover:text-[#1A1614] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                isImporting || !summary || summary.readyRows.length === 0
              }
              onClick={() => void handleConfirmImport()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isImporting
                  ? 'Mengimport...'
                  : `Import ${summary?.readyRows.length ?? 0} Transaksi`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
