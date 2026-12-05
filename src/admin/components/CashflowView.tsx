import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CashflowEntry } from '../types';
import {
  CASHFLOW_CATEGORIES,
  computeCashflowWithBalance,
  formatIDR,
} from '../utils/adminLedger';

interface CashflowViewProps {
  entries: CashflowEntry[];
  onAddEntry: (
    entry: Omit<CashflowEntry, 'id' | 'createdAt' | 'linkedOrderId'>
  ) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

export function CashflowView({
  entries,
  onAddEntry,
  onDeleteEntry,
}: CashflowViewProps) {
  const [type, setType] = useState<'Masuk' | 'Keluar'>('Keluar');
  const [entryDate, setEntryDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [category, setCategory] = useState<string>(CASHFLOW_CATEGORIES.Keluar[0]);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const summary = useMemo(() => computeCashflowWithBalance(entries), [entries]);

  function handleTypeChange(nextType: 'Masuk' | 'Keluar') {
    setType(nextType);
    setCategory(CASHFLOW_CATEGORIES[nextType][0]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsedAmount = Number.parseInt(amountInput.replace(/[^\d]/g, ''), 10);
    if (!description.trim()) {
      setFormError('Keterangan transaksi wajib diisi.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Nominal harus lebih besar dari Rp 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddEntry({
        entryDate,
        type,
        category,
        description: description.trim(),
        amount: parsedAmount,
      });
      setDescription('');
      setAmountInput('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menambahkan catatan arus kas.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section aria-label="Arus Kas Kopi D'SHYT" className="space-y-6">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#1A1614]">
          Buku Arus Kas &amp; Saldo Operasional
        </h2>
        <p className="mt-1 text-sm text-[#5E544E]">
          Pesanan berstatus <span className="font-semibold text-[#15803D]">Lunas</span> otomatis tercatat sebagai pemasukan. Catat belanja bahan baku &amp; operasional di sini.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Total Pemasukan</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#15803D]">
            +{formatIDR(summary.totalIncome)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Total Pengeluaran</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#B91C1C]">
            -{formatIDR(summary.totalExpense)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Saldo Kas Bersih</p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              summary.netBalance >= 0 ? 'text-[#1A1614]' : 'text-[#B91C1C]'
            }`}
          >
            {formatIDR(summary.netBalance)}
          </p>
        </div>
      </div>

      {/* Add Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E7E2DA] bg-white p-5 space-y-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-bold text-[#1A1614]">
            Catat Transaksi Kas Manual
          </h3>
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#EFEAE2] p-1 self-start">
            <button
              type="button"
              onClick={() => handleTypeChange('Keluar')}
              className={`h-8 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                type === 'Keluar'
                  ? 'bg-white text-[#B91C1C]'
                  : 'text-[#5E544E] hover:text-[#1A1614]'
              }`}
            >
              Pengeluaran (-)
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('Masuk')}
              className={`h-8 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                type === 'Masuk'
                  ? 'bg-white text-[#15803D]'
                  : 'text-[#5E544E] hover:text-[#1A1614]'
              }`}
            >
              Pemasukan (+)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-2">
            <label
              htmlFor="cf-date"
              className="block text-xs font-semibold text-[#5E544E]"
            >
              Tanggal
            </label>
            <input
              id="cf-date"
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="cf-category"
              className="block text-xs font-semibold text-[#5E544E]"
            >
              Kategori
            </label>
            <select
              id="cf-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            >
              {CASHFLOW_CATEGORIES[type].map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="cf-desc"
              className="block text-xs font-semibold text-[#5E544E]"
            >
              Keterangan
            </label>
            <input
              id="cf-desc"
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Beli es kristal 2 bal & susu UHT"
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="cf-amount"
              className="block text-xs font-semibold text-[#5E544E]"
            >
              Nominal (Rp)
            </label>
            <input
              id="cf-amount"
              type="number"
              min={1}
              step={1}
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="50000"
              className="mt-1 h-10 w-full rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 font-mono text-sm text-[#1A1614] focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-end lg:col-span-1">
            <button
              type="submit"
              disabled={isSubmitting}
              aria-label="Simpan catatan arus kas"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A1614] px-3 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="lg:hidden">Simpan</span>
            </button>
          </div>
        </div>

        {formError && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            {formError}
          </p>
        )}
      </form>

      {/* Ledger Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E2DA] bg-white">
        {summary.rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6E635C]">
            Belum ada catatan arus kas. Tandai pesanan menjadi <span className="font-semibold text-[#15803D]">Lunas</span> atau tambahkan transaksi kas di atas.
          </div>
        ) : (
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E2DA] bg-[#FAF8F5] text-xs font-semibold text-[#6E635C]">
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3 text-right">Masuk / Keluar</th>
                <th className="px-4 py-3 text-right">Saldo Berjalan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE2]">
              {summary.rows.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-[#FAF8F5]/70 transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#5E544E]">
                    {row.entryDate}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5E544E]">
                    {row.category}
                  </td>
                  <td className="px-4 py-3 text-[#1A1614]">
                    <p className="font-medium">{row.description}</p>
                    {row.linkedOrderId && (
                      <p className="text-xs text-[#6E635C]">
                        Otomatis dari pesanan Lunas
                      </p>
                    )}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                      row.type === 'Masuk' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {row.type === 'Masuk' ? '+' : '-'}
                    {formatIDR(row.amount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#1A1614]">
                    {formatIDR(row.runningBalance)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.linkedOrderId ? (
                      <span className="text-xs text-[#9C9189]">Auto</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onDeleteEntry(row.id)}
                        aria-label={`Hapus transaksi ${row.description}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6E635C] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
