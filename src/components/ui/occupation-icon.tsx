import type { LucideProps } from 'lucide-react';
import { createElement } from 'react';

import { getOccupationIcon } from '@/lib/occupation-icons';

/** Kasb ikonkasi nomi bo'yicha; topilmasa `fallback` nomi, u ham bo'lmasa — hech narsa */
export function OccupationIcon({
  icon,
  fallback,
  ...props
}: Omit<LucideProps, 'name'> & { icon: string | null | undefined; fallback?: string | null }) {
  const component = getOccupationIcon(icon) ?? getOccupationIcon(fallback);
  return component ? createElement(component, props) : null;
}
