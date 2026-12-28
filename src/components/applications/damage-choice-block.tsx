import { Button } from '@/components/ui/button';
import type { DamageStatus } from '@/types/models';

const DAMAGE_STATUS_OPTIONS: { value: DamageStatus; label: string }[] = [
  { value: 'NONE', label: 'Zarar yo‘q' },
  { value: 'UNKNOWN', label: 'Summasi noma’lum' },
];

export function DamageStatusButtons({
  value,
  onChange,
}: {
  value: DamageStatus | null;
  onChange: (next: DamageStatus | null) => void;
}) {
  return (
    <>
      {DAMAGE_STATUS_OPTIONS.map((opt) => (
        <Button
          key={opt.value}
          type="button"
          size="sm"
          variant={value === opt.value ? 'default' : 'outline'}
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className="h-8 text-xs cursor-pointer"
        >
          {opt.label}
        </Button>
      ))}
    </>
  );
}

interface DamageChoiceBlockProps {
  hasAmount: boolean;
  hasTransfer: boolean;
  isEditMode: boolean;
  /** Yangi arizani saqlashga urinilgan */
  showError: boolean;
  value: DamageStatus | null;
  onChange: (next: DamageStatus | null) => void;
}

export function DamageChoiceBlock({
  hasAmount,
  hasTransfer,
  isEditMode,
  showError,
  value,
  onChange,
}: DamageChoiceBlockProps) {
  if (hasAmount) return null;

  let hint: string | null = null;
  if (!value) {
    if (!isEditMode) hint = 'Summani kiriting yoki tanlang';
    else if (!hasTransfer) hint = 'Zarar ko‘rsatilmagan';
  }

  return (
    <div
      data-damage-choice
      data-focus-section="damage"
      className="flex flex-wrap items-center gap-2 px-5 sm:px-6 py-3 border-t border-border/50 text-xs"
    >
      <span className="font-semibold text-foreground">
        Zarar{!isEditMode && <span className="text-danger"> *</span>}:
      </span>
      <DamageStatusButtons value={value} onChange={onChange} />
      {value && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange(null)}
          className="h-8 text-xs cursor-pointer"
        >
          Tozalash
        </Button>
      )}
      {hint && (
        <span
          className={showError && !isEditMode ? 'text-danger font-medium' : 'text-muted-foreground'}
        >
          {hint}
        </span>
      )}
    </div>
  );
}
