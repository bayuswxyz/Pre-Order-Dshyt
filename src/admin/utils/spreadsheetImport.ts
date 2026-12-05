import { MENU_ITEMS } from '../../data/menu';
import type {
  AdminOrder,
  AdminOrderStatus,
  AdminPaymentStatus,
} from '../types';
import { formatIDR, parsePesananString } from './adminLedger';

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_TEXT_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ParsedSpreadsheetRow {
  rowNumber: number;
  createdAt: string;
  kodeReferensi: string;
  nama: string;
  whatsapp: string;
  pesanan: string;
  totalNumeric: number;
  totalFormatted: string;
  shippingFee: number;
  discount: number;
  pengiriman: AdminOrder['pengiriman'];
  alamat: string;
  catatan: string;
  invoiceNote: string;
  metodePembayaran: AdminOrder['metodePembayaran'];
  statusPembayaran: AdminPaymentStatus;
  statusPesanan: AdminOrderStatus;
  buktiPembayaran: string;
  isDuplicate: boolean;
  error?: string;
}

export interface SpreadsheetParseSummary {
  delimiter: ',' | ';' | '\t';
  detectedHeaders: string[];
  rows: ParsedSpreadsheetRow[];
  readyRows: ParsedSpreadsheetRow[];
  duplicateRows: ParsedSpreadsheetRow[];
  invalidRows: ParsedSpreadsheetRow[];
  fatalError?: string;
}

export interface SpreadsheetImportOptions {
  existingOrders: Pick<AdminOrder, 'kodeReferensi'>[];
  defaultCompletedForLegacy?: boolean;
  skipDuplicates?: boolean;
}

function detectDelimiter(headerLine: string): ',' | ';' | '\t' {
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;

  if (tabCount >= commaCount && tabCount >= semiCount && tabCount > 0) {
    return '\t';
  }
  if (semiCount > commaCount && semiCount > 0) {
    return ';';
  }
  return ',';
}

