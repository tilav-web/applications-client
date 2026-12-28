export interface TransferDateWarningInput {
  transferDate?: string;
  amount?: string;
  victimCardNumber?: string;
  receiverCardNumber?: string;
}

/** O'tkazma sanasi bo'yicha ogohlantirish matni (saqlashni to'smaydi). */
export function getTransferDateWarning(
  entry: TransferDateWarningInput,
  applicationDate: string,
): string | null {
  if (!entry.transferDate) {
    const started = Boolean(entry.amount || entry.victimCardNumber || entry.receiverCardNumber);
    return started ? 'Sana kiritilmagan' : null;
  }
  if (applicationDate && entry.transferDate > applicationDate) {
    return 'O‘tkazma sanasi ariza sanasidan keyin';
  }
  return null;
}
