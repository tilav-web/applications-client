import { getNightShiftDates } from '@/lib/application-date';
import { formatDateDMY } from '@/lib/date';

interface ApplicationDateQuickPickProps {
  value: string;
  onSelect: (date: string) => void;
}

/** Tungi navbatda (09:00 gacha) "Bugun" / "Kecha" tugmalari. Sana o'zi hech qachon o'zgarmaydi. */
export function ApplicationDateQuickPick({ value, onSelect }: ApplicationDateQuickPickProps) {
  const dates = getNightShiftDates(new Date());
  if (!dates) return null;

  const options = [
    { label: 'Bugun', date: dates.today },
    { label: 'Kecha', date: dates.yesterday },
  ];

  return (
    <div className="flex items-center gap-1">
      {options.map((option) => {
        const selected = value === option.date;
        return (
          <button
            key={option.label}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(option.date)}
            className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            {option.label} {formatDateDMY(option.date).slice(0, 5)}
          </button>
        );
      })}
    </div>
  );
}
