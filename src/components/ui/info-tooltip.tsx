import React from 'react';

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
  const resolvedItems: InfoTooltipEntry[] =
    items && items.length > 0
      ? items.filter((it) => Boolean(it.text?.trim()))
      : text?.trim()
        ? [{ title: title?.trim() || 'Ma’lumot', text: text.trim() }]
        : [];

  if (resolvedItems.length === 0) return null;

  const nativeTitle = resolvedItems
    .map((it) => (it.title ? `${it.title}\n${it.text}` : it.text))
    .join('\n\n');

  const sizeClass = size === 'xs' ? 'h-3.5 w-3.5 text-[9px]' : 'h-4 w-4 text-[10px]';

  return (
    <span
      aria-label={ariaLabel || `${resolvedItems[0].title} haqida to‘liq ma’lumot`}
      title={nativeTitle}
      className={cn(
        'inline-flex items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground hover:border-primary font-mono font-bold leading-none shrink-0 select-none transition-colors cursor-help align-middle',
        sizeClass,
        className,
      )}
    >
      !
    </span>
  );
};
