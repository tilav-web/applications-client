import { useUrlParam } from '@/hooks/use-url-param';
import type { StaffPeriodParams } from '@/lib/api';
import { formatLocalDateISO } from '@/lib/date';

/** Hodimlar faoliyati davri (`period`, `from`, `to`); o'qish — `periodFromSearch`. */
export function useStaffPeriodSetter() {
  const today = formatLocalDateISO();
  const [, setPeriod] = useUrlParam('period', 'today');
  const [, setFrom] = useUrlParam('from', today);
  const [, setTo] = useUrlParam('to', today);
  return (next: StaffPeriodParams) => {
    setPeriod(next.period);
    setFrom(next.startDate ?? today);
    setTo(next.endDate ?? today);
  };
}
