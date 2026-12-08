import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

export interface InfoTooltipEntry {
  title: string;
  text: string;
}

interface InfoTooltipProps {
  /** Yagona element sarlavhasi (masalan: "Firibgarlik") */
  title?: string | null;
  /** Yagona element to'liq ma'lumoti */
  text?: string | null;
  /** Bir nechta elementlar ro'yxati (masalan: barcha jinoyat turlari yo'riqnomasi) */
  items?: readonly InfoTooltipEntry[];
  size?: 'xs' | 'sm';
  className?: string;
  ariaLabel?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  title,
  text,
  items,
  size = 'sm',
  className,
  ariaLabel,
}) => {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; placement: 'top' | 'bottom' }>({
    left: 0,
    top: 0,
    placement: 'top',
  });

  const resolvedItems: InfoTooltipEntry[] =
    items && items.length > 0
      ? items.filter((it) => Boolean(it.text?.trim()))
      : text?.trim()
        ? [{ title: title?.trim() || 'Ma’lumot', text: text.trim() }]
        : [];

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tooltipRect = tooltipRef.current?.getBoundingClientRect();
    const width = tooltipRect?.width || 320;
    const height = tooltipRect?.height || 120;
    const pad = 12;
    const gap = 8;

    const showAbove = triggerRect.top >= height + gap + pad;
    const top = showAbove ? triggerRect.top - height - gap : triggerRect.bottom + gap;
    const centeredLeft = triggerRect.left + triggerRect.width / 2 - width / 2;
    const clampedLeft = Math.max(pad, Math.min(centeredLeft, window.innerWidth - width - pad));

    setCoords({
      left: clampedLeft,
      top: Math.max(pad, Math.min(top, window.innerHeight - height - pad)),
      placement: showAbove ? 'top' : 'bottom',
    });
  }, [open, resolvedItems.length]);

  if (resolvedItems.length === 0) return null;

  const nativeTitle = resolvedItems.map((it) => `${it.title}: ${it.text}`).join('\n\n');

  const sizeClass = size === 'xs' ? 'h-3.5 w-3.5 text-[9px]' : 'h-4 w-4 text-[10px]';

  return (
    <>
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-label={ariaLabel || `${resolvedItems[0].title} haqida to‘liq ma’lumot`}
        title={nativeTitle}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setOpen((prev) => !prev);
          }
        }}
        className={cn(
          'inline-flex items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground hover:border-primary font-mono font-bold leading-none shrink-0 select-none transition-colors cursor-help align-middle focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
          sizeClass,
          className,
        )}
      >
        !
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{ left: coords.left, top: coords.top }}
            className={cn(
              'fixed z-[100] w-[min(360px,calc(100vw-24px))] rounded-xl border border-border bg-popover text-popover-foreground shadow-xl p-3 text-xs pointer-events-none animate-in fade-in zoom-in-95 duration-100',
              coords.placement === 'top' ? 'origin-bottom' : 'origin-top',
            )}
          >
            <div className="space-y-2.5">
              {resolvedItems.map((entry, idx) => (
                <div
                  key={`${entry.title}-${idx}`}
                  className={cn(idx > 0 && 'pt-2 border-t border-border/70')}
                >
                  <div className="flex items-center gap-1.5 font-bold text-foreground mb-1">
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/15 text-primary text-[10px] font-mono shrink-0">
                      !
                    </span>
                    <span>{entry.title}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground whitespace-pre-line">
                    {entry.text}
                  </p>
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
