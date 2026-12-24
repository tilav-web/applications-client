import * as React from 'react';

import { cn } from '@/lib/utils';

const DRAG_THRESHOLD_PX = 6;
const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, option, label, [role="checkbox"], [role="switch"], [role="menuitem"], [contenteditable="true"], [data-no-drag-scroll]';

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => {
    const containerRef = React.useRef<HTMLDivElement | null>(null);
    const topScrollRef = React.useRef<HTMLDivElement | null>(null);
    const tableInnerRef = React.useRef<HTMLTableElement | null>(null);

    const [scrollMetrics, setScrollMetrics] = React.useState<{
      canScrollX: boolean;
      scrollWidth: number;
    }>({ canScrollX: false, scrollWidth: 0 });
    const [isDragging, setIsDragging] = React.useState(false);

    const dragStateRef = React.useRef<{
      active: boolean;
      dragging: boolean;
      startX: number;
      startY: number;
      startScrollLeft: number;
    }>({
      active: false,
      dragging: false,
      startX: 0,
      startY: 0,
      startScrollLeft: 0,
    });
    const suppressNextClickRef = React.useRef(false);
    const syncingSourceRef = React.useRef<'top' | 'main' | null>(null);

    const setCombinedTableRef = React.useCallback(
      (node: HTMLTableElement | null) => {
        tableInnerRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const measureScroll = React.useCallback(() => {
      const el = containerRef.current;
      if (!el) return;
      const canScrollX = el.scrollWidth - el.clientWidth > 2;
      const scrollWidth = el.scrollWidth;
      setScrollMetrics((prev) =>
        prev.canScrollX === canScrollX && prev.scrollWidth === scrollWidth
          ? prev
          : { canScrollX, scrollWidth },
      );
    }, []);

    React.useEffect(() => {
      const container = containerRef.current;
      const table = tableInnerRef.current;
      if (!container) return;

      measureScroll();

      let ro: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => measureScroll());
        ro.observe(container);
        if (table) ro.observe(table);
      }

      const handleResize = () => measureScroll();
      window.addEventListener('resize', handleResize);
      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', handleResize);
      };
    }, [measureScroll]);

    const handleMainScroll = React.useCallback(() => {
      const main = containerRef.current;
      const top = topScrollRef.current;
      if (!main || !top) return;
      if (syncingSourceRef.current === 'top') {
        syncingSourceRef.current = null;
        return;
      }
      if (top.scrollLeft !== main.scrollLeft) {
        syncingSourceRef.current = 'main';
        top.scrollLeft = main.scrollLeft;
      }
    }, []);

    const handleTopScroll = React.useCallback(() => {
      const main = containerRef.current;
      const top = topScrollRef.current;
      if (!main || !top) return;
      if (syncingSourceRef.current === 'main') {
        syncingSourceRef.current = null;
        return;
      }
      if (main.scrollLeft !== top.scrollLeft) {
        syncingSourceRef.current = 'top';
        main.scrollLeft = top.scrollLeft;
      }
    }, []);

    React.useEffect(() => {
      const handleWindowMouseMove = (e: MouseEvent) => {
        const st = dragStateRef.current;
        const container = containerRef.current;
        if (!st.active || !container) return;

        const dx = e.clientX - st.startX;
        const dy = e.clientY - st.startY;

        if (!st.dragging) {
          if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
          if (Math.abs(dy) > Math.abs(dx) * 1.25) {
            st.active = false;
            return;
          }
          st.dragging = true;
          setIsDragging(true);
          window.getSelection?.()?.removeAllRanges();
        }

        e.preventDefault();
        container.scrollLeft = st.startScrollLeft - dx;
      };

      const handleWindowMouseUp = () => {
        const st = dragStateRef.current;
        if (!st.active) return;
        if (st.dragging) {
          suppressNextClickRef.current = true;
          // Agar click hodisasi umuman kelmasa (masalan, kursor jadvaldan tashqarida qo'yib yuborilsa), bayroqni keyingi tickda tozalaymiz
          window.setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 80);
        }
        st.active = false;
        st.dragging = false;
        setIsDragging(false);
      };

      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleWindowMouseMove);
        window.removeEventListener('mouseup', handleWindowMouseUp);
      };
    }, []);

    const handleMouseDown = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
      // Faqat chap tugma bilan bitta bosib tortishda (double-click matn tanlashni va middle-click yangi tabni buzmaydi)
      if (e.button !== 0 || e.detail >= 2) return;
      const container = containerRef.current;
      if (!container || container.scrollWidth <= container.clientWidth + 2) return;

      const target = e.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      dragStateRef.current = {
        active: true,
        dragging: false,
        startX: e.clientX,
        startY: e.clientY,
        startScrollLeft: container.scrollLeft,
      };
    }, []);

    const handleClickCapture = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    }, []);

    const handleWheel = React.useCallback((e: React.WheelEvent<HTMLDivElement>) => {
      if (!e.shiftKey) return;
      const container = containerRef.current;
      if (!container || container.scrollWidth <= container.clientWidth + 2) return;
      if (Math.abs(e.deltaY) > 0 && Math.abs(e.deltaX) === 0) {
        container.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, []);

    return (
      <div className="relative w-full">
        {scrollMetrics.canScrollX && (
          <div
            ref={topScrollRef}
            data-print-hide
            onScroll={handleTopScroll}
            aria-label="Jadvalni gorizontal siljitish"
            className="w-full overflow-x-auto overflow-y-hidden border-b border-border/50 bg-muted/20"
          >
            <div style={{ width: scrollMetrics.scrollWidth, height: 1 }} />
          </div>
        )}
        <div
          ref={containerRef}
          onScroll={handleMainScroll}
          data-drag-scroll="self"
          onMouseDown={handleMouseDown}
          onClickCapture={handleClickCapture}
          onWheel={handleWheel}
          className={cn(
            'relative w-full overflow-auto',
            scrollMetrics.canScrollX && !isDragging && 'cursor-grab',
            isDragging && 'cursor-grabbing select-none [&_*]:!cursor-grabbing',
          )}
        >
          <table
            ref={setCombinedTableRef}
            className={cn('w-full caption-bottom text-sm border-collapse', className)}
            {...props}
          />
        </div>
      </div>
    );
  },
);
Table.displayName = 'Table';

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn('border-b border-border bg-muted/40', className)} {...props} />
));
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn('divide-y divide-border [&_tr:last-child]:border-b-0', className)}
    {...props}
  />
));
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn('border-t bg-muted/50 font-medium [&>tr]:last:border-b-0', className)}
    {...props}
  />
));
TableFooter.displayName = 'TableFooter';

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn(
        'border-b border-border transition-colors hover:bg-muted/40 data-[state=selected]:bg-muted [content-visibility:auto] [contain-intrinsic-size:auto_48px]',
        className,
      )}
      {...props}
    />
  ),
);
TableRow.displayName = 'TableRow';

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      'h-10 px-3 text-left align-middle font-semibold text-muted-foreground text-xs uppercase tracking-wider whitespace-nowrap border-r border-border last:border-r-0',
      className,
    )}
    {...props}
  />
));
TableHead.displayName = 'TableHead';

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn('p-3 align-middle text-xs border-r border-border last:border-r-0', className)}
    {...props}
  />
));
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn('mt-4 text-xs text-muted-foreground', className)} {...props} />
));
TableCaption.displayName = 'TableCaption';

export { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow };
