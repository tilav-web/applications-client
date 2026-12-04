import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, FileText, Link2, Loader2, Search, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import { criminalCasesApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Application } from '@/types/models';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  criminalCaseId: string;
  caseNumber?: string | null;
  alreadyLinkedIds: string[];
  onLinked: () => void;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function LinkApplicationsDialog({
  open,
  onOpenChange,
  criminalCaseId,
  caseNumber,
  alreadyLinkedIds,
  onLinked,
}: Props) {
  const [tab, setTab] = useState<'suggested' | 'search'>('suggested');
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounce(searchText, 300);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: suggested = [], isLoading: isLoadingSuggested } = useQuery({
    queryKey: ['criminal-case-suggestions', criminalCaseId],
    queryFn: () => criminalCasesApi.getSuggestedApplications(criminalCaseId),
    enabled: open && Boolean(criminalCaseId),
  });

  const { data: searched = [], isLoading: isLoadingSearch } = useQuery({
    queryKey: ['criminal-case-search-apps', criminalCaseId, debouncedSearch],
    queryFn: () => criminalCasesApi.searchApplications(criminalCaseId, debouncedSearch),
    enabled: open && tab === 'search' && Boolean(criminalCaseId),
  });

  const linkMutation = useMutation({
    mutationFn: (ids: string[]) => criminalCasesApi.linkApplications(criminalCaseId, ids),
    onSuccess: () => {
      toast.success(`${selectedIds.length} ta ariza jinoyat ishiga muvaffaqiyatli biriktirildi`);
      setSelectedIds([]);
      onLinked();
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Arizalarni biriktirishda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const toggleSelect = (appId: string) => {
    setSelectedIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId],
    );
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedIds([]);
      setSearchText('');
    }
    onOpenChange(nextOpen);
  };

  const renderAppRow = (app: Application, reasons?: string[]) => {
    const isAlreadyInThisCase = alreadyLinkedIds.includes(app.id);
    const isLinkedToOther =
      Boolean(app.criminal_case_id) && app.criminal_case_id !== criminalCaseId;
    const isDisabled = isAlreadyInThisCase || isLinkedToOther;
    const isChecked = selectedIds.includes(app.id);

    const cardNum =
      app.card?.card_number ||
      app.transfer?.sender_card?.card_number ||
      app.transfer?.receiver_card?.card_number;

    return (
      <button
        key={app.id}
        type="button"
        disabled={isDisabled}
        onClick={() => !isDisabled && toggleSelect(app.id)}
        className={cn(
          'w-full text-left rounded-xl border p-3 transition-all flex items-start gap-3',
          isDisabled
            ? 'border-border/50 bg-muted/30 opacity-65 cursor-not-allowed'
            : isChecked
              ? 'border-primary bg-primary/5 ring-1 ring-primary/40 cursor-pointer'
              : 'border-border/80 bg-card hover:border-primary/40 hover:bg-muted/40 cursor-pointer',
        )}
      >
        <div
          className={cn(
            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors',
            isChecked
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-input bg-background',
          )}
        >
          {isChecked && <Check className="h-3.5 w-3.5" />}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-primary">
                № {app.application_number || 'Raqamsiz'}
              </span>
              <span className="text-xs font-semibold text-foreground">
                {app.citizen?.full_name || 'Fuqaro ko‘rsatilmagan'}
              </span>
              <span className="text-[11px] text-muted-foreground">{formatShortDate(app.date)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {app.district?.name && (
                <Badge variant="outline" className="text-[10px] font-normal">
                  {app.district.name}
                </Badge>
              )}
              {app.application_status?.name && (
                <Badge variant="secondary" className="text-[10px]">
                  {app.application_status.name}
                </Badge>
              )}
            </div>
          </div>

          {cardNum && (
            <div className="text-[11px] font-mono text-muted-foreground">Karta: {cardNum}</div>
          )}

          {app.description && (
            <p className="line-clamp-2 text-xs text-muted-foreground">{app.description}</p>
          )}

          {reasons && reasons.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {reasons.map((r, i) => (
                <Badge
                  key={i}
                  className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-medium"
                  variant="outline"
                >
                  {r}
                </Badge>
              ))}
            </div>
          )}

          {isAlreadyInThisCase && (
            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Ushbu jinoyat ishiga allaqachon biriktirilgan
            </div>
          )}

          {isLinkedToOther && (
            <div className="flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Boshqa jinoyat ishiga bog‘langan (ЖИ №{' '}
                {app.criminal_case?.case_number || app.criminal_case_id})
              </span>
            </div>
          )}
        </div>
      </button>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Link2 className="h-5 w-5 text-primary" />
            <span>Jinoyat ishiga arizalarni biriktirish</span>
            {caseNumber && (
              <Badge variant="outline" className="font-mono text-xs">
                ЖИ № {caseNumber}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Bir nechta arizani tanlab biriktirishingiz mumkin. Biriktirilgan yopilmagan arizalarning
            holati avtomatik ravishda <strong>«Jinoyat ishi qo‘zg‘atildi»</strong> ga o‘tadi va
            qaror raqamiga ЖИ рақами yoziladi.
          </DialogDescription>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-border pb-2">
          <button
            type="button"
            onClick={() => setTab('suggested')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
              tab === 'suggested'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Tavsiya etilgan arizalar</span>
            <Badge
              variant="secondary"
              className={cn(
                'text-[10px] px-1.5 py-0',
                tab === 'suggested' ? 'bg-primary-foreground/20 text-primary-foreground' : '',
              )}
            >
              {suggested.length}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => setTab('search')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
              tab === 'search'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Barcha arizalardan qidirish</span>
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
          {tab === 'suggested' ? (
            isLoadingSuggested ? (
              <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Mos arizalar tahlil qilinmoqda...</span>
              </div>
            ) : suggested.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center space-y-2">
                <FileText className="h-8 w-8 text-muted-foreground/40" />
                <p className="text-sm font-medium text-foreground">
                  Avtomatik mos kelgan ariza topilmadi
                </p>
                <p className="text-xs text-muted-foreground max-w-md">
                  «Barcha arizalardan qidirish» bo‘limiga o‘tib ariza raqami, F.I.O yoki karta
                  raqami bo‘yicha qo‘lda qidirib topishingiz mumkin.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTab('search')}
                  className="mt-2 gap-1.5"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Qo‘lda qidirishga o‘tish</span>
                </Button>
              </div>
            ) : (
              suggested.map((item) => renderAppRow(item.application, item.match_reasons))
            )
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Ariza raqami, jabrlanuvchi F.I.O (Kirill/Lotin), telefon yoki karta raqami..."
                  className="pl-9 h-10 text-sm"
                  autoFocus
                />
              </div>

              {isLoadingSearch ? (
                <div className="flex items-center justify-center py-10 text-xs text-muted-foreground gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>Qidirilmoqda...</span>
                </div>
              ) : searched.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  Qidiruv bo‘yicha mos arizalar topilmadi
                </div>
              ) : (
                <div className="space-y-2">{searched.map((app) => renderAppRow(app))}</div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border pt-3 flex items-center justify-between gap-2 sm:justify-between">
          <div className="text-xs text-muted-foreground">
            Tanlangan:{' '}
            <span className="font-bold text-foreground">{selectedIds.length} ta ariza</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => handleClose(false)}>
              Bekor qilish
            </Button>
            <Button
              type="button"
              disabled={selectedIds.length === 0 || linkMutation.isPending}
              onClick={() => linkMutation.mutate(selectedIds)}
              className="gap-2"
            >
              {linkMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Biriktirilmoqda...</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span>Biriktirish ({selectedIds.length})</span>
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
