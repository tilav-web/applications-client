import { useQuery } from '@tanstack/react-query';
import { UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import type { ResponsibilityEntityType } from '@/lib/api';
import { myResponsibilitiesQueryOptions } from '@/lib/responsibilities';

export function MineFilterToggle({
  mine,
  onChange,
}: {
  mine: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={mine ? 'default' : 'outline'}
      aria-pressed={mine}
      onClick={() => onChange(!mine)}
      title="Mas’uliyatingizga mos yozuvlar"
      className="h-8 cursor-pointer gap-1.5 text-xs font-semibold"
    >
      <UserCheck className="h-3.5 w-3.5" />
      Menga tegishli
    </Button>
  );
}

/** Mas'uliyat belgilanmagan bo'lsa bo'sh ro'yxat sababini aytadi va sozlashga yo'naltiradi */
export function MineFilterHint({
  mine,
  entity,
}: {
  mine: boolean;
  entity: ResponsibilityEntityType;
}) {
  const { data } = useQuery({ ...myResponsibilitiesQueryOptions(), enabled: mine });
  if (!mine || !data || data.items.some((r) => r.entity_type === entity)) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-foreground"
    >
      <span>
        Bu bo‘limda sizga mas’uliyat belgilanmagan, shuning uchun “Menga tegishli” ro‘yxati bo‘sh.
      </span>
      <Button asChild size="sm" variant="outline" className="h-7 text-xs">
        <Link to="/profile?tab=notifications">Mas’uliyatni belgilash</Link>
      </Button>
    </div>
  );
}
