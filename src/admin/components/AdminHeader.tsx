import { Plus } from 'lucide-react';
import type { AdminTab } from '../types';

interface AdminHeaderProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  onOpenNewOrder: () => void;
  onBackToStorefront: () => void;
}

const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'sales', label: 'Log Penjualan' },
  { id: 'products', label: 'Performa Produk' },
  { id: 'cashflow', label: 'Arus Kas' },
  { id: 'invoice', label: 'Nota Digital' },
  { id: 'admins', label: 'Kelola Admin' },
];

export function AdminHeader({
  activeTab,
  onSelectTab,
  onOpenNewOrder,
  onBackToStorefront,
}: AdminHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E2DA] bg-[#FAF8F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackToStorefront}
          title="Kembali ke halaman Pre-Order Kopi D'SHYT"
          className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-[#1A1614] whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer"
        >
          Kopi D&apos;SHYT Admin
        </button>

        <nav
          aria-label="Menu utama admin"
          role="tablist"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {ADMIN_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.id)}
                className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'font-semibold text-[#C2410C]'
                    : 'text-[#5E544E] hover:text-[#1A1614]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#C2410C]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah Pesanan</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Bar */}
      <div
        role="tablist"
        aria-label="Navigasi tab admin mobile"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-[#E7E2DA] px-4 py-2"
      >
        {ADMIN_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(tab.id)}
              className={`h-9 rounded-lg px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#1A1614] text-white'
                  : 'bg-[#EFEAE2] text-[#5E544E] hover:text-[#1A1614]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
