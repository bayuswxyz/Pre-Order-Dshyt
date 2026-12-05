import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  AdminOrder,
  CashflowRowWithBalance,
  ProductBreakdownRow,
} from '../types';
import { formatWIB } from './adminLedger';
import { buildSpreadsheetTemplateCSV } from './spreadsheetImport';

function getTodayDateSlug(): string {
  return new Date().toISOString().slice(0, 10);
}

function escapeCSVCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportOrdersToCSV(orders: AdminOrder[]) {
  const headers = [
    'Kode Referensi',
    'Waktu Pesan (WIB)',
    'Nama Pemesan',
    'WhatsApp',
    'Pesanan',
    'Subtotal Menu',
    'Ongkir',
    'Diskon',
    'Total Akhir',
    'Pengiriman',
    'Alamat',
    'Metode Bayar',
    'Status Pembayaran',
    'Status Pesanan',
    'Catatan',
    'Bukti Pembayaran',
  ];

  const rows = orders.map((order) =>
    [
      order.kodeReferensi,
      formatWIB(order.createdAt),
      order.nama,
      order.whatsapp,
      order.pesanan,
      order.itemsSubtotal,
      order.shippingFee,
      order.discount,
      order.totalNumeric,
      order.pengiriman,
      order.alamat,
      order.metodePembayaran,
      order.statusPembayaran,
      order.statusPesanan,
      order.catatan || '-',
      order.buktiPembayaran || '-',
    ]
      .map(escapeCSVCell)
      .join(',')
  );

  const csvContent = `\uFEFF${[headers.map(escapeCSVCell).join(','), ...rows].join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `log_penjualan_dshyt_${getTodayDateSlug()}.csv`);
}

export function exportWorkbookToXLSX(
  orders: AdminOrder[],
  breakdown: ProductBreakdownRow[],
  cashflowRows: CashflowRowWithBalance[]
) {
  const wb = XLSX.utils.book_new();

  const salesSheetData = orders.map((order) => ({
    'Kode Referensi': order.kodeReferensi,
    'Waktu (WIB)': formatWIB(order.createdAt),
    Nama: order.nama,
    WhatsApp: order.whatsapp,
    Pesanan: order.pesanan,
    'Subtotal Menu (Rp)': order.itemsSubtotal,
    'Ongkir (Rp)': order.shippingFee,
    'Diskon (Rp)': order.discount,
    'Total Akhir (Rp)': order.totalNumeric,
    Pengiriman: order.pengiriman,
    Alamat: order.alamat,
    'Metode Bayar': order.metodePembayaran,
    'Status Pembayaran': order.statusPembayaran,
    'Status Pesanan': order.statusPesanan,
    Catatan: order.catatan || '-',
  }));

  const productSheetData = breakdown.map((row) => ({
    Menu: row.name,
    Kategori: row.category,
    'Harga Dasar (Rp)': row.unitPrice,
    'Terjual (Cup)': row.qtySold,
    'Porsi (%)': row.sharePercent,
    'Pendapatan (Rp)': row.revenue,
  }));

  const cashflowSheetData = cashflowRows.map((entry) => ({
    Tanggal: entry.entryDate,
    Tipe: entry.type,
    Kategori: entry.category,
    Keterangan: entry.description,
    'Nominal (Rp)': entry.amount,
    'Saldo Berjalan (Rp)': entry.runningBalance,
  }));

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(salesSheetData),
    'Log Penjualan'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(productSheetData),
    'Performa Produk'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(cashflowSheetData),
    'Arus Kas'
  );

  XLSX.writeFile(wb, `laporan_kopi_dshyt_${getTodayDateSlug()}.xlsx`);
}

export async function exportInvoiceToPNG(element: HTMLElement, kodeReferensi: string) {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#FFFFFF',
    useCORS: true,
  });

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `nota_${kodeReferensi.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportInvoiceToPDF(element: HTMLElement, kodeReferensi: string) {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#FFFFFF',
    useCORS: true,
  });

  const imgData = canvas.toDataURL('image/png');
  const pxWidth = canvas.width;
  const pxHeight = canvas.height;
  const pdfWidth = 148; // A5 width in mm for neat receipt formatting
  const pdfHeight = Math.max(120, Math.round((pxHeight * pdfWidth) / pxWidth));

  const pdf = new jsPDF({
    orientation: pdfHeight > pdfWidth ? 'portrait' : 'landscape',
    unit: 'mm',
    format: [pdfWidth, pdfHeight],
  });

  pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
  pdf.save(`nota_${kodeReferensi.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

export function downloadSpreadsheetTemplateCSV() {
  const content = buildSpreadsheetTemplateCSV();
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, 'template_import_kopi_dshyt.csv');
}
