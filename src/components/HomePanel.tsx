import { ArrowRight } from 'lucide-react';
import { MENU_ITEMS } from '../data/menu';
import { MenuCard } from './MenuCard';

interface HomePanelProps {
  onNavigate: (path: '/tentang' | '/menu') => void;
}

const FEATURED_HOME_IDS = [
  'orange-anti-blanc-dshyt',
  'anti-blanc-dshyt',
  'espresso-pouch',
];

export function HomePanel({ onNavigate }: HomePanelProps) {
  const featuredItems = MENU_ITEMS.filter((item) => FEATURED_HOME_IDS.includes(item.id));

  return (
    <div className="py-8 sm:py-12 lg:py-14 space-y-12">
      {/* Hero Split using Official Kopi D'SHYT Assets */}
      <section aria-labelledby="hero-heading">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6 lg:py-2">
            <div>
              <p className="text-xs font-semibold tracking-[0.08em] text-[#9A3412]">
                Ngopi Lah nak, Nanti sakit 😂 · Kampus &amp; Sekitar
              </p>
              <h1
                id="hero-heading"
                className="mt-3 font-[family-name:var(--font-display)] text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-[#1A1614] [text-wrap:balance]"
              >
                Kopi Harian untuk Teman Kuliah &amp; Deadline
              </h1>
              <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[#5E544E]">
                Kopi D&apos;SHYT adalah kedai kopi harian bernuansa kampus yang meracik
                kopi susu signature, espresso pouch praktis, hingga minuman jeruk segar
                dengan harga jujur untuk aktivitas seharian.
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href="/menu"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/menu');
                }}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#C2410C] px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#9A3412] whitespace-nowrap shrink-0"
              >
                <span>Lihat Daftar Menu</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a
                href="/tentang"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/tentang');
                }}
                className="inline-flex h-11 items-center text-sm font-semibold text-[#1A1614] underline-offset-4 hover:text-[#C2410C] hover:underline whitespace-nowrap shrink-0"
              >
                Kenali Kopi D&apos;SHYT
              </a>
            </div>
          </div>

          {/* Official Product Asset Triptych at Native 2:3 Aspect Ratio */}
          <div className="lg:col-span-6 flex items-center">
            <div className="grid w-full grid-cols-3 gap-3">
              <div className="overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#F3EFE9] aspect-[2/3]">
                <img
                  src="/assets/aistudio/Orange_Anti_Blanc_Dshyt.jpg"
                  alt="Orange Anti Blanc D'SHYT — racikan signature jeruk dan espresso"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.02]"
                />
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#F3EFE9] aspect-[2/3]">
                <img
                  src="/assets/aistudio/Coffee_Milk_Dshyt.jpg"
                  alt="Coffee Milk D'SHYT — kopi susu signature harian"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.02]"
                />
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#F3EFE9] aspect-[2/3]">
                <img
                  src="/assets/aistudio/DSHYT_Espresso_Pouch__d2a07a57.png"
                  alt="Espresso Pouch Kopi D'SHYT siap seduh"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.02]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3-Column Overview Strip Below Hero */}
        <div className="mt-10 grid grid-cols-1 gap-5 border-y border-[#E7E2DA] py-6 sm:grid-cols-3 sm:gap-8">
          <div>
            <p className="text-xs font-semibold text-[#9A3412]">01. 11 Varian Harian</p>
            <p className="mt-1 text-sm leading-relaxed text-[#5E544E]">
              Mulai dari{' '}
              <span className="font-mono tabular-nums font-medium text-[#1A1614]">
                Rp 10.000
              </span>{' '}
              hingga{' '}
              <span className="font-mono tabular-nums font-medium text-[#1A1614]">
                Rp 18.000
              </span>{' '}
              — kategori Signature, Coffee, dan Non Coffee.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#9A3412]">02. Racikan Sesuai Selera</p>
            <p className="mt-1 text-sm leading-relaxed text-[#5E544E]">
              Level es, kadar gula, dan tambahan ekstra shot espresso bisa disesuaikan
              langsung saat pesan ke kasir.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#9A3412]">03. Booth &amp; Area Kampus</p>
            <p className="mt-1 text-sm leading-relaxed text-[#5E544E]">
              Nikmati langsung di booth Kopi D&apos;SHYT atau pesan lewat kasir &amp; admin
              untuk antar ke gedung kampus dan kos sekitar.
            </p>
          </div>
        </div>
      </section>

      {/* Curated Menu Highlight Strip */}
      <section aria-labelledby="home-featured-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-[0.08em] text-[#9A3412]">
              Menu Unggulan
            </p>
            <h2
              id="home-featured-heading"
              className="mt-1 font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-[#1A1614]"
            >
              Favorit di Kampus Hari Ini
            </h2>
          </div>

          <a
            href="/menu"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/menu');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C2410C] hover:text-[#9A3412] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            <span>Lihat semua 11 menu</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredItems.map((item) => (
            <MenuCard key={item.id} item={item} />
          ))}
        </div>
      </section>
    </div>
  );
}
