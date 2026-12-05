import { useMemo, useState } from 'react';
import { MENU_ITEMS } from '../../data/menu';
import type { AdminOrder } from '../types';
import { computeProductBreakdown, formatIDR } from '../utils/adminLedger';

interface ProductBreakdownViewProps {
  orders: AdminOrder[];
}

export function ProductBreakdownView({ orders }: ProductBreakdownViewProps) {
  const [paidOnly, setPaidOnly] = useState(false);

  const breakdown = useMemo(
    () => computeProductBreakdown(orders, MENU_ITEMS, paidOnly),
    [orders, paidOnly]
  );

  const totals = useMemo(() => {
    return breakdown.reduce(
      (acc, row) => {
        acc.qty += row.qtySold;
        acc.revenue += row.revenue;
        return acc;
      },
      { qty: 0, revenue: 0 }
    );
  }, [breakdown]);

  const topSeller = breakdown[0]?.qtySold > 0 ? breakdown[0] : null;

  return (
    <section aria-label="Performa Produk" className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#1A1614]">
            Performa Penjualan per Menu
          </h2>
          <p className="mt-1 text-sm text-[#5E544E]">
            Rekapitulasi jumlah cup &amp; omzet kotor per varian (pesanan dibatalkan tidak dihitung).
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter status pembayaran produk"
          className="inline-flex items-center gap-1 rounded-lg bg-[#EFEAE2] p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setPaidOnly(false)}
            className={`h-8 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !paidOnly
                ? 'bg-white text-[#1A1614]'
                : 'text-[#5E544E] hover:text-[#1A1614]'
            }`}
          >
            Semua Pesanan Aktif
          </button>
          <button
            type="button"
            onClick={() => setPaidOnly(true)}
            className={`h-8 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              paidOnly
                ? 'bg-white text-[#1A1614]'
                : 'text-[#5E544E] hover:text-[#1A1614]'
            }`}
          >
            Hanya Lunas
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Total Cup Terjual</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1A1614]">
            {totals.qty} cup
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Omzet Menu (Sebelum Ongkir)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1A1614]">
            {formatIDR(totals.revenue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E2DA] bg-white p-4">
          <p className="text-xs font-medium text-[#6E635C]">Menu Terlaris</p>
          <p className="mt-1 truncate text-lg font-bold text-[#C2410C]">
            {topSeller ? `${topSeller.name} (${topSeller.qtySold}x)` : 'Belum ada data'}
          </p>
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E2DA] bg-white">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E7E2DA] bg-[#FAF8F5] text-xs font-semibold text-[#6E635C]">
              <th className="px-4 py-3">Nama Menu</th>
              <th className="px-4 py-3">Kategori</th>
              <th className="px-4 py-3 text-right">Harga Dasar</th>
              <th className="px-4 py-3 text-right">Terjual</th>
              <th className="px-4 py-3 w-48">Porsi Penjualan</th>
              <th className="px-4 py-3 text-right">Pendapatan Menu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEAE2]">
            {breakdown.map((row) => (
              <tr
                key={row.menuId}
                className="hover:bg-[#FAF8F5]/70 transition-colors"
              >
                <td className="px-4 py-3 font-semibold text-[#1A1614]">
                  {row.name}
                </td>
                <td className="px-4 py-3 text-xs text-[#5E544E]">
                  {row.category}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#5E544E]">
                  {row.unitPrice > 0 ? formatIDR(row.unitPrice) : '-'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#1A1614]">
                  {row.qtySold}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFEAE2]">
                      <div
                        className="h-full rounded-full bg-[#C2410C] transition-all"
                        style={{ width: `${row.sharePercent}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-xs tabular-nums text-[#5E544E]">
                      {row.sharePercent}%
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#1A1614]">
                  {formatIDR(row.revenue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
