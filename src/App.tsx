import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { MENU_ITEMS, type MenuCategory } from './data/menu';
import { filterMenuItems } from './utils/order';
import { HomePanel } from './components/HomePanel';
import { AboutBrandSection } from './components/AboutBrandSection';
import { MenuCatalogPanel } from './components/MenuCatalogPanel';

const AdminApp = lazy(() => import('./admin/AdminApp'));

type StorefrontRoute = '/' | '/tentang' | '/menu';

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function normalizeStorefrontRoute(pathname: string): StorefrontRoute {
  if (pathname === '/tentang' || pathname.startsWith('/tentang/')) return '/tentang';
  if (pathname === '/menu' || pathname.startsWith('/menu/')) return '/menu';
  return '/';
}

const NAV_ITEMS: Array<{ path: StorefrontRoute; label: string }> = [
  { path: '/', label: 'Beranda' },
  { path: '/tentang', label: 'Tentang' },
  { path: '/menu', label: 'Daftar Menu' },
];

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [activeCategory, setActiveCategory] = useState<MenuCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMenu = useMemo(
    () => filterMenuItems(MENU_ITEMS, activeCategory, searchQuery),
    [activeCategory, searchQuery]
  );

  useEffect(() => {
    function handlePopState() {
      setPathname(window.location.pathname);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  function navigateTo(nextPath: string, scrollSmooth = true) {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
    window.scrollTo({
      top: 0,
      behavior: scrollSmooth ? 'smooth' : 'auto',
    });
  }

  function handleExploreCategory(category: MenuCategory) {
    setActiveCategory(category);
    setSearchQuery('');
    navigateTo('/menu');
  }

  if (isAdminPath(pathname)) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-[#5E544E]">
            Memuat panel admin Kopi D&apos;SHYT...
          </div>
        }
      >
        <AdminApp onNavigateToStorefront={() => navigateTo('/', false)} />
      </Suspense>
    );
  }

  const activeRoute = normalizeStorefrontRoute(pathname);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1614]">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E7E2DA] bg-[#FAF8F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/');
            }}
            className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-[#1A1614] whitespace-nowrap shrink-0"
          >
            Kopi D&apos;SHYT
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5E544E]"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(item.path);
                  }}
                  className={`transition-colors duration-200 underline-offset-4 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'font-semibold text-[#1A1614] underline decoration-[#C2410C] decoration-2'
                      : 'hover:text-[#1A1614] hover:underline'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/admin', false);
              }}
              className="inline-flex h-10 items-center rounded-lg bg-[#1A1614] px-4 text-xs font-semibold text-white transition-colors duration-200 hover:bg-[#C2410C] whitespace-nowrap shrink-0"
            >
              Panel Kasir &amp; Admin
            </a>
          </div>
        </div>

        {/* Compact Mobile Panel Switcher */}
        <nav
          aria-label="Navigasi mobile"
          className="flex md:hidden h-10 items-center justify-around border-t border-[#EFEAE2] px-4 text-xs font-medium text-[#5E544E]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeRoute === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(item.path);
                }}
                className={`py-2 underline-offset-4 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'font-semibold text-[#1A1614] underline decoration-[#C2410C] decoration-2'
                    : 'hover:text-[#1A1614]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div key={activeRoute} className="animate-panel-enter">
          {activeRoute === '/' && <HomePanel onNavigate={navigateTo} />}
          {activeRoute === '/tentang' && (
            <AboutBrandSection onExploreCategory={handleExploreCategory} />
          )}
          {activeRoute === '/menu' && (
            <MenuCatalogPanel
              activeCategory={activeCategory}
              searchQuery={searchQuery}
              filteredMenu={filteredMenu}
              onSelectCategory={setActiveCategory}
              onSearchChange={setSearchQuery}
              onResetFilters={() => {
                setActiveCategory('Semua');
                setSearchQuery('');
              }}
            />
          )}
        </div>
      </main>

      <footer className="border-t border-[#E7E2DA] bg-[#FAF8F5] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-4 text-xs text-[#786D65] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p className="font-medium text-[#5E544E]">
            Kopi D&apos;SHYT — Ngopi Lah nak, Nanti sakit 😂
          </p>
          <div className="flex flex-wrap items-center gap-5">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(item.path);
                }}
                className="hover:text-[#1A1614] hover:underline underline-offset-4"
              >
                {item.label}
              </a>
            ))}
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/admin', false);
              }}
              className="font-semibold text-[#5E544E] underline underline-offset-4 hover:text-[#C2410C]"
            >
              Panel Admin
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
