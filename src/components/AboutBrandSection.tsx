import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { MenuCategory } from '../data/menu';

interface TasteProfile {
  id: 'signature' | 'coffee' | 'non-coffee' | 'pouch';
  tabLabel: string;
  menuCategory: MenuCategory;
  title: string;
  priceRange: string;
  summary: string;
  composition: string;
  character: string;
  highlights: string;
  imageSrc: string;
  imageAlt: string;
}

const TASTE_PROFILES: TasteProfile[] = [
  {
    id: 'signature',
    tabLabel: 'Signature',
    menuCategory: 'Signature',
    title: "Seri Anti Blanc & Kopi Susu D'SHYT",
    priceRange: 'Rp 13.000 – Rp 18.000',
    summary:
      'Menu andalan yang memadukan creamy milk blend dengan espresso seimbang dan sentuhan citrus jeruk segar.',
    composition: 'Double espresso, creamy milk blend, orange blanc',
    character: 'Creamy seimbang dengan aksen citrus cerah',
    highlights: "Anti Blanc D'SHYT, Orange Anti Blanc, Coffee Milk D'SHYT",
    imageSrc: '/assets/aistudio/Orange_Anti_Blanc_Dshyt.jpg',
    imageAlt: "Orange Anti Blanc D'SHYT racikan signature",
  },
  {
    id: 'coffee',
    tabLabel: 'Coffee',
    menuCategory: 'Coffee',
    title: 'Kopi Harian Klasik & Berkarakter',
    priceRange: 'Rp 12.000 – Rp 18.000',
    summary:
      'Diracik untuk teman kelas pagi hingga lembur tugas dengan ekstraksi espresso pekat yang tetap nyaman diminum.',
    composition: 'Espresso double shot, air mineral, susu, cokelat atau vanila',
    character: 'Body mantap, bersih, dan tidak terlalu manis',
    highlights: 'Americano Original, Americano Lemon, Mochachino, Coffee Vanilla',
    imageSrc: '/assets/aistudio/Coffee_Vanilla_Milk.jpg',
    imageAlt: 'Coffee Vanilla Milk khas Kopi DSHYT',
  },
  {
    id: 'non-coffee',
    tabLabel: 'Non Coffee',
    menuCategory: 'Non Coffee',
    title: 'Minuman Segar & Creamy Tanpa Kafein',
    priceRange: 'Rp 10.000 – Rp 12.000',
    summary:
      'Alternatif ringan untuk sore terik atau saat ingin istirahat dari kafein, mulai dari soda jeruk hingga cokelat vanila.',
    composition: 'Ekstrak jeruk, sparkling soda, dark cocoa, vanila',
    character: 'Sitrus segar berkilau atau cokelat lembut',
    highlights: "Orange Blanc D'SHYT, Orange Sparkling, Chocolate Vanilla",
    imageSrc: '/assets/aistudio/Chocolate_Vanilla.jpg',
    imageAlt: 'Chocolate Vanilla non-kopi khas Kopi DSHYT',
  },
  {
    id: 'pouch',
    tabLabel: 'Pouch',
    menuCategory: 'Coffee',
    title: 'Espresso Pouch Praktis Siap Seduh',
    priceRange: 'Rp 10.000',
    summary:
      'Ekstraksi espresso murni dalam kemasan pouch kedap udara—tinggal tuang ke es batu, air dingin, atau susu di kos.',
    composition: '100% ekstraksi espresso pekat siap seduh',
    character: 'Bold, praktis, dan tahan disimpan dingin',
    highlights: 'Espresso Pouch (tinggal tuang kapan saja)',
    imageSrc: '/assets/aistudio/DSHYT_Espresso_Pouch__d2a07a57.png',
    imageAlt: 'Espresso Pouch Kopi DSHYT 30ml single shot',
  },
];

interface AboutBrandSectionProps {
  onExploreCategory: (category: MenuCategory) => void;
}

