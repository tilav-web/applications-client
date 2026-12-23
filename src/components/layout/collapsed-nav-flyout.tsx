import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { preloadRouteChunk } from '@/lib/route-preloader';
import { cn } from '@/lib/utils';
import type { NavItem } from '@/types/navigation';

const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 220;

/**
 * Yig'ilgan sidebar'da ichki bo'limli guruh (masalan, Moliyaviy Oqim):
 * ikonka bosilganda yoki ustiga borilganda o'ngda ko'rinishlar paneli ochiladi.
 */
export function CollapsedNavFlyout({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const Icon = item.icon;
  const children = item.children ?? [];

  useEffect(() => () => clearTimeout(timer.current), []);

  const schedule = (next: boolean) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), next ? OPEN_DELAY_MS : CLOSE_DELAY_MS);
  };
  const hover = {
    onMouseEnter: () => schedule(true),
    onMouseLeave: () => schedule(false),
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={item.title}
          onFocus={() => preloadRouteChunk(item.path)}
          onMouseEnter={() => {
            preloadRouteChunk(item.path);
            hover.onMouseEnter();
          }}
          onMouseLeave={hover.onMouseLeave}
          className={cn(
            'relative flex h-11 w-full items-center justify-center rounded-lg transition-all cursor-pointer',
            isActive
              ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
              : open
                ? 'bg-muted text-primary'
                : 'text-primary hover:bg-muted/60',
          )}
        >
          <Icon className="h-5 w-5 shrink-0" />
          {/* Ichki menyu borligini bildiruvchi burchak belgisi */}
          <span
            aria-hidden="true"
            className={cn(
              'absolute bottom-1.5 right-1.5 h-0 w-0 border-l-[5px] border-t-[5px] border-l-transparent',
              isActive
                ? 'border-t-transparent border-b-[5px] border-b-primary-foreground/70'
                : 'border-t-transparent border-b-[5px] border-b-current opacity-60',
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={14}
        className="w-80 p-2"
        onMouseEnter={() => clearTimeout(timer.current)}
        onMouseLeave={hover.onMouseLeave}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="px-2.5 pt-1.5 pb-2.5 border-b border-border/70 mb-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Icon className="h-4 w-4 text-primary" />
            {item.title}
          </div>
          {item.description && (
            <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
          )}
        </div>
        <div className="space-y-0.5">
          {children.map((child) => {
            const ChildIcon = child.icon;
            const active = location.pathname === child.path;
            return (
              <NavLink
                key={child.id}
                to={child.path}
                end
                onMouseEnter={() => preloadRouteChunk(child.path)}
                onFocus={() => preloadRouteChunk(child.path)}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-start gap-3 rounded-lg px-2.5 py-2.5 transition-colors',
                  active ? 'bg-primary/10' : 'hover:bg-muted',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
                    active ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary',
                  )}
                >
                  <ChildIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'text-sm font-medium',
                        active ? 'text-primary font-semibold' : 'text-foreground',
                      )}
                    >
                      {child.title}
                    </span>
                    {child.badge && (
                      <span className="rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-semibold text-primary">
                        {child.badge}
                      </span>
                    )}
                  </span>
                  {child.description && (
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground line-clamp-2">
                      {child.description}
                    </span>
                  )}
                </span>
              </NavLink>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
