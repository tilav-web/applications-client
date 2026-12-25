import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { lazy, memo, Suspense, useState } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import type { HistoryEntityType } from '@/lib/api';

// Og'ir qism faqat «Tarix» ochilganda yuklanadi
const EntityHistoryPanel = lazy(() => import('./entity-history-panel'));

interface EntityHistorySectionProps {
  entityType: HistoryEntityType;
  entityId: string;
  /** Tab ichida ishlatilganda sarlavha va yig'ish tugmasi kerak emas */
  defaultOpen?: boolean;
}

/** Yozuv sahifalari uchun yig'iladigan «Tarix» bo'limi. */
export const EntityHistorySection = memo(function EntityHistorySection({
  entityType,
  entityId,
  defaultOpen = false,
}: EntityHistorySectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-4 py-3 text-sm font-semibold text-left cursor-pointer"
        aria-expanded={open}
      >
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <History className="h-4 w-4 text-primary" />
        Tarix
        <span className="text-xs font-normal text-muted-foreground">
          kim, qachon, nimani o‘zgartirgan
        </span>
      </button>
      {open && (
        <CardContent className="pt-0">
          <Suspense fallback={<p className="text-xs text-muted-foreground py-3">Yuklanmoqda...</p>}>
            <EntityHistoryPanel entityType={entityType} entityId={entityId} />
          </Suspense>
        </CardContent>
      )}
    </Card>
  );
});
