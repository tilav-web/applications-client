import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Calendar, GitBranch, Loader2, Plus, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { usePermissions } from '@/hooks/use-permissions';
import { applicationsApi } from '@/lib/api';
import type { ApplicationChainItem, ApplicationRepeatType } from '@/types/models';

const EMPTY_CHAIN_ITEMS: ApplicationChainItem[] = [];

const REPEAT_BADGE: Record<ApplicationRepeatType, { label: string; cls: string }> = {
  PRIMARY: {
    label: 'Birlamchi',
    cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  },
  REPEAT: {
    label: 'Takroriy',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
  DUPLICATE: {
    label: 'Dublikat',
    cls: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
  },
  SUPPLEMENTAL: {
    label: 'Qo‘shimcha',
    cls: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
  },
};

const formatDate = (d?: string | null) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return d;
  }
};

interface ApplicationChainCardProps {
  applicationId: string;
}

export function ApplicationChainCard({ applicationId }: ApplicationChainCardProps) {
  const navigate = useNavigate();
  const { canWrite } = usePermissions();

  const { data: chain, isLoading } = useQuery({
    queryKey: ['application-chain', applicationId],
    queryFn: () => applicationsApi.getChain(applicationId),
    enabled: Boolean(applicationId),
    staleTime: 30 * 1000,
  });

  const items = chain?.items ?? EMPTY_CHAIN_ITEMS;

  return (
    <Card className="py-0 gap-0 border-border/80 bg-card shadow-2xs overflow-hidden">
      <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold text-foreground truncate">Murojaat zanjiri</span>
        </div>
        {items.length > 1 && (
          <Badge variant="secondary" className="text-[10px] font-mono shrink-0">
            {items.length} ta
          </Badge>
        )}
      </div>

      <CardContent className="p-4 space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-3 text-xs text-muted-foreground gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Yuklanmoqda...
          </div>
        ) : items.length <= 1 ? (
          <p className="text-xs text-muted-foreground">
            Takroriy, dublikat yoki qo‘shimcha murojaat bog‘lanmagan.
          </p>
        ) : (
          <div className="relative pl-4 space-y-2 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
            {items.map((item) => {
              const isCurrent = item.id === applicationId;
              const badge = REPEAT_BADGE[item.repeat_type] || REPEAT_BADGE.PRIMARY;
              return (
                <div
                  key={item.id}
                  data-nav-to={isCurrent ? undefined : `/applications/${item.id}`}
                  onClick={() => {
                    if (!isCurrent) navigate(`/applications/${item.id}`);
                  }}
                  className={`relative rounded-lg border p-2.5 transition-all ${
                    isCurrent
                      ? 'border-primary bg-primary/5'
                      : 'border-border/70 bg-background/80 hover:border-primary/50 hover:bg-muted/30 cursor-pointer'
                  }`}
                >
                  <span
                    className={`absolute -left-[15px] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-card ${
                      isCurrent
                        ? 'bg-primary ring-2 ring-primary/30'
                        : item.repeat_type === 'PRIMARY'
                          ? 'bg-emerald-500'
                          : item.repeat_type === 'REPEAT'
                            ? 'bg-amber-500'
                            : item.repeat_type === 'DUPLICATE'
                              ? 'bg-purple-500'
                              : 'bg-blue-500'
                    }`}
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-mono text-[11px] font-bold text-foreground">
                          #{item.repeat_sequence}
                        </span>
                        <Badge variant="outline" className={`text-[10px] py-0 px-1.5 ${badge.cls}`}>
                          {badge.label}
                        </Badge>
                        {isCurrent && (
                          <Badge className="text-[10px] py-0 px-1.5 bg-primary text-primary-foreground">
                            Joriy
                          </Badge>
                        )}
                      </div>
                      <div className="font-mono text-xs font-bold text-primary truncate">
                        {item.application_number || 'Raqamsiz'}
                      </div>
                    </div>
                    {!isCurrent && (
                      <ArrowUpRight className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {formatDate(item.date)}
                    </span>
                    <span>&bull;</span>
                    <span className="truncate">{item.status_name}</span>
                  </div>

                  {item.repeat_reason && (
                    <p className="mt-1 text-[11px] text-foreground/85 italic line-clamp-2">
                      «{item.repeat_reason}»
                    </p>
                  )}

                  {item.is_review_terminated && (
                    <div className="mt-1.5 flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                      <ShieldAlert className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        Ko‘rib chiqish tugatilgan
                        {item.termination_note ? ` — ${item.termination_note}` : ''}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {canWrite && (
          <div className="grid grid-cols-3 gap-1.5 pt-1 print:hidden">
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-nav-to={`/applications/create?parentId=${applicationId}&repeatType=REPEAT`}
              onClick={() =>
                navigate(`/applications/create?parentId=${applicationId}&repeatType=REPEAT`)
              }
              className="h-7 px-1.5 text-[11px] gap-0.5 border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer"
            >
              <Plus className="h-3 w-3 shrink-0" />
              <span className="truncate">Takroriy</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-nav-to={`/applications/create?parentId=${applicationId}&repeatType=DUPLICATE`}
              onClick={() =>
                navigate(`/applications/create?parentId=${applicationId}&repeatType=DUPLICATE`)
              }
              className="h-7 px-1.5 text-[11px] gap-0.5 border-purple-500/40 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 cursor-pointer"
            >
              <Plus className="h-3 w-3 shrink-0" />
              <span className="truncate">Dublikat</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-nav-to={`/applications/create?parentId=${applicationId}&repeatType=SUPPLEMENTAL`}
              onClick={() =>
                navigate(`/applications/create?parentId=${applicationId}&repeatType=SUPPLEMENTAL`)
              }
              className="h-7 px-1.5 text-[11px] gap-0.5 border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 cursor-pointer"
            >
              <Plus className="h-3 w-3 shrink-0" />
              <span className="truncate">Qo‘shimcha</span>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
