import { AlertTriangle, Trash2 } from 'lucide-react';
import * as React from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'destructive' | 'default';
  onConfirm: () => void;
  isLoading?: boolean;
  /** Katta ommaviy o'chirishlarda aniq matn/sonni kiritishni talab qilish (masalan: "5319") */
  requireConfirmText?: string;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = 'Ha, davom etish',
  cancelText = 'Bekor qilish',
  variant = 'default',
  onConfirm,
  isLoading = false,
  requireConfirmText,
}: ConfirmDialogProps) {
  const isDestructive = variant === 'destructive';
  const [typedText, setTypedText] = React.useState('');

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setTypedText('');
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  const expected = requireConfirmText?.trim();
  const isConfirmLocked = Boolean(expected) && typedText.trim() !== expected;

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="sm:max-w-[500px]">
        <AlertDialogHeader className="gap-3">
          <div className="flex items-start gap-3.5">
            <div
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-xs',
                isDestructive
                  ? 'bg-red-500/10 text-red-600 dark:bg-red-500/20 dark:text-red-400'
                  : 'bg-primary/10 text-primary dark:bg-primary/20',
              )}
            >
              {isDestructive ? (
                <Trash2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>

            <div className="space-y-1.5 flex-1">
              <AlertDialogTitle className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {description}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        {expected && (
          <div className="mt-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 p-3 space-y-2">
            <p className="text-xs text-red-800 dark:text-red-300 leading-relaxed">
              Ommaviy amalni tasdiqlash uchun quyidagi maydonga{' '}
              <strong className="font-mono font-bold select-all px-1 py-0.5 rounded bg-red-100 dark:bg-red-900/50">
                {expected}
              </strong>{' '}
              qiymatini aynan kiriting:
            </p>
            <Input
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={expected}
              autoComplete="off"
              className="h-9 text-sm font-mono bg-background"
            />
          </div>
        )}

        <AlertDialogFooter className="mt-3">
          <AlertDialogCancel
            disabled={isLoading}
            className="text-xs sm:text-sm h-10 px-4 font-medium cursor-pointer"
            onClick={() => handleOpenChange(false)}
          >
            {cancelText}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isLoading || isConfirmLocked}
            onClick={(e) => {
              e.preventDefault();
              if (isConfirmLocked) return;
              onConfirm();
            }}
            className={cn(
              'text-xs sm:text-sm h-10 px-5 font-semibold shadow-md transition-all cursor-pointer',
              isDestructive
                ? buttonVariants({ variant: 'destructive' })
                : buttonVariants({ variant: 'default' }),
            )}
          >
            {isLoading ? 'Bajarilmoqda...' : confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
