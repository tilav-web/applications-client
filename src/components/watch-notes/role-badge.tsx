import type { WatchRole } from '@/lib/api';
import { cn } from '@/lib/utils';

import { ROLE_META } from './trace-types';

export function RoleBadge({ role, className }: { role: WatchRole; className?: string }) {
  const meta = ROLE_META[role];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
