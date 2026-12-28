import { shouldWarnCardNumber } from '@/lib/card-luhn';

/** Qo'lda kiritilgan karta ostidagi ogohlantirish; saqlashni to'smaydi. */
export function CardNumberWarning({ value }: { value: string | null | undefined }) {
  if (!shouldWarnCardNumber(value)) return null;
  return (
    <p className="text-[10.5px] font-medium text-warning">
      Karta raqamida xato bo‘lishi mumkin, tekshiring
    </p>
  );
}
