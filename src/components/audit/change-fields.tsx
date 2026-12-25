import { memo, useState } from 'react';

import type { ChangeDisplayField } from '@/lib/api';
import { cn } from '@/lib/utils';

const LONG_TEXT = 180;

/** Uzun matn (fabula, izoh) qisqartiriladi, to'liq ko'rish tugmasi bilan */
function ChangeValue({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const isLong = text.length > LONG_TEXT || text.split('\n').length > 4;
  return (
    <span className="min-w-0">
      <span
        className={cn(
          'whitespace-pre-line wrap-break-word',
          isLong && !open && 'line-clamp-3',
          className,
        )}
      >
        {text}
      </span>
      {isLong && (
        <button
          type="button"
          className="cursor-pointer text-primary hover:underline"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Yig‘ish' : 'To‘liq ko‘rish'}
        </button>
      )}
    </span>
  );
}

/** Maydonlar ro'yxati: nomi, eski → yangi qiymat (qiymatlar serverdan tayyor nom bilan keladi). */
export const ChangeFields = memo(function ChangeFields({
  fields,
  removed = false,
}: {
  fields: readonly ChangeDisplayField[];
  /** Yozuvning o'zi o'chirilgan: oxirgi qiymatlari ko'rsatiladi */
  removed?: boolean;
}) {
  return (
    <dl className="space-y-1.5 text-xs">
      {fields.map((f) => (
        <div key={f.field} className="grid gap-x-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{f.label}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            {!removed && f.old !== null && (
              <>
                <ChangeValue text={f.old} className="text-muted-foreground line-through" />
                <span aria-hidden="true" className="text-muted-foreground">
                  →
                </span>
              </>
            )}
            <ChangeValue
              text={removed ? (f.old ?? '—') : (f.new ?? 'olib tashlandi')}
              className={
                !removed && f.new === null ? 'text-muted-foreground italic' : 'font-medium'
              }
            />
          </dd>
        </div>
      ))}
    </dl>
  );
});
