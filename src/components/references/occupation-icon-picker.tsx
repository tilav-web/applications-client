import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, CircleSlash, Upload, X } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Input } from '@/components/ui/input';
import { OccupationIcon, SvgIcon } from '@/components/ui/occupation-icon';
import { useCustomIcons } from '@/hooks/use-custom-icons';
import { customIconsApi } from '@/lib/api';
import { type CustomIconView, isCustomIcon } from '@/lib/custom-icon';
import { getErrorMessage } from '@/lib/error';
import { getOccupationIcon, OCCUPATION_ICON_GROUPS } from '@/lib/occupation-icons';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

import { SvgIconUpload } from './svg-icon-upload';

const EMPTY_ICONS: CustomIconView[] = [];

interface OccupationIconPickerProps {
  value: string | null | undefined;
  onChange: (name: string | null) => void;
  /** Tanlanmagan bo'lsa ko'rinadigan ikonka (masalan, toifa ikonkasi) */
  fallback?: string | null;
}

/** Kasb / toifa uchun ikonka tanlash: qidiruv + guruhlangan to'r (bazaga nomi saqlanadi) */
export const OccupationIconPicker = memo(function OccupationIconPicker({
  value,
  onChange,
  fallback,
}: OccupationIconPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [uploadOpen, setUploadOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: customIcons = EMPTY_ICONS } = useCustomIcons();

  const iconLabel = (icon: string) =>
    isCustomIcon(icon)
      ? (customIcons.find((i) => i.value === icon)?.name ?? 'Yuklangan SVG')
      : icon;
  const exists = (icon: string | null | undefined) =>
    isCustomIcon(icon)
      ? customIcons.some((i) => i.value === icon)
      : Boolean(getOccupationIcon(icon));
  const hasIcon = exists(value) || exists(fallback);

  const visibleCustom = useMemo(
    () => (q ? customIcons.filter((i) => i.name.toLowerCase().includes(q)) : customIcons),
    [customIcons, q],
  );

  const remove = useMutation({
    mutationFn: (icon: CustomIconView) => customIconsApi.delete(icon.id),
    onSuccess: (_res, icon) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.references.customIcons });
      if (value === icon.value) onChange(null);
      toast.success('Ikonka o‘chirildi');
    },
    onError: (err) => toast.error('O‘chirib bo‘lmadi', { description: getErrorMessage(err) }),
  });

  const groups = useMemo(
    () =>
      OCCUPATION_ICON_GROUPS.map((g) => ({
        ...g,
        names: q ? g.names.filter((n) => n.toLowerCase().includes(q)) : g.names,
      })).filter((g) => g.names.length),
    [q],
  );

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-foreground">Ikonka</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-full items-center gap-2 rounded-lg border border-input bg-background px-3 text-xs sm:text-sm shadow-xs cursor-pointer hover:bg-muted"
        aria-expanded={open}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
          {hasIcon ? (
            <OccupationIcon icon={value} fallback={fallback} className="h-4 w-4" />
          ) : (
            <CircleSlash className="h-4 w-4" />
          )}
        </span>
        <span className="font-medium text-foreground">
          {value
            ? iconLabel(value)
            : fallback
              ? `Toifa ikonkasi (${iconLabel(fallback)})`
              : 'Tanlanmagan'}
        </span>
        <ChevronDown
          className={cn('ml-auto h-4 w-4 text-muted-foreground transition', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="rounded-lg border border-border bg-card p-2 space-y-2">
          <div className="flex gap-2">
            <Input
              autoFocus
              placeholder="Qidirish (inglizcha: bank, school, car…)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="shrink-0 rounded-md border border-border px-2 text-[11px] text-muted-foreground cursor-pointer hover:bg-muted"
            >
              Ikonkasiz
            </button>
            <button
              type="button"
              onClick={() => setUploadOpen((v) => !v)}
              aria-expanded={uploadOpen}
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] cursor-pointer',
                uploadOpen
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-foreground hover:bg-muted',
              )}
            >
              <Upload className="h-3.5 w-3.5" /> SVG yuklash
            </button>
          </div>
          {uploadOpen && (
            <SvgIconUpload
              onUploaded={(v) => {
                onChange(v);
                setUploadOpen(false);
                setOpen(false);
              }}
            />
          )}
          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {visibleCustom.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Yuklangan · {visibleCustom.length}
                </div>
                <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                  {visibleCustom.map((icon) => (
                    <div key={icon.id} className="group relative">
                      <button
                        type="button"
                        title={icon.name}
                        aria-label={icon.name}
                        onClick={() => {
                          onChange(icon.value);
                          setOpen(false);
                        }}
                        className={cn(
                          'flex h-8 w-full items-center justify-center rounded-md border cursor-pointer transition-colors',
                          value === icon.value
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-transparent text-foreground hover:border-border hover:bg-muted',
                        )}
                      >
                        <SvgIcon uri={icon.uri} mono={icon.mono} className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="To‘plamdan o‘chirish"
                        aria-label={`${icon.name} ikonkasini o‘chirish`}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(icon)}
                        className="absolute right-0 top-0 rounded-full bg-danger p-0.5 text-danger-foreground opacity-0 cursor-pointer focus-visible:opacity-100 group-hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {groups.map((g) => (
              <div key={g.title}>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {g.title} · {g.names.length}
                </div>
                <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                  {g.names.map((n) => {
                    return (
                      <button
                        key={n}
                        type="button"
                        title={n}
                        aria-label={n}
                        onClick={() => {
                          onChange(n);
                          setOpen(false);
                        }}
                        className={cn(
                          'flex h-8 items-center justify-center rounded-md border cursor-pointer transition-colors',
                          value === n
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-transparent text-foreground hover:border-border hover:bg-muted',
                        )}
                      >
                        <OccupationIcon icon={n} className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {!groups.length && !visibleCustom.length && (
              <div className="py-4 text-center text-xs text-muted-foreground">
                Bunday ikonka topilmadi
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
