import { Button } from '@/components/ui/button';
import { formatAmountInput } from '@/lib/formatters';

import type { DamageSuggestion } from './use-damage-suggestion';

const CURRENCY_LABELS: Record<DamageSuggestion['currency'], string> = {
  UZS: 'so‘m',
  USD: 'dollar',
  EUR: 'yevro',
  RUB: 'rubl',
};

export function DamageSuggestionLine({
  suggestion,
  onAccept,
  onDismiss,
}: {
  suggestion: DamageSuggestion;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-xs"
    >
      <span className="text-foreground">
        Matnda {formatAmountInput(suggestion.amount)} {CURRENCY_LABELS[suggestion.currency]} bor.
        Zararga qo‘shilsinmi?
      </span>
      <Button type="button" size="sm" onClick={onAccept} className="h-7 text-xs cursor-pointer">
        Qo‘shish
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={onDismiss}
        className="h-7 text-xs cursor-pointer"
      >
        Yo‘q
      </Button>
    </div>
  );
}