export function AboutBrandSection({ onExploreCategory }: AboutBrandSectionProps) {
  const [activeProfileId, setActiveProfileId] = useState<TasteProfile['id']>('signature');
  const activeProfile =
    TASTE_PROFILES.find((profile) => profile.id === activeProfileId) ?? TASTE_PROFILES[0];

  return (
    <section
      aria-labelledby="tentang-heading"
      className="py-10 sm:py-14 space-y-12"
    >
      {/* Part 1: Editorial Brand Story + Official Product Photography */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between lg:col-span-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.08em] text-[#9A3412]">
              Tentang Kopi D&apos;SHYT
            </p>
            <h1
              id="tentang-heading"
              className="mt-2 font-[family-name:var(--font-display)] text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.08] tracking-tight text-[#1A1614] [text-wrap:balance]"
            >
              Racikan Kampus yang Serius soal Rasa, Santai soal Harga.
            </h1>

            <div className="mt-5 max-w-[58ch] space-y-4 text-[15px] leading-relaxed text-[#5E544E]">
              <p>
                Kopi D&apos;SHYT lahir dari ritme harian mahasiswa dan pekerja muda: butuh
                kopi dengan tendangan espresso yang terasa nyata untuk kelas pagi, diskusi
                kelompok, sampai begadang deadline—tanpa harga kafe yang bikin mikir dua kali.
              </p>
              <p>
                Setiap gelas diracik segar per pesanan menggunakan ekstraksi espresso double
                shot, campuran susu putih creamy andalan di seri{' '}
                <span className="font-semibold text-[#1A1614]">Anti Blanc</span>, serta
                eksplorasi citrus-coffee segar seperti{' '}
                <span className="font-semibold text-[#1A1614]">Orange Anti Blanc D&apos;SHYT</span>.
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 border-t border-[#E7E2DA] pt-6 sm:grid-cols-3 sm:gap-6">
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-[#1A1614]">
                11 Varian
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5E544E]">
                Signature, Coffee, &amp; Non Coffee harian.
              </p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-[#1A1614]">
                Rp 10rb–18rb
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5E544E]">
                Harga jujur untuk aktivitas seharian.
              </p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-[#1A1614]">
                Custom Cup
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5E544E]">
                Atur es, gula, &amp; ekstra shot di kasir.
              </p>
            </div>
          </div>
        </div>

        {/* Official Kopi D'SHYT Trio Showcase at Native 2:3 Aspect Ratio */}
        <div className="lg:col-span-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <figure className="overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#F3EFE9] aspect-[2/3]">
              <img
                src="/assets/aistudio/Anti_Blanc_Dshyt.jpg"
                alt="Anti Blanc D'SHYT signature creamy blend"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.02]"
              />
            </figure>

            <figure className="overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#F3EFE9] aspect-[2/3]">
              <img
                src="/assets/aistudio/Americano_Lemon_Dshyt.jpg"
                alt="Americano Lemon D'SHYT segar dengan lemon"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.02]"
              />
            </figure>

            <figure className="overflow-hidden rounded-xl border border-[#E7E2DA] bg-[#F3EFE9] aspect-[2/3]">
              <img
                src="/assets/aistudio/Orange_Sparkling.jpg"
                alt="Orange Sparkling D'SHYT non-kopi segar"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.02]"
              />
            </figure>
          </div>
        </div>
      </div>

      {/* Part 2: Asymmetric Bento — Campus Story & Interactive Taste Explorer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left Marquee Dark-Roast Story Card with Native 2:3 Asset */}
        <article className="grid grid-cols-1 overflow-hidden rounded-xl bg-[#1A1614] text-[#FAF8F5] sm:grid-cols-12 lg:col-span-6">
          <div className="sm:col-span-5 bg-[#26201D] aspect-[2/3] sm:aspect-auto">
            <img
              src="/assets/aistudio/Coffee_Milk_Dshyt.jpg"
              alt="Coffee Milk D'SHYT racikan kopi susu harian"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-col justify-between p-6 sm:col-span-7 sm:p-8">
            <div>
              <p className="text-xs font-semibold tracking-[0.08em] text-[#FDBA74]">
                Cerita di Balik Nama
              </p>
              <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-bold leading-snug text-white [text-wrap:balance]">
                Kenapa “Ngopi Lah nak, Nanti sakit 😂”?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#D6CFC7]">
                Berawal dari celetukan hangat antar teman tongkrongan saat tugas kuliah
                mulai menumpuk, Kopi D&apos;SHYT hadir sebagai pengingat santai untuk
                berhenti sebentar. Datang ke booth atau hubungi kasir dan admin untuk
                racikan segar sesuai seleramu.
              </p>
            </div>

            <div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs">
              <div>
                <p className="text-[#A89E96]">Layanan Booth</p>
                <p className="mt-0.5 font-semibold text-white">
                  Ambil Langsung &amp; Antar Area Kampus
                </p>
              </div>
              <div>
                <p className="text-[#A89E96]">Racikan Counter</p>
                <p className="mt-0.5 font-semibold text-white">
                  Es, Gula &amp; Ekstra Shot Bebas Atur
                </p>
              </div>
              <div>
                <p className="text-[#A89E96]">Stok Anak Kos</p>
                <p className="mt-0.5 font-semibold text-white">
                  Tersedia Espresso Pouch Praktis Rp 10.000
                </p>
              </div>
            </div>
          </div>
        </article>

        {/* Right Interactive Taste Anatomy Explorer */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E7E2DA] bg-white p-6 sm:p-8 lg:col-span-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.08em] text-[#9A3412]">
              Anatomi Racikan
            </p>
            <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-[#1A1614]">
              Kenali Karakter Tiap Kategori
            </h2>

            <div
              role="tablist"
              aria-label="Eksplorasi karakter rasa Kopi D'SHYT"
              className="mt-4 flex flex-wrap gap-1.5"
            >
              {TASTE_PROFILES.map((profile) => {
                const isSelected = profile.id === activeProfile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveProfileId(profile.id)}
                    className={`h-9 rounded-lg px-3 text-xs font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A1614] text-white'
                        : 'bg-[#F4F0EA] text-[#5E544E] hover:bg-[#E7E0D6] hover:text-[#1A1614]'
                    }`}
                  >
                    {profile.tabLabel}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-start">
              <div className="overflow-hidden rounded-lg border border-[#EFEAE2] bg-[#F3EFE9] sm:col-span-5 aspect-[2/3]">
                <img
                  src={activeProfile.imageSrc}
                  alt={activeProfile.imageAlt}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="sm:col-span-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#786D65]">
                    <span>{activeProfile.tabLabel}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#9A3412]">
                      {activeProfile.priceRange}
                    </span>
                  </div>
                  <h3 className="mt-1 font-[family-name:var(--font-display)] text-lg font-bold text-[#1A1614]">
                    {activeProfile.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5E544E]">
                    {activeProfile.summary}
                  </p>
                </div>

                <dl className="mt-4 divide-y divide-[#EFEAE2] border-y border-[#EFEAE2] text-xs">
                  <div className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="shrink-0 font-medium text-[#786D65]">Komposisi</dt>
                    <dd className="text-right font-medium text-[#1A1614]">
                      {activeProfile.composition}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="shrink-0 font-medium text-[#786D65]">Karakter</dt>
                    <dd className="text-right font-medium text-[#1A1614]">
                      {activeProfile.character}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="shrink-0 font-medium text-[#786D65]">Varian</dt>
                    <dd className="text-right font-medium text-[#1A1614]">
                      {activeProfile.highlights}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => onExploreCategory(activeProfile.menuCategory)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-white transition-colors duration-200 hover:bg-[#9A3412] cursor-pointer whitespace-nowrap"
                  >
                    <span>Buka Menu {activeProfile.menuCategory}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
