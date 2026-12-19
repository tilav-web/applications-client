import { Check, ChevronDown, Contrast, Monitor, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { memo, useCallback, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  ACCENT_PRESETS,
  type AccentId,
  BG_PRESETS,
  BG_SHADE_MAX,
  BG_SHADE_MIN,
  previewBackground,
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
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[320px] max-h-[calc(100vh-80px)] overflow-y-auto p-0"
      >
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
      bgHue: st.bgHue,
      bgShade: st.bgShade,
      setBgHue: st.setBgHue,
      setBgShade: st.setBgShade,
      setThemePreference: st.setThemePreference,
      setAccent: st.setAccent,
      setCustomHue: st.setCustomHue,
      setSurface: st.setSurface,
      resetAppearance: st.resetAppearance,
    })),
  );
  const { setCustomHue, setBgHue, setBgShade } = s;
  const onHue = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setCustomHue(Number(e.target.value)),
    [setCustomHue],
  );
  const onBgHue = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setBgHue(Number(e.target.value)),
    [setBgHue],
  );
  const onBgShade = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setBgShade(Number(e.target.value)),
    [setBgShade],
  );
  const bgBase = { accent: s.accent, customHue: s.customHue, surface: s.surface };
  // Accordion: bir vaqtda bitta bo'lim ochiq (yopiqlari DOM'ga chizilmaydi)
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setOpenSection((cur) => (cur === id ? null : id)), []);
  const accentLabel =
    s.accent === 'custom'
      ? `Boshqa · ${Math.round(s.customHue)}°`
      : (ACCENT_PRESETS.find((p) => p.id === s.accent)?.label ?? '');
  const bgLabel =
    s.bgHue == null
      ? 'Mos'
      : (BG_PRESETS.find((p) => p.hue === Math.round(s.bgHue ?? -1))?.label ??
        `${Math.round(s.bgHue)}°`);
  const shadeLabel = s.bgShade ? ` · ${s.bgShade > 0 ? '+' : ''}${s.bgShade}` : '';
  const bgPresetActive = BG_PRESETS.some((p) =>
    p.hue === null ? s.bgHue == null : s.bgHue != null && Math.round(s.bgHue) === p.hue,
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

      <Section
        title="Asosiy rang"
        id="accent"
        open={openSection === 'accent'}
        onToggle={toggle}
        summary={
          <SummaryChip
            color={previewSwatch({ accent: s.accent, customHue: s.customHue }, s.theme)}
            label={accentLabel}
          />
        }
      >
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

      <Section
        title="Fon rangi"
        id="bg"
        open={openSection === 'bg'}
        onToggle={toggle}
        summary={
          <SummaryChip
            color={previewBackground({ ...bgBase, bgHue: s.bgHue, bgShade: s.bgShade }, s.theme)}
            label={bgLabel + shadeLabel}
            bordered
          />
        }
      >
        <div role="radiogroup" aria-label="Fon rangi" className="grid grid-cols-5 gap-1.5">
          {BG_PRESETS.map((p) => {
            const active =
              p.hue === null ? s.bgHue == null : s.bgHue != null && Math.round(s.bgHue) === p.hue;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={p.label}
                title={p.hue === null ? 'Asosiy rangga mos' : p.label}
                onClick={() => s.setBgHue(p.hue)}
                className={cn(
                  'group flex flex-col items-center gap-1 p-0.5 text-[10px] transition-colors',
                  active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-full items-center justify-center border border-border ring-offset-2 ring-offset-popover transition-shadow',
                    active
                      ? 'ring-2 ring-foreground/70'
                      : 'group-hover:ring-1 group-hover:ring-border',
                  )}
                  style={{
                    background: previewBackground(
                      { ...bgBase, bgHue: p.hue, bgShade: s.bgShade },
                      s.theme,
                    ),
                  }}
                >
                  {active && <Check className="h-3.5 w-3.5 text-foreground" />}
                </span>
                {p.label}
              </button>
            );
          })}
        </div>
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Boshqa fon tusi</span>
            {s.bgHue != null && !bgPresetActive && (
              <span className="font-mono text-foreground">{Math.round(s.bgHue)}°</span>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={359}
            step={1}
            value={Math.round(s.bgHue ?? s.customHue)}
            onChange={onBgHue}
            aria-label="Fon tusi"
            className="appearance-hue-slider h-3 w-full cursor-pointer"
            style={{ background: HUE_TRACK }}
          />
        </div>
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Fon yorug'ligi</span>
            <span className="font-mono text-foreground">
              {s.bgShade > 0 ? `+${s.bgShade}` : s.bgShade}
            </span>
          </div>
          <input
            type="range"
            min={BG_SHADE_MIN}
            max={BG_SHADE_MAX}
            step={1}
            value={s.bgShade}
            onChange={onBgShade}
            aria-label="Fon yorug'ligi"
            className="appearance-hue-slider h-3 w-full cursor-pointer"
            style={{
              background: `linear-gradient(90deg, ${previewBackground({ ...bgBase, bgHue: s.bgHue, bgShade: BG_SHADE_MIN }, s.theme)}, ${previewBackground({ ...bgBase, bgHue: s.bgHue, bgShade: BG_SHADE_MAX }, s.theme)})`,
            }}
          />
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>To'qroq</span>
            <span>Ochroq</span>
          </div>
        </div>
      </Section>

      <Section
        title="Sirt uslubi"
        id="surface"
        open={openSection === 'surface'}
        onToggle={toggle}
        summary={
          <span className="text-[11px] normal-case tracking-normal text-foreground">
            {SURFACE_OPTIONS.find((o) => o.value === s.surface)?.label}
          </span>
        }
        last
      >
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
  id,
  open,
  onToggle,
  summary,
}: {
  title: string;
  children: React.ReactNode;
  last?: boolean;
  /** Berilsa — bo'lim accordion bo'ladi */
  id?: string;
  open?: boolean;
  onToggle?: (id: string) => void;
  summary?: React.ReactNode;
}) {
  if (!id || !onToggle) {
    return (
      <div className={cn('px-4 py-3', !last && 'border-b border-border')}>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </div>
        {children}
      </div>
    );
  }
  const panelId = `appearance-section-${id}`;
  return (
    <div className={cn(!last && 'border-b border-border')}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onToggle(id)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          {!open && summary}
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </span>
      </button>
      {open && (
        <div id={panelId} className="px-4 pb-3">
          {children}
        </div>
      )}
    </div>
  );
}

function SummaryChip({
  color,
  label,
  bordered,
}: {
  color: string;
  label: string;
  bordered?: boolean;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-foreground">
      <span
        aria-hidden
        className={cn('h-3.5 w-3.5 shrink-0', bordered && 'border border-border')}
        style={{ background: color }}
      />
      <span className="truncate">{label}</span>
    </span>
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