export function parseDelimitedText(
  rawText: string,
  forcedDelimiter?: ',' | ';' | '\t'
): { delimiter: ',' | ';' | '\t'; matrix: string[][] } {
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstNonEmptyLine =
    cleaned
      .split('\n')
      .find((line) => line.trim().length > 0) || '';
  const delimiter = forcedDelimiter ?? detectDelimiter(firstNonEmptyLine);

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (delimiter !== '\t' && ch === '"') {
      if (inQuotes && next === '"') {
        currentCell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
      continue;
    }

    if (!inQuotes && ch === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += ch;
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    matrix.push(currentRow);
  }

  return { delimiter, matrix };
}

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/['’`"_()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type CanonicalColumn =
  | 'createdAt'
  | 'kodeReferensi'
  | 'nama'
  | 'whatsapp'
  | 'pesanan'
  | 'total'
  | 'shippingFee'
  | 'discount'
  | 'pengiriman'
  | 'alamat'
  | 'catatan'
  | 'invoiceNote'
  | 'metodePembayaran'
  | 'statusPembayaran'
  | 'statusPesanan'
  | 'buktiPembayaran';

function matchCanonicalColumn(rawHeader: string): CanonicalColumn | null {
  const h = normalizeHeaderKey(rawHeader);
  if (!h) return null;

  if (/^(timestamp|waktu|tanggal|tgl|date|created at)$/.test(h)) return 'createdAt';
  if (/^(kode referensi|kode|ref|reference|order id|no order)$/.test(h)) return 'kodeReferensi';
  if (/^(nama|nama lengkap|nama pemesan|pemesan|customer|pelanggan)$/.test(h)) return 'nama';
  if (/^(whatsapp|no wa|wa|no hp|hp|telepon|telp|phone)$/.test(h)) return 'whatsapp';
  if (/^(pesanan|detail pesanan|menu|detail menu|item|items|order)$/.test(h)) return 'pesanan';
  if (/^(total|total harga|total bayar|total pembayaran|harga|nominal|grand total|amount)$/.test(h)) return 'total';
  if (/^(ongkir|ongkos kirim|biaya kirim|shipping|shipping fee)$/.test(h)) return 'shippingFee';
  if (/^(diskon|potongan|discount|promo)$/.test(h)) return 'discount';
  if (/^(pengiriman|metode pengiriman|delivery|jenis pengiriman)$/.test(h)) return 'pengiriman';
  if (/^(alamat|lokasi|detail lokasi|gedung|alamat pengiriman)$/.test(h)) return 'alamat';
  if (/^(catatan|note|notes|keterangan)$/.test(h)) return 'catatan';
  if (/^(catatan nota|invoice note)$/.test(h)) return 'invoiceNote';
  if (/^(metode pembayaran|metode bayar|metode|pembayaran|payment method|pay)$/.test(h)) return 'metodePembayaran';
  if (/^(status pembayaran|status bayar|payment status)$/.test(h)) return 'statusPembayaran';
  if (/^(status pemesanan|status pesanan|status|order status)$/.test(h)) return 'statusPesanan';
  if (/^(bukti pembayaran|bukti|link bukti|proof|payment proof)$/.test(h)) return 'buktiPembayaran';

  // Partial fallback matches
  if (h.includes('tanggal') || h.includes('waktu') || h.includes('timestamp')) return 'createdAt';
  if (h.includes('kode') || h.includes('referensi')) return 'kodeReferensi';
  if (h.includes('whatsapp') || h === 'wa' || h.includes('telepon')) return 'whatsapp';
  if (h.includes('pesanan') || h.includes('menu')) return 'pesanan';
  if (h.includes('status bayar') || h.includes('status pembayaran')) return 'statusPembayaran';
  if (h.includes('status')) return 'statusPesanan';
  if (h.includes('metode')) return 'metodePembayaran';
  if (h.includes('total') || h.includes('nominal')) return 'total';
  if (h.includes('nama')) return 'nama';

  return null;
}

export function parseCurrencyNumber(raw: string): number {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 0;
  // Strip currency prefixes and separators ("Rp 28.000", "28,000", "28000")
  const digitsOnly = trimmed.replace(/[^\d]/g, '');
  if (!digitsOnly) return 0;
  const parsed = Number.parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function normalizeWhatsappValue(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || /^#(ERROR|N\/A|VALUE|REF|NAME|DIV\/0)!?$/i.test(trimmed)) {
    return '-';
  }
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return trimmed;
  // Spreadsheet apps strip leading zero from Indonesian 08xx numbers -> restore 0 prefix
  if (digits.startsWith('8') && digits.length >= 8 && digits.length <= 13) {
    return `0${digits}`;
  }
  return trimmed;
}

const INDONESIAN_MONTHS: Record<string, number> = {
  jan: 0,
  januari: 0,
  feb: 1,
  februari: 1,
  mar: 2,
  maret: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  jul: 6,
  juli: 6,
  agu: 7,
  agustus: 7,
  aug: 7,
  sep: 8,
  september: 8,
  okt: 9,
  oktober: 9,
  oct: 9,
  nov: 10,
  november: 10,
  des: 11,
  desember: 11,
  dec: 11,
};

export function parseFlexibleTimestamp(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return new Date().toISOString();

  // ISO or YYYY-MM-DD HH:mm(:ss)
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const normalized = trimmed.includes('T')
      ? trimmed
      : trimmed.replace(' ', 'T');
    const d = new Date(normalized);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  // DD/MM/YYYY [HH:mm[:ss]] or DD-MM-YYYY
  const dmyMatch =
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[,\s]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?$/.exec(
      trimmed
    );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    const hour = Number(dmyMatch[4] ?? 12);
    const minute = Number(dmyMatch[5] ?? 0);
    const second = Number(dmyMatch[6] ?? 0);
    // Treat local Asia/Jakarta (+07:00)
    const utcMs = Date.UTC(year, month, day, hour - 7, minute, second);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  // "05 Des 2026, 13.10" or "05 Des 2026 13:10"
  const indoMatch =
    /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})(?:[,\s]+(\d{1,2})[:.](\d{2}))?/.exec(
      trimmed
    );
  if (indoMatch) {
    const day = Number(indoMatch[1]);
    const monthIndex = INDONESIAN_MONTHS[indoMatch[2].toLowerCase()];
    const year = Number(indoMatch[3]);
    if (monthIndex !== undefined) {
      const hour = Number(indoMatch[4] ?? 12);
      const minute = Number(indoMatch[5] ?? 0);
      const utcMs = Date.UTC(year, monthIndex, day, hour - 7, minute, 0);
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }

  const native = new Date(trimmed);
  if (!Number.isNaN(native.getTime())) {
    return native.toISOString();
  }

  return new Date().toISOString();
}

function normalizeDelivery(raw: string): AdminOrder['pengiriman'] {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('ambil') || lower.includes('pick') || lower.includes('booth')) {
    return 'Ambil di Tempat';
  }
  if (lower.includes('luar') || lower.includes('kos') || lower.includes('rumah')) {
    return 'Delivery (Luar Kampus)';
  }
  return 'Delivery (Kampus)';
}

