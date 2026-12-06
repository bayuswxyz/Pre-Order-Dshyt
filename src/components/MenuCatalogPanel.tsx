import { Search, X } from 'lucide-react';
import { MENU_CATEGORIES, MENU_ITEMS, type MenuCategory } from '../data/menu';
import { MenuCard } from './MenuCard';

interface MenuCatalogPanelProps {
  activeCategory: MenuCategory;
  searchQuery: string;
  filteredMenu: typeof MENU_ITEMS;
  onSelectCategory: (category: MenuCategory) => void;
  onSearchChange: (query: string) => void;
  onResetFilters: () => void;
}

export function MenuCatalogPanel({
  activeCategory,
  searchQuery,
  filteredMenu,
  onSelectCategory,
  onSearchChange,
  onResetFilters,
}: MenuCatalogPanelProps) {
  return (
    <section
      aria-label="Daftar Menu Kopi D'SHYT"
      className="py-10 sm:py-12"
    >
      <div className="flex flex-col gap-4 pb-6 border-b border-[#E7E2DA] sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.08em] text-[#9A3412]">
            Etalase Menu Resmi
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl sm:text-4xl font-bold text-[#1A1614]">
            Daftar Menu Kopi &amp; Minuman
          </h1>
          <p className="mt-1.5 text-sm text-[#5E544E]">
            Menampilkan {filteredMenu.length} dari {MENU_ITEMS.length} menu
            <span aria-hidden="true"> · </span>
            Pemesanan langsung dilayani melalui kasir booth atau admin
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#786D65]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari menu..."
            aria-label="Cari menu kopi"
            className="h-10 w-full rounded-lg border border-[#DDD6CC] bg-white pl-9 pr-8 text-sm text-[#1A1614] placeholder:text-[#9C9189] focus:border-[#C2410C] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#786D65] hover:text-[#1A1614] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter kategori menu"
        className="mt-5 flex flex-wrap items-center gap-1.5"
      >
        {MENU_CATEGORIES.map((category) => {
          const isActive = activeCategory === category;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectCategory(category)}
              className={`h-9 rounded-lg px-3.5 text-xs font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#1A1614] text-white'
                  : 'bg-[#EFEAE2] text-[#5E544E] hover:bg-[#E5DFD5] hover:text-[#1A1614]'
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {filteredMenu.length === 0 ? (
        <div className="mt-6 rounded-xl border border-[#E7E2DA] bg-white p-10 text-center">
          <p className="text-base font-semibold text-[#1A1614]">Menu tidak ditemukan</p>
          <p className="mt-1 text-sm text-[#5E544E]">
            Coba kata kunci lain atau tampilkan semua kategori menu.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-[#1A1614] px-4 text-sm font-medium text-white hover:bg-[#C2410C] cursor-pointer transition-colors"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredMenu.map((item) => (
            <MenuCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
