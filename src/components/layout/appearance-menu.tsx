import {
  Check,
  ChevronDown,
  Contrast,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { memo, useCallback, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from '@/components/ui/sonner';
import { usePermissions } from '@/hooks/use-permissions';
import { fromServer, systemThemeApi } from '@/lib/api/ui-preferences';
import {
  ACCENT_PRESETS,
  type AccentId,
  BG_PRESETS,
  modeForBgColor,
  normalizeHex,
  previewBackground,
  previewSwatch,
  type SurfaceStyle,
  type ThemePreference,
} from '@/lib/appearance';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store';

import { currentSlice, toServer } from './appearance-sync';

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
          <ModeIcon className={cn('h-4 w-4', theme === 'dark' ? 'text-warning' : 'text-primary')} />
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
      customColor: st.customColor,
      surface: st.surface,
      bgColor: st.bgColor,
      setBgColor: st.setBgColor,
      setCustomColor: st.setCustomColor,
      setThemePreference: st.setThemePreference,
      setAccent: st.setAccent,
      setCustomHue: st.setCustomHue,
      setSurface: st.setSurface,
      resetAppearance: st.resetAppearance,
      systemDefaults: st.systemDefaults,
    })),
  );
  const { setCustomHue } = s;
  const onHue = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setCustomHue(Number(e.target.value)),
    [setCustomHue],
  );
  const { isSuperAdmin } = usePermissions();
  // Accordion: bir vaqtda bitta bo'lim ochiq (yopiqlari DOM'ga chizilmaydi)
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setOpenSection((cur) => (cur === id ? null : id)), []);

  const accentInput = { accent: s.accent, customHue: s.customHue, customColor: s.customColor };
  const accentSwatch = previewSwatch(accentInput, s.theme);
  const accentLabel =
    s.accent === 'custom'
      ? (s.customColor ?? `Boshqa · ${Math.round(s.customHue)}°`)
      : (ACCENT_PRESETS.find((p) => p.id === s.accent)?.label ?? '');
  const autoBg = previewBackground({ ...accentInput, surface: s.surface }, s.theme);
  const bgPreset = BG_PRESETS.find((p) => p.hex === s.bgColor);
  const bgLabel = bgPreset ? bgPreset.label : (s.bgColor ?? 'Mos');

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
            const active = !s.bgColor && s.themePreference === value;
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
        {s.bgColor && (
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            Fon rangi tanlangan — matn rangi fonga qarab avtomatik. Rejimni bossangiz fon standartga
            qaytadi.
          </p>
        )}
      </Section>

      <Section
        title="Asosiy rang"
        id="accent"
        open={openSection === 'accent'}
        onToggle={toggle}
        summary={<SummaryChip color={accentSwatch} label={accentLabel} />}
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
            <span>Boshqa rang (tus)</span>
            {s.accent === 'custom' && !s.customColor && (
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
        <ColorField
          label="Istalgan rang"
          value={s.accent === 'custom' ? s.customColor : null}
          fallback={toHexFallback(s.customColor, '#2563EB')}
          onChange={s.setCustomColor}
        />
      </Section>

      <Section
        title="Fon rangi"
        id="bg"
        open={openSection === 'bg'}
        onToggle={toggle}
        summary={<SummaryChip color={s.bgColor ?? autoBg} label={bgLabel} bordered />}
      >
        <div role="radiogroup" aria-label="Fon rangi" className="grid grid-cols-5 gap-1.5">
          {BG_PRESETS.map((p) => {
            const active = p.hex === s.bgColor;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={p.label}
                title={p.hex ? `${p.label} · ${p.hex}` : 'Standart: asosiy rangga mos'}
                onClick={() => s.setBgColor(p.hex)}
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
                  style={{ background: p.hex ?? autoBg }}
                >
                  {active && (
                    <Check
                      className="h-3.5 w-3.5 drop-shadow"
                      style={{
                        color: p.hex && modeForBgColor(p.hex) === 'light' ? '#111' : '#fff',
                      }}
                    />
                  )}
                  {!p.hex && !active && <span className="text-[9px] text-muted-foreground">A</span>}
                </span>
                <span className="w-full truncate text-center">{p.label}</span>
              </button>
            );
          })}
        </div>
        <ColorField
          label="Istalgan fon rangi"
          value={s.bgColor}
          fallback={toHexFallback(s.bgColor, s.theme === 'dark' ? '#111827' : '#F8FAFC')}
          onChange={s.setBgColor}
        />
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
        last={!isSuperAdmin}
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

      {isSuperAdmin && (
        <Section
          title="Tizim mavzusi"
          id="system"
          open={openSection === 'system'}
          onToggle={toggle}
          summary={
            <span className="text-[11px] normal-case tracking-normal text-foreground">
              {s.systemDefaults ? "O'rnatilgan" : "Yo'q"}
            </span>
          }
          last
        >
          <SystemThemeControls hasSystem={Boolean(s.systemDefaults)} />
        </Section>
      )}
    </div>
  );
}

