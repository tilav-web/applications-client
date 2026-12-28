import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';

import { getMissingItems } from '@/lib/application-missing';
import type { Application } from '@/types/models';

export function MissingDataStrip({ app, canEdit }: { app: Application; canEdit: boolean }) {
  if (!canEdit) return null;
  const items = getMissingItems(app);
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs print:hidden">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
      <span className="font-semibold text-warning">Yetishmaydi:</span>
      {items.map((item, index) => (
        <span key={item.key}>
          <Link
            to={`/applications/edit/${app.id}?focus=${item.key}`}
            className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
          >
            {item.label}
          </Link>
          {index < items.length - 1 && ','}
        </span>
      ))}
    </div>
  );
}
