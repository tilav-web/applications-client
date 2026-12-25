import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileUp, Loader2 } from 'lucide-react';
import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Input } from '@/components/ui/input';
import { SvgIcon } from '@/components/ui/occupation-icon';
import { customIconsApi } from '@/lib/api';
import {
  type CustomIconView,
  isMonochromeSvg,
  prepareSvg,
  svgToDataUri,
  toCustomIconView,
} from '@/lib/custom-icon';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';

const MAX_FILE_BYTES = 1024 * 1024;

/** SVG fayl tanlash yoki kodini joylash → ko'rib chiqish → umumiy ikonkalar to'plamiga saqlash */
export function SvgIconUpload({ onUploaded }: { onUploaded: (value: string) => void }) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  const prepared = useMemo(() => (code.trim() ? prepareSvg(code) : null), [code]);
  const svg = prepared && 'svg' in prepared ? prepared.svg : null;
  const preview = useMemo(
    () => (svg ? { uri: svgToDataUri(svg), mono: isMonochromeSvg(svg) } : null),
    [svg],
  );

  const upload = useMutation({
    mutationFn: customIconsApi.create,
    onSuccess: (icon) => {
      const view = toCustomIconView(icon);
      queryClient.setQueryData<CustomIconView[]>(queryKeys.references.customIcons, (old) =>
        old ? [view, ...old.filter((i) => i.id !== view.id)] : old,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.references.customIcons });
      toast.success('Ikonka yuklandi');
      onUploaded(view.value);
    },
    onError: (err) => toast.error('Ikonka yuklanmadi', { description: getErrorMessage(err) }),
  });

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error('Fayl juda katta', { description: 'SVG ikonka 50 KB dan oshmasligi kerak' });
      return;
    }
    setCode(await file.text());
    setName(file.name.replace(/\.svg$/i, '').slice(0, 100));
  };

  return (
    <div className="space-y-2 rounded-md border border-dashed border-border p-2">
      <div className="flex gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".svg,image/svg+xml"
          className="hidden"
          onChange={(e) => void handleFile(e)}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border px-2 text-xs text-foreground cursor-pointer hover:bg-muted"
        >
          <FileUp className="h-3.5 w-3.5" /> SVG fayl tanlash
        </button>
        <Input
          placeholder="Ikonka nomi"
          aria-label="Ikonka nomi"
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            // Enter tashqi kasb formasini yubormasin
            if (e.key === 'Enter') e.preventDefault();
          }}
          className="h-8 text-xs"
        />
      </div>
      <textarea
        aria-label="SVG kodi"
        placeholder={'yoki SVG kodini joylang: <svg viewBox="0 0 24 24">…</svg>'}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        rows={4}
        spellCheck={false}
        className="w-full resize-y rounded-md border border-input bg-background px-2 py-1.5 font-mono text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      />
      {prepared && 'error' in prepared && (
        <p role="alert" className="text-[11px] text-danger">
          {prepared.error}
        </p>
      )}
      {svg && preview && (
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-md bg-primary/10 text-primary">
            <SvgIcon {...preview} className="h-8 w-8" />
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
            <SvgIcon {...preview} className="h-4 w-4" />
          </span>
          <span className="text-[11px] text-muted-foreground">
            {preview.mono ? 'Bir rangli — mavzu rangini oladi' : 'O‘z ranglarida ko‘rinadi'}
          </span>
          <button
            type="button"
            disabled={upload.isPending}
            onClick={() => upload.mutate({ svg, name: name.trim() || undefined })}
            className="ml-auto flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground cursor-pointer hover:bg-primary/90 disabled:opacity-60"
          >
            {upload.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Yuklash va tanlash
          </button>
        </div>
      )}
    </div>
  );
}