/** SUPER_ADMIN: joriy ko'rinishni butun tizim uchun standart qilish. */
function SystemThemeControls({ hasSystem }: { hasSystem: boolean }) {
  const [applyToAll, setApplyToAll] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const res = await systemThemeApi.set(toServer(currentSlice()), applyToAll);
      useAppStore.getState().setSystemDefaults(fromServer(res.theme));
      toast.success('Tizim mavzusi saqlandi', {
        description: applyToAll
          ? `${res.reset_users} ta hodimning shaxsiy ko'rinishi tozalandi — keyingi kirishda yangi mavzu`
          : "Shaxsiy sozlamasi yo'q hodimlar va «Standart» tugmasi shu mavzuni ishlatadi",
      });
      setConfirmOpen(false);
      setApplyToAll(false);
    } catch (err) {
      toast.error('Saqlab bo‘lmadi', { description: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      await systemThemeApi.clear();
      useAppStore.getState().setSystemDefaults(null);
      toast.success("Tizim mavzusi o'chirildi");
    } catch (err) {
      toast.error('O‘chirib bo‘lmadi', { description: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <p className="text-[11px] leading-snug text-muted-foreground">
        Hozir ekranda turgan ko'rinish (rang, fon, rejim) butun tizim uchun standart bo'ladi. O'z
        sozlamasi yo'q hodimlar va «Standart» tugmasi shu mavzuni ishlatadi.
      </p>
      <label className="flex items-start gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          checked={applyToAll}
          onChange={(e) => setApplyToAll(e.target.checked)}
          className="mt-0.5"
        />
        <span>Barcha hodimlarga hozir qo'llash (shaxsiy sozlamalari tozalanadi)</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="h-8 text-xs"
          disabled={busy}
          onClick={() => (applyToAll ? setConfirmOpen(true) : void save())}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          Tizim standarti qilish
        </Button>
        {hasSystem && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            disabled={busy}
            onClick={() => void clear()}
          >
            O'chirish
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Barcha hodimlarga qo'llash"
        description="Barcha hodimlarning shaxsiy ko'rinish sozlamalari tozalanadi va ular keyingi kirishda tizim mavzusini ko'radi. Davom etasizmi?"
        variant="destructive"
        isLoading={busy}
        onConfirm={() => void save()}
      />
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

function toHexFallback(v: string | null | undefined, fallback: string): string {
  return normalizeHex(v) ?? fallback;
}

/** Ixtiyoriy HEX rang: tizim rang tanlagichi + qo'lda kiritish. */
function ColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string | null;
  fallback: string;
  onChange: (hex: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value ?? '';
  return (
    <div className="mt-3">
      <div className="mb-1.5 text-[11px] text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value ?? fallback}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          aria-label={label}
          className="h-8 w-10 shrink-0 cursor-pointer border border-border bg-transparent p-0"
        />
        <input
          type="text"
          inputMode="text"
          spellCheck={false}
          maxLength={7}
          placeholder="#RRGGBB"
          value={shown}
          onChange={(e) => {
            let v = e.target.value.trim();
            if (v && !v.startsWith('#')) v = `#${v}`;
            setDraft(v);
            const hex = normalizeHex(v);
            if (hex) onChange(hex);
          }}
          onBlur={() => setDraft(null)}
          className="h-8 w-full min-w-0 border border-input bg-background px-2 font-mono text-xs uppercase text-foreground outline-none focus:border-primary"
        />
      </div>
    </div>
  );
}
