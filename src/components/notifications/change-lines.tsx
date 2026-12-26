import { memo } from 'react';

import { formatDateTimeDMY } from '@/lib/date';

import type { ChangeNotice } from './change-notice';

/** Qo'ng'iroqchadagi "nima, nimadan, nimaga" qatorlari */
export const ChangeLines = memo(function ChangeLines({ notice }: { notice: ChangeNotice }) {
  return (
    <div className="space-y-1 text-[11px] leading-relaxed">
      <ul className="space-y-1">
        {notice.lines.map((l, i) => (
          <li key={`${l.key}-${i}`} className="wrap-break-word">
            <span className="font-semibold text-foreground">{l.label}</span>
            {(l.old !== null || l.new !== null) && <span className="text-foreground">: </span>}
            {l.old !== null && (
              <span className="text-muted-foreground line-through decoration-danger/60">
                {l.old}
              </span>
            )}
            {l.old !== null && l.new !== null && <span aria-label="o‘zgardi"> → </span>}
            {l.new !== null && <span className="font-medium text-success">{l.new}</span>}
          </li>
        ))}
      </ul>
      {notice.more > 0 && <p className="text-muted-foreground">yana {notice.more} ta o‘zgarish</p>}
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground">{notice.actor}</span>
        {notice.role && ` (${notice.role})`}
        {notice.at && ` · ${formatDateTimeDMY(notice.at)}`}
      </p>
      {notice.reasons.length > 0 && (
        <p className="text-muted-foreground">Sababi: {notice.reasons.join('; ')}</p>
      )}
    </div>
  );
});
