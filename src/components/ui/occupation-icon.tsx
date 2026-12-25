import type { LucideProps } from 'lucide-react';
import { createElement } from 'react';

import { useCustomIcons } from '@/hooks/use-custom-icons';
import { type CustomIconView, isCustomIcon } from '@/lib/custom-icon';
import { getOccupationIcon } from '@/lib/occupation-icons';
import { cn } from '@/lib/utils';

type OccupationIconProps = Omit<LucideProps, 'name'> & {
  icon: string | null | undefined;
  fallback?: string | null;
};

/** Yuklangan SVG: bir ranglisi matn rangida (CSS mask), ko'p ranglisi rasm sifatida */
export function SvgIcon({
  uri,
  mono,
  className,
}: Pick<CustomIconView, 'uri' | 'mono'> & { className?: string }) {
  if (!mono) {
    return <img src={uri} alt="" className={cn('inline-block object-contain', className)} />;
  }
  return (
    <span
      aria-hidden
      className={cn('inline-block bg-current', className)}
      style={{ mask: `url("${uri}") center / contain no-repeat` }}
    />
  );
}

function CustomOccupationIcon({ icon, fallback, ...props }: OccupationIconProps) {
  const { data } = useCustomIcons();
  const custom = data?.find((i) => i.value === icon);
  if (custom) return <SvgIcon uri={custom.uri} mono={custom.mono} className={props.className} />;
  return fallback && fallback !== icon ? <OccupationIcon icon={fallback} {...props} /> : null;
}

/** Kasb ikonkasi (lucide nomi yoki yuklangan `svg:<id>`); topilmasa `fallback`, u ham bo'lmasa — hech narsa */
export function OccupationIcon({ icon, fallback, ...props }: OccupationIconProps) {
  if (isCustomIcon(icon)) {
    return <CustomOccupationIcon icon={icon} fallback={fallback} {...props} />;
  }
  const component = getOccupationIcon(icon);
  if (component) return createElement(component, props);
  return fallback ? <OccupationIcon icon={fallback} {...props} /> : null;
}
