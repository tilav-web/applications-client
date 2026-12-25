import { memo, useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import type { StaffDay, StaffHour } from '@/lib/api';
import { formatDateDMY } from '@/lib/date';
import { formatMinutes, NO_DATA } from '@/lib/staff-activity';

interface Point {
  label: string;
  title: string;
  minutes: number | null;
  works: number;
  viewed: number | null;
}

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-semibold">{p.title}</p>
      <p>Faol vaqt: {p.minutes === null ? NO_DATA : formatMinutes(p.minutes)}</p>
      <p>Ishlar: {p.works} ta</p>
      <p>Ko‘rishlar: {p.viewed === null ? NO_DATA : `${p.viewed} ta`}</p>
    </div>
  );
}

const MiniBars = memo(function MiniBars({
  title,
  hint,
  data,
  field,
}: {
  title: string;
  hint: string;
  data: Point[];
  field: 'minutes' | 'works';
}) {
  const empty = data.every((p) => p[field] === null);
  const zero = !empty && data.every((p) => !p[field]);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-xs">
        <span className="font-semibold text-foreground">{title}</span>{' '}
        <span className="text-muted-foreground">{hint}</span>
      </figcaption>
      {empty || zero ? (
        <p className="flex h-44 items-center justify-center rounded-lg bg-muted/40 text-xs text-muted-foreground">
          {empty ? `Bu davr uchun ${NO_DATA}` : 'Bu davrda yo‘q'}
        </p>
      ) : (
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
              <XAxis
                dataKey="label"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                minTickGap={8}
                tick={{ fill: 'var(--muted-foreground)' }}
              />
              <YAxis
                fontSize={10}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                tick={{ fill: 'var(--muted-foreground)' }}
              />
              <Tooltip
                cursor={{ fill: 'var(--muted)', fillOpacity: 0.6 }}
                content={<PointTooltip />}
              />
              <Bar
                dataKey={field}
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
});

/** Faol vaqt va ishlar soni — o'lchovi har xil, shuning uchun ikkita alohida grafik */
export function StaffActivityCharts({
  days,
  hours,
  mode,
}: {
  days: StaffDay[];
  hours: StaffHour[];
  mode: 'days' | 'hours';
}) {
  // Faol vaqt hali yig'ilmagan davrda soatlar 0 emas, "ma'lumot yo'q"
  const tracked = days.some((d) => d.minutes !== null);
  const data = useMemo<Point[]>(
    () =>
      mode === 'days'
        ? days.map((d) => {
            const title = formatDateDMY(d.day);
            return { ...d, title, label: title.slice(0, 5) };
          })
        : hours.map((h) => ({
            ...h,
            minutes: tracked ? h.minutes : null,
            label: String(h.hour).padStart(2, '0'),
            title: `${String(h.hour).padStart(2, '0')}:00 – ${String(h.hour).padStart(2, '0')}:59`,
          })),
    [days, hours, mode, tracked],
  );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <MiniBars title="Faol vaqt" hint="daqiqa" data={data} field="minutes" />
      <MiniBars
        title="Ishlar soni"
        hint="kiritish, tahrir, eksport va import"
        data={data}
        field="works"
      />
    </div>
  );
}
