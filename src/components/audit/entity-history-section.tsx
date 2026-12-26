import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { lazy, memo, Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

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

/** Yozuv sahifalari uchun yig'iladigan «Tarix» bo'limi. `?change=<blok>` — xabardan kelgan o'zgarish. */
export const EntityHistorySection = memo(function EntityHistorySection(
  props: EntityHistorySectionProps,
) {
  const [params] = useSearchParams();
  const change = params.get('change');
  // Boshqa xabar bosilsa bo'lim yangidan ochiladi
  return <HistoryCard key={change ?? ''} {...props} change={change} />;
});

function HistoryCard({
  entityType,
  entityId,
  defaultOpen = false,
  change,
}: EntityHistorySectionProps & { change: string | null }) {
  const [open, setOpen] = useState(defaultOpen || Boolean(change));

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
            <EntityHistoryPanel entityType={entityType} entityId={entityId} highlight={change} />
          </Suspense>
        </CardContent>
      )}
    </Card>
  );
}
