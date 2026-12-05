import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpreadsheetTemplateCSV,
  normalizeWhatsappValue,
  parseCurrencyNumber,
  parseDelimitedText,
  parseFlexibleTimestamp,
  parseSpreadsheetOrders,
} from './spreadsheetImport';

test('parseDelimitedText handles tab-separated Google Sheets paste and quoted CSV commas', () => {
  const tsv =
    'Timestamp\tNama\tPesanan\tTotal\n2026-12-01 10:00\tBayu\tEspresso Pouch (2x)\tRp 20.000';
  const parsedTsv = parseDelimitedText(tsv);
  assert.equal(parsedTsv.delimiter, '\t');
  assert.equal(parsedTsv.matrix.length, 2);
  assert.equal(parsedTsv.matrix[1][1], 'Bayu');

  const csv =
    'Nama,Pesanan,Total\n"Siti, M.Kom","Coffee Milk D\'SHYT (1x: Normal Ice, Less Sugar)",13000';
  const parsedCsv = parseDelimitedText(csv);
  assert.equal(parsedCsv.delimiter, ',');
  assert.equal(parsedCsv.matrix[1][0], 'Siti, M.Kom');
});

test('parseCurrencyNumber and normalizeWhatsappValue normalize Indonesian spreadsheet values', () => {
  assert.equal(parseCurrencyNumber('Rp 28.000'), 28000);
  assert.equal(parseCurrencyNumber('15,000'), 15000);
  assert.equal(normalizeWhatsappValue('81234567890'), '081234567890');
  assert.equal(normalizeWhatsappValue('081234567890'), '081234567890');
});

test('parseFlexibleTimestamp converts DD/MM/YYYY and Indonesian dates to ISO strings', () => {
  const iso1 = parseFlexibleTimestamp('01/12/2026 14:30');
  assert.equal(iso1, '2026-12-01T07:30:00.000Z');

  const iso2 = parseFlexibleTimestamp('05 Des 2026, 13.10');
  assert.equal(iso2, '2026-12-05T06:10:00.000Z');
});

test('parseSpreadsheetOrders maps legacy Google Sheets columns, skips duplicates, and flags invalid rows', () => {
  const csv = [
    'Timestamp,Kode Referensi,Nama,WhatsApp,Pesanan,Total,Pengiriman,Alamat,Metode Pembayaran,Status Pembayaran',
    '01/12/2026 09:00,DSHYT-OLD-01,Andi,81299988877,Espresso Pouch (2x),Rp 20.000,Ambil di Tempat,,Cash,Lunas',
    '01/12/2026 10:00,DSHYT-DUP-01,Budi,081200011122,Mochachino (1x),18000,Delivery (Kampus),Gedung A,QR,',
    '01/12/2026 11:00,DSHYT-BAD-01,Cici,081233344455,,0,Delivery (Kampus),Gedung B,Cash,',
  ].join('\n');

  const summary = parseSpreadsheetOrders(csv, {
    existingOrders: [{ kodeReferensi: 'DSHYT-DUP-01' }],
    defaultCompletedForLegacy: true,
    skipDuplicates: true,
  });

  assert.equal(summary.fatalError, undefined);
  assert.equal(summary.readyRows.length, 1);
  assert.equal(summary.duplicateRows.length, 1);
  assert.equal(summary.invalidRows.length, 1);

  const row = summary.readyRows[0];
  assert.equal(row.kodeReferensi, 'DSHYT-OLD-01');
  assert.equal(row.whatsapp, '081299988877');
  assert.equal(row.totalNumeric, 20000);
  assert.equal(row.statusPembayaran, 'Lunas');
  assert.equal(row.statusPesanan, 'Selesai');
  assert.equal(row.pengiriman, 'Ambil di Tempat');
});

test('buildSpreadsheetTemplateCSV produces downloadable header + sample row', () => {
  const template = buildSpreadsheetTemplateCSV();
  assert.ok(template.includes('Kode Referensi'));
  assert.ok(template.includes('Coffee Milk'));
});

test('parseSpreadsheetOrders handles real Kopi DSHYT spreadsheet edge cases cleanly', () => {
  const realStyleCsv = [
    'Timestamp,Nama,WhatsApp,Pesanan,Total,Pengiriman,Alamat,Catatan,Metode Pembayaran,Status Pembayaran,Bukti Pembayaran,Preview Gambar,Status Pemesanan',
    ',,,,,,,,Cash,Pending,-,-,',
    ',,,,,,,,QR,Menunggu Konfirmasi,-,-,',
    '16/11/2026 16:44:53,Maria Adella,87879029664,"Mochachino (1x: Normal Ice, Normal Sugar) | Anti Blanc Dshyt (1x: Normal Ice, Normal Sugar)",Rp36.000,Delivery (Kampus),Dsp lt 2,,QR,lunas,,-,Selesai',
    '16/11/2026 22:57:31,Ageng,85843592542,"Coffee Vanilla Milk (1x: Normal Ice, Normal Sugar)",Rp15.000,Delivery (Kampus),Ambil di Stand DigiFest,Ganti menu,Cash,Lunas,-,-,Proses',
    ',,,,,,,,,,,,',
    ',,,total batch 1,Rp375.000,,,,,,,,',
    '18/11/2026 14:13:16,adel,#ERROR!,"Mochachino (1x) | Orange Sparkling (1x)",Rp28.000,Delivery (Kampus),dsp,,QR,Lunas,-,-,Selesai',
    '05/12/2026 20:49:47,raihan marzo,81238096706,"Americano Original (1x) | Coffee Vanilla Milk (1x)",Rp27.000,Ambil di Tempat,Ambil langsung di booth Kopi D\'SHYT,,QR,Menunggu Konfirmasi,-,-,',
    '05/12/2026 21:09:31,hanif bai,82326122529,"Chocolate Vanilla (1x)",Rp10.000,Ambil di Tempat,Ambil langsung di booth Kopi D\'SHYT,,Cash,Pending,-,-,',
  ].join('\n');

  const summary = parseSpreadsheetOrders(realStyleCsv, {
    existingOrders: [],
    defaultCompletedForLegacy: true,
    skipDuplicates: true,
  });

  assert.equal(summary.fatalError, undefined);
  assert.equal(summary.invalidRows.length, 0);
  assert.equal(summary.readyRows.length, 5);

  const maria = summary.readyRows[0];
  assert.equal(maria.nama, 'Maria Adella');
  assert.equal(maria.whatsapp, '087879029664');
  assert.equal(maria.totalNumeric, 36000);
  assert.equal(maria.statusPembayaran, 'Lunas');
  assert.equal(maria.statusPesanan, 'Selesai');
  assert.match(maria.kodeReferensi, /^IMP-261116-\d{3}$/);

  const ageng = summary.readyRows[1];
  assert.equal(ageng.statusPesanan, 'Diproses');

  const adel = summary.readyRows[2];
  assert.equal(adel.whatsapp, '-');

  const raihan = summary.readyRows[3];
  assert.equal(raihan.statusPembayaran, 'Menunggu Konfirmasi');
  assert.equal(raihan.statusPesanan, 'Baru');

  const hanif = summary.readyRows[4];
  assert.equal(hanif.statusPembayaran, 'Pending');
  assert.equal(hanif.statusPesanan, 'Baru');
});
