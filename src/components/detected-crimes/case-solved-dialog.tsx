import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface CaseSolvedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** true — aniqlangan qilish, aks holda aniqlangandan qaytarish */
  solved?: boolean;
  /** Tanlangan jinoyat ishlari soni */
  count: number;
  isLoading: boolean;
  onConfirm: () => void;
}

export function CaseSolvedDialog({
  open,
  onOpenChange,
  solved = false,
  count,
  isLoading,
  onConfirm,
}: CaseSolvedDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={solved ? 'Aniqlangan qilish' : 'Aniqlangandan qaytarish'}
      description={
        solved
          ? `${count.toLocaleString()} ta jinoyat ishi «Aniqlangan» qilinsinmi? Ular «Aniqlangan jinoyatlar»da ham ko‘rinadi.`
          : `${count.toLocaleString()} ta jinoyat ishi aniqlangandan qaytarilsinmi? Qo‘shimcha ma’lumotlar (choralar, dalillar) o‘chmaydi, qayta belgilansa tiklanadi.`
      }

      confirmText={solved ? 'Ha, aniqlangan' : 'Ha, qaytarish'}
      isLoading={isLoading}
      requireConfirmText={count >= 50 ? String(count) : undefined}
      onConfirm={onConfirm}
    />
  );
}
