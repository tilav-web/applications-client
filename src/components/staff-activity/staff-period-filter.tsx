import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { StaffPeriodParams } from '@/lib/api';
import { formatLocalDateISO } from '@/lib/date';
import { STAFF_PERIODS } from '@/lib/staff-activity';

/** Davr tanlovi: Bugun · Hafta (oxirgi 7 kun) · Oy · Oraliq */
export function StaffPeriodFilter({
  value,
  onChange,
}: {
  value: StaffPeriodParams;
  onChange: (next: StaffPeriodParams) => void;
}) {
  const today = formatLocalDateISO();
  const setDate = (patch: Partial<StaffPeriodParams>) => {
    const next = { ...value, ...patch };
    if (next.startDate && next.endDate) onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs
        value={value.period}
        onValueChange={(v) =>
          onChange(
            v === 'custom'
              ? { period: 'custom', startDate: today, endDate: today }
              : { period: v as StaffPeriodParams['period'] },
          )
        }
      >
        <TabsList aria-label="Davr">
          {STAFF_PERIODS.map((p) => (
            <TabsTrigger key={p.value} value={p.value} className="h-7 px-3 text-xs">
              {p.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {value.period === 'custom' && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Input
            type="date"
            aria-label="Boshlanish sanasi"
            max={value.endDate}
            value={value.startDate}
            onChange={(e) => setDate({ startDate: e.target.value })}
            className="h-8 w-36 text-xs"
          />
          —
          <Input
            type="date"
            aria-label="Tugash sanasi"
            min={value.startDate}
            max={today}
            value={value.endDate}
            onChange={(e) => setDate({ endDate: e.target.value })}
            className="h-8 w-36 text-xs"
          />
        </div>
      )}
    </div>
  );
}
