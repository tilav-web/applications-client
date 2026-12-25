import { Check, Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';

import chip from '@/assets/presentation-bg/chip.webp';
import code from '@/assets/presentation-bg/code.webp';
import dots from '@/assets/presentation-bg/dots.webp';
import flow from '@/assets/presentation-bg/flow.webp';
import grid from '@/assets/presentation-bg/grid.webp';
import hex from '@/assets/presentation-bg/hex.webp';
import radar from '@/assets/presentation-bg/radar.webp';
import { cn } from '@/lib/utils';

import { type BackdropKey, BACKDROPS } from './presentation-backdrops';

const PREVIEW: Record<BackdropKey, string> = { grid, hex, code, chip, radar, dots, flow };

interface Props {
  value: BackdropKey;
  onChange: (key: BackdropKey) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Taqdimot fonini tanlash. Radix Popover emas: u `body` ga chiqadi va to'liq ekran rejimida
 * (faqat sahna elementi ko'rinadi) yo'qolib qoladi — shuning uchun oyna tugma yonida ochiladi.
 */
export function PresentationBackdropPicker({ value, onChange, open, onOpenChange }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open, onOpenChange]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Fon uslubi (B)"
        title="Fon uslubi (B)"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className={cn(
          'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full ring-1 transition-colors 2xl:h-11 2xl:w-11',
          open ? 'bg-white/20 ring-white/30' : 'bg-white/[0.08] ring-white/10 hover:bg-white/15',
        )}
      >
        <Sparkles className="h-5 w-5" />
      </button>
      {open && (
        <div
          role="group"
          aria-label="Fon uslubini tanlash"
          className="absolute bottom-[calc(100%+12px)] right-0 w-[min(452px,88vw)] rounded-2xl bg-[#0a1a30] p-3 shadow-2xl ring-1 ring-white/15"
        >
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <span className="text-[15px] font-semibold">Fon uslubi</span>
            <span className="text-[13px] text-white/60">B — keyingisi</span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {BACKDROPS.map((b) => {
              const active = b.key === value;
              return (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange(b.key)}
                  className="group min-w-0 cursor-pointer text-left"
                >
                  <span
                    className={cn(
                      'relative block overflow-hidden rounded-lg ring-1 transition-shadow',
                      active ? 'ring-2 ring-white' : 'ring-white/15 group-hover:ring-white/50',
                    )}
                  >
                    <img
                      src={PREVIEW[b.key]}
                      alt=""
                      width={192}
                      height={108}
                      className="block aspect-video w-full object-cover"
                    />
                    {active && (
                      <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0a1a30]">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      'mt-1 block text-[12px] leading-tight',
                      active ? 'font-semibold text-white' : 'text-white/75',
                    )}
                  >
                    {b.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