function normalizePaymentMethod(raw: string): AdminOrder['metodePembayaran'] {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('qr') || lower.includes('transfer') || lower.includes('bca') || lower.includes('gopay') || lower.includes('ovo') || lower.includes('dana')) {
    return 'QR';
  }
  return 'Cash';
}

function normalizePaymentStatus(
  raw: string,
  method: AdminOrder['metodePembayaran'],
  defaultCompleted: boolean
): AdminPaymentStatus {
  const lower = (raw || '').toLowerCase().trim();
  if (!lower) {
    if (defaultCompleted) return 'Lunas';
    return method === 'QR' ? 'Menunggu Konfirmasi' : 'Pending';
  }
  if (lower.includes('lunas') || lower.includes('paid') || lower.includes('selesai') || lower.includes('sukses')) {
    return 'Lunas';
  }
  if (lower.includes('batal') || lower.includes('cancel')) {
    return 'Dibatalkan';
  }
  if (lower.includes('konfirmasi') || lower.includes('wait')) {
    return 'Menunggu Konfirmasi';
  }
  return 'Pending';
}

function normalizeOrderStatus(
  raw: string,
  paymentStatus: AdminPaymentStatus,
  defaultCompleted: boolean,
  hadExplicitPaymentStatus: boolean
): AdminOrderStatus {
  const lower = (raw || '').toLowerCase().trim();
  if (!lower) {
    if (paymentStatus === 'Dibatalkan') return 'Dibatalkan';
    if (paymentStatus === 'Lunas') return 'Selesai';
    if (!hadExplicitPaymentStatus && defaultCompleted) return 'Selesai';
    return 'Baru';
  }
  if (lower.includes('selesai') || lower.includes('done') || lower.includes('complete')) {
    return 'Selesai';
  }
  if (lower.includes('antar') || lower.includes('siap') || lower.includes('kirim')) {
    return 'Siap / Diantar';
  }
  if (lower.includes('proses') || lower.includes('buat')) {
    return 'Diproses';
  }
  if (lower.includes('batal') || lower.includes('cancel')) {
    return 'Dibatalkan';
  }
  return 'Baru';
}

