import { useState } from 'react';
import { Coffee } from 'lucide-react';
import type { MenuItem } from '../data/menu';
import { FALLBACK_IMAGES } from '../data/fallbackImages';
import { formatRupiah } from '../utils/order';

const failedPrimaryUrls = new Set<string>();

interface MenuCardProps {
  item: MenuItem;
}

export function MenuCard({ item }: MenuCardProps) {
  const [imageStage, setImageStage] = useState<'primary' | 'fallback' | 'icon'>(() =>
    failedPrimaryUrls.has(item.imageUrl) ? 'fallback' : 'primary'
  );

  const activeImageSrc =
    imageStage === 'primary' ? item.imageUrl : FALLBACK_IMAGES[item.fallbackKey];

  return (
    <article
      data-testid={`menu-card-${item.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-[#E7E2DA] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4CCC0] hover:shadow-[0_8px_24px_-8px_rgba(26,22,20,0.08)]"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#F3EFE9]">
        {imageStage !== 'icon' ? (
          <img
            src={activeImageSrc}
            alt={item.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => {
              if (imageStage === 'primary') {
                failedPrimaryUrls.add(item.imageUrl);
                setImageStage('fallback');
              } else {
                setImageStage('icon');
              }
            }}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F3EFE9] to-[#E9E2D8] px-4 text-center">
            <Coffee className="h-8 w-8 text-[#9A3412]/70" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-xs font-medium text-[#6B5F57]">{item.name}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="text-xs font-medium text-[#786D65]">
            {item.category}
            <span aria-hidden="true"> · </span>
            <span>{item.disableCustomization ? 'Siap seduh' : 'Bisa custom'}</span>
          </p>
          <h3 className="mt-1 text-base font-semibold leading-snug text-[#1A1614]">
            {item.name}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5E544E] line-clamp-2">
            {item.note}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0ECE6] pt-3">
          <span className="font-mono text-[15px] font-semibold tabular-nums text-[#9A3412] whitespace-nowrap shrink-0">
            {formatRupiah(item.price)}
          </span>
          <span className="text-xs font-medium text-[#6E635C] whitespace-nowrap">
            Pesan via Kasir / Admin
          </span>
        </div>
      </div>
    </article>
  );
}
