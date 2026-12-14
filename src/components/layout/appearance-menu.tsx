import { Check, Contrast, Monitor, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { memo, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  ACCENT_PRESETS,
  type AccentId,
  previewSwatch,
  type SurfaceStyle,
  type ThemePreference,
} from '@/lib/appearance';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store';

const MODE_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: "Yorug'", icon: Sun },
  { value: 'dark', label: 'Tungi', icon: Moon },
  { value: 'system', label: 'Tizim', icon: Monitor },
];

const SURFACE_OPTIONS: { value: SurfaceStyle; label: string; hint: string }[] = [
  { value: 'tinted', label: 'Rangli', hint: 'Fon va chegaralar tanlangan rangga moslashadi' },
  { value: 'neutral', label: 'Neytral', hint: 'Kulrang fon, rang faqat tugma va belgilarda' },
  {
    value: 'contrast',
    label: 'Kontrast',
    hint: "Yuqori kontrast: aniq chegaralar, to'q qora / oq fon",
  },
];

/** Hue slayderi foni — tusning to'liq doirasi */
const HUE_TRACK =
  'linear-gradient(90deg, oklch(0.65 0.2 0), oklch(0.65 0.2 60), oklch(0.65 0.2 120), oklch(0.65 0.2 180), oklch(0.65 0.2 240), oklch(0.65 0.2 300), oklch(0.65 0.2 360))';

/** Sarlavhadagi "Ko'rinish" tugmasi: rejim, asosiy rang va sirt uslubini tanlash. */
export const AppearanceMenu = memo(function AppearanceMenu() {
  const theme = useAppStore((s) => s.theme);
  const ModeIcon = theme === 'dark' ? Moon : Sun;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-lg text-muted-foreground hover:text-foreground hover:bg-primary/10 h-9 w-9"
          title="Ko'rinish: rejim va ranglar"
          aria-label="Ko'rinish sozlamalari"
        >
          <ModeIcon
            className={cn('h-4 w-4', theme === 'dark' ? 'text-amber-300' : 'text-primary')}
          />
          <span
            aria-hidden
            className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 bg-primary ring-2 ring-background"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[320px] p-0">
        <AppearancePanel />
      </PopoverContent>
    </Popover>
  );
});

export function AppearancePanel({ className }: { className?: string }) {
  const s = useAppStore(
    useShallow((st) => ({
      theme: st.theme,
      themePreference: st.themePreference,
      accent: st.accent,
      customHue: st.customHue,
      surface: st.surface,
      setThemePreference: st.setThemePreference,
      setAccent: st.setAccent,
      setCustomHue: st.setCustomHue,
      setSurface: st.setSurface,
      resetAppearance: st.resetAppearance,
    })),
  );
  const { setCustomHue } = s;
  const onHue = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setCustomHue(Number(e.target.value)),
    [setCustomHue],
  );

  return (
    <div className={cn('flex flex-col text-sm', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-primary" />
          <span className="font-semibold">Ko'rinish</span>
        </div>
        <button
          type="button"
          onClick={s.resetAppearance}
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          title="Standart ko'rinishga qaytarish"
        >
          <RotateCcw className="h-3 w-3" />
          Standart
        </button>
      </div>

      <Section title="Rejim">
        <div role="radiogroup" aria-label="Rejim" className="grid grid-cols-3 gap-1 bg-muted p-1">
          {MODE_OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = s.themePreference === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => s.setThemePreference(value)}
                className={cn(
                  'flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-card text-foreground shadow-sm ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Asosiy rang">
        <div role="radiogroup" aria-label="Asosiy rang" className="grid grid-cols-4 gap-2">
          {ACCENT_PRESETS.map((p) => (
            <Swatch
              key={p.id}
              id={p.id}
              label={p.label}
              color={previewSwatch({ accent: p.id, customHue: s.customHue }, s.theme)}
              active={s.accent === p.id}
              onSelect={s.setAccent}
            />
          ))}
        </div>
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Boshqa rang</span>
            {s.accent === 'custom' && (
              <span className="font-mono text-foreground">{Math.round(s.customHue)}°</span>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={359}
            step={1}
            value={Math.round(s.customHue)}
            onChange={onHue}
            aria-label="Rang tusi"
            className="appearance-hue-slider h-3 w-full cursor-pointer"
            style={{ background: HUE_TRACK }}
          />
        </div>
      </Section>

      <Section title="Sirt uslubi" last>
        <div role="radiogroup" aria-label="Sirt uslubi" className="grid grid-cols-3 gap-1.5">
          {SURFACE_OPTIONS.map(({ value, label, hint }) => {
            const active = s.surface === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                title={hint}
                onClick={() => s.setSurface(value)}
                className={cn(
                  'flex flex-col items-center gap-1 border px-1 py-2 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground',
                )}
              >
                <SurfaceGlyph value={value} />
                {label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          {SURFACE_OPTIONS.find((o) => o.value === s.surface)?.hint}
        </p>
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
  last,
}: {
  title: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div className={cn('px-4 py-3', !last && 'border-b border-border')}>
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      {children}
    </div>
  );
}

function Swatch({
  id,
  label,
  color,
  active,
  onSelect,
}: {
  id: AccentId;
  label: string;
  color: string;
  active: boolean;
  onSelect: (id: AccentId) => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      title={label}
      onClick={() => onSelect(id)}
      className={cn(
        'group flex flex-col items-center gap-1 p-1 text-[10px] transition-colors',
        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <span
        className={cn(
          'flex h-8 w-full items-center justify-center ring-offset-2 ring-offset-popover transition-shadow',
          active ? 'ring-2 ring-foreground/70' : 'group-hover:ring-1 group-hover:ring-border',
        )}
        style={{ background: color }}
      >
        {active && <Check className="h-4 w-4 text-white drop-shadow" />}
      </span>
      {label}
    </button>
  );
}

function SurfaceGlyph({ value }: { value: SurfaceStyle }) {
  if (value === 'contrast') return <Contrast className="h-4 w-4" />;
  return (
    <span className="flex h-4 w-6 border border-current/40">
      <span
        className={cn('w-2', value === 'tinted' ? 'bg-primary/40' : 'bg-muted-foreground/30')}
      />
      <span className={cn('flex-1', value === 'tinted' ? 'bg-primary/15' : 'bg-muted')} />
    </span>
  );
}
