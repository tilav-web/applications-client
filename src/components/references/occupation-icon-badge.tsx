import { OccupationIcon } from '@/components/ui/occupation-icon';

/** Jadvalda kasb / toifa ikonkasi (tanlanmagan bo'lsa — bo'sh joy, qatorlar tekis turadi) */
export function OccupationIconBadge({ name }: { name: string | null | undefined }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
      <OccupationIcon icon={name} className="h-4 w-4" />
    </span>
  );
}