export function parseSpreadsheetOrders(
  rawText: string,
  options: SpreadsheetImportOptions
): SpreadsheetParseSummary {
  const byteSize = new TextEncoder().encode(rawText || '').length;
  if (byteSize > MAX_IMPORT_TEXT_BYTES) {
    return {
      delimiter: ',',
      detectedHeaders: [],
      rows: [],
      readyRows: [],
      duplicateRows: [],
      invalidRows: [],
      fatalError: 'Ukuran data terlalu besar (maksimal 2 MB per import).',
    };
  }

  const { delimiter, matrix } = parseDelimitedText(rawText);
  if (matrix.length < 2) {
    return {
      delimiter,
      detectedHeaders: matrix[0] || [],
      rows: [],
      readyRows: [],
      duplicateRows: [],
      invalidRows: [],
      fatalError:
        'Data belum memiliki baris transaksi. Pastikan baris pertama adalah judul kolom dan baris berikutnya adalah transaksi.',
    };
  }

  const headerRow = matrix[0];
  const columnMap = new Map<CanonicalColumn, number>();
  headerRow.forEach((cell, idx) => {
    const canonical = matchCanonicalColumn(cell);
    if (canonical && !columnMap.has(canonical)) {
      columnMap.set(canonical, idx);
    }
  });

  if (!columnMap.has('nama') && !columnMap.has('pesanan')) {
    return {
      delimiter,
      detectedHeaders: headerRow,
      rows: [],
      readyRows: [],
      duplicateRows: [],
      invalidRows: [],
      fatalError:
        'Kolom "Nama" atau "Pesanan" tidak ditemukan di baris judul. Gunakan header seperti: Timestamp, Kode Referensi, Nama, WhatsApp, Pesanan, Total, Metode Pembayaran.',
    };
  }

  const rawDataRows = matrix.slice(1);
  if (rawDataRows.length > MAX_IMPORT_ROWS) {
    return {
      delimiter,
      detectedHeaders: headerRow,
      rows: [],
      readyRows: [],
      duplicateRows: [],
      invalidRows: [],
      fatalError: `Maksimal ${MAX_IMPORT_ROWS} baris per kali import (terdeteksi ${rawDataRows.length} baris). Bagi menjadi beberapa file CSV.`,
    };
  }

  const defaultCompleted = options.defaultCompletedForLegacy ?? true;
  const skipDuplicates = options.skipDuplicates ?? true;
  const existingCodes = new Set(
    options.existingOrders.map((o) => o.kodeReferensi.trim().toUpperCase())
  );
  const seenInBatch = new Set<string>();

  const getCell = (row: string[], col: CanonicalColumn): string => {
    const idx = columnMap.get(col);
    if (idx === undefined || idx < 0 || idx >= row.length) return '';
    return (row[idx] || '').trim();
  };

  // Skip template rows, empty comma divider rows, and summary total rows (e.g. "total batch 1")
  const filteredRowsWithNumber = rawDataRows
    .map((cells, idx) => ({ cells, rowNumber: idx + 2 }))
    .filter(({ cells }) => {
      const timeVal = getCell(cells, 'createdAt');
      const namaVal = getCell(cells, 'nama');
      const pesananVal = getCell(cells, 'pesanan');

      const hasCoreIdentity = Boolean(namaVal || pesananVal);
      if (!hasCoreIdentity) return false;

      if (!timeVal && !namaVal && /^total\b/i.test(pesananVal)) {
        return false;
      }
      if (!namaVal && /^total\b/i.test(pesananVal)) {
        return false;
      }
      if (!timeVal && !pesananVal && /^total\b/i.test(namaVal)) {
        return false;
      }
      return true;
    });

  const rows: ParsedSpreadsheetRow[] = filteredRowsWithNumber.map(
    ({ cells, rowNumber }, idx) => {
      const rawTime = getCell(cells, 'createdAt');
      const createdAt = parseFlexibleTimestamp(rawTime);
      const rawRef = getCell(cells, 'kodeReferensi');
      const nama = getCell(cells, 'nama') || 'Pelanggan Spreadsheet';
      const whatsapp = normalizeWhatsappValue(getCell(cells, 'whatsapp')) || '-';
      const pesanan = getCell(cells, 'pesanan');

      const dateCompact = createdAt.slice(2, 10).replace(/-/g, '');
      let kodeReferensi = rawRef;
      if (!kodeReferensi) {
        kodeReferensi = `IMP-${dateCompact}-${String(rowNumber).padStart(3, '0')}`;
        let suffix = 1;
        while (seenInBatch.has(kodeReferensi.toUpperCase())) {
          kodeReferensi = `IMP-${dateCompact}-${String(rowNumber).padStart(3, '0')}-${suffix}`;
          suffix += 1;
        }
      }

      const upperCode = kodeReferensi.toUpperCase();
      const isDuplicate =
        existingCodes.has(upperCode) || seenInBatch.has(upperCode);
      seenInBatch.add(upperCode);

      const parsedItems = parsePesananString(pesanan, MENU_ITEMS);
      const itemsSubtotal = parsedItems.reduce((sum, item) => sum + item.subtotal, 0);
      const shippingFee = parseCurrencyNumber(getCell(cells, 'shippingFee'));
      const discount = parseCurrencyNumber(getCell(cells, 'discount'));
      const rawTotal = parseCurrencyNumber(getCell(cells, 'total'));
      const totalNumeric =
        rawTotal > 0 ? rawTotal : Math.max(0, itemsSubtotal + shippingFee - discount);

      const pengiriman = normalizeDelivery(getCell(cells, 'pengiriman'));
      const alamat =
        getCell(cells, 'alamat') ||
        (pengiriman === 'Ambil di Tempat'
          ? "Ambil langsung di booth Kopi D'SHYT"
          : '-');
      const catatan = getCell(cells, 'catatan');
      const invoiceNote = getCell(cells, 'invoiceNote');
      const metodePembayaran = normalizePaymentMethod(
        getCell(cells, 'metodePembayaran')
      );
      const rawPaymentStatus = getCell(cells, 'statusPembayaran');
      const statusPembayaran = normalizePaymentStatus(
        rawPaymentStatus,
        metodePembayaran,
        defaultCompleted
      );
      const statusPesanan = normalizeOrderStatus(
        getCell(cells, 'statusPesanan'),
        statusPembayaran,
        defaultCompleted,
        Boolean(rawPaymentStatus)
      );
      const buktiPembayaran = getCell(cells, 'buktiPembayaran') || '-';

      let error: string | undefined;
      if (!pesanan) {
        error = 'Kolom Pesanan kosong.';
      } else if (totalNumeric <= 0) {
        error = 'Total nominal tidak valid (Rp 0).';
      }

      // Preserve unused index reference lint cleanliness
      void idx;

      return {
        rowNumber,
        createdAt,
        kodeReferensi,
        nama,
        whatsapp,
        pesanan,
        totalNumeric,
        totalFormatted: formatIDR(totalNumeric),
        shippingFee,
        discount,
        pengiriman,
        alamat,
        catatan,
        invoiceNote,
        metodePembayaran,
        statusPembayaran,
        statusPesanan,
        buktiPembayaran,
        isDuplicate,
        error,
      };
    }
  );

  const invalidRows = rows.filter((r) => Boolean(r.error));
  const duplicateRows = rows.filter((r) => !r.error && r.isDuplicate);
  const readyRows = rows.filter(
    (r) => !r.error && (!r.isDuplicate || !skipDuplicates)
  );

  return {
    delimiter,
    detectedHeaders: headerRow,
    rows,
    readyRows,
    duplicateRows,
    invalidRows,
  };
}

export function buildSpreadsheetTemplateCSV(): string {
  const headers = [
    'Timestamp',
    'Kode Referensi',
    'Nama',
    'WhatsApp',
    'Pesanan',
    'Total',
    'Pengiriman',
    'Alamat',
    'Catatan',
    'Metode Pembayaran',
    'Status Pembayaran',
    'Status Pesanan',
    'Bukti Pembayaran',
  ];
  const sample = [
    '2026-12-01 10:15:00',
    'DSHYT-261201-001',
    'Rizky Pratama',
    '081234567890',
    "Coffee Milk D'SHYT (2x: Normal Ice, Less Sugar) | Espresso Pouch (1x)",
    '36000',
    'Delivery (Kampus)',
    'Fakultas Teknik Lt. 2',
    'Titip pos satpam',
    'QR',
    'Lunas',
    'Selesai',
    '-',
  ];

  const escapeCell = (val: string) =>
    /[,"\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  return `\uFEFF${headers.map(escapeCell).join(',')}\n${sample.map(escapeCell).join(',')}\n`;
}
