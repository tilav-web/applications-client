import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Pencil,
  PlusCircle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { memo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useShallow } from 'zustand/react/shallow';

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
import { isSafeInternalAgentRoute } from '@/lib/agent/action-executor';
import {
  canUserExecuteProposal,
  executeConfirmedAgentProposal,
} from '@/lib/agent/mutation-executor';
import type { ActionProposal } from '@/lib/agent/site-manifest';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

function getMutationMeta(proposal: ActionProposal): {
  label: string;
  confirmLabel: string;
  badgeClass: string;
  isDestructive: boolean;
  isHighRisk: boolean;
} {
  const kind = proposal.mutation_kind;
  const isDestructive = kind === 'delete';
  const isHighRisk =
    isDestructive ||
    proposal.risk_level === 'high' ||
    proposal.entity_type === 'user' ||
    proposal.entity_type === 'ip_block';

  if (kind === 'delete') {
    return {
      label: "O'CHIRISH",
      confirmLabel: "O'chirishni tasdiqlash",
      badgeClass: 'bg-destructive/15 text-destructive border-destructive/35',
      isDestructive: true,
      isHighRisk: true,
    };
  }
  if (kind === 'create') {
    return {
      label: 'YARATISH / SAQLASH',
      confirmLabel: 'Saqlashni tasdiqlash',
      badgeClass: 'bg-primary/15 text-primary border-primary/35',
      isDestructive: false,
      isHighRisk,
    };
  }
  if (kind === 'status_change') {
    return {
      label: "STATUS O'ZGARTIRISH",
      confirmLabel: "O'zgarishni tasdiqlash",
      badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/35',
      isDestructive: false,
      isHighRisk,
    };
  }
  if (kind === 'admin_action' || kind === 'bulk_action') {
    return {
      label: 'ADMIN AMALI',
      confirmLabel: 'Amalni tasdiqlash',
      badgeClass: 'bg-destructive/15 text-destructive border-destructive/35',
      isDestructive: true,
      isHighRisk: true,
    };
  }
  return {
    label: 'TAHRIRLASH',
    confirmLabel: "O'zgarishni tasdiqlash",
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/35',
    isDestructive: false,
    isHighRisk,
  };
}

/**
 * Mandatory Human-in-the-Loop confirmation dialog for every AI-proposed mutation
 * (create save, update, status change, delete, user management, IP block).
 * Never auto-confirms — requires an explicit user button click and re-verifies RBAC.
 */
export const ConfirmAgentActionDialog = memo(function ConfirmAgentActionDialog() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { isAuthenticated, userRole, isRoot } = useAuthStore(
    useShallow((s) => ({
      isAuthenticated: s.isAuthenticated,
      userRole: s.user?.role ?? null,
      isRoot: s.user?.is_root === true,
    })),
  );

  const { pendingProposal, setPendingProposal } = useAgentHudStore(
    useShallow((s) => ({
      pendingProposal: s.pendingProposal,
      setPendingProposal: s.setPendingProposal,
    })),
  );

  const [submitting, setSubmitting] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);

  if (!pendingProposal) {
    return null;
  }

  const meta = getMutationMeta(pendingProposal);
  const perm = canUserExecuteProposal(pendingProposal, isAuthenticated, userRole, isRoot);

  const handleClose = () => {
    if (submitting) return;
    setExecError(null);
    setPendingProposal(null);
  };

  const handleConfirm = async () => {
    if (submitting || !perm.allowed) return;
    setSubmitting(true);
    setExecError(null);
    try {
      const outcome = await executeConfirmedAgentProposal(pendingProposal, {
        isAuthenticated,
        userRole,
        isRoot,
        queryClient,
        navigate: (to) => {
          if (isSafeInternalAgentRoute(to)) {
            void navigate(to);
          }
        },
      });
      if (!outcome.ok) {
        setExecError(outcome.message);
        toast.error(outcome.message);
        return;
      }
      toast.success(outcome.message);
      const nextRoute = pendingProposal.target_route;
      setPendingProposal(null);
      if (nextRoute && isSafeInternalAgentRoute(nextRoute)) {
        void navigate(nextRoute);
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Amalni bajarishda xatolik yuz berdi.');
      setExecError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const KindIcon =
    pendingProposal.mutation_kind === 'delete'
      ? Trash2
      : pendingProposal.mutation_kind === 'create'
        ? PlusCircle
        : Pencil;

  return (
    <Dialog
      open={Boolean(pendingProposal)}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent
        className="sm:max-w-lg p-5 gap-4"
        onInteractOutside={(e) => {
          if (submitting) e.preventDefault();
        }}
      >
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <Badge
              variant="outline"
              className={cn('gap-1 text-[10px] font-semibold tracking-wide', meta.badgeClass)}
            >
              <KindIcon className="h-3 w-3" />
              {meta.label}
            </Badge>
            <Badge variant="secondary" className="text-[10px] font-mono">
              {pendingProposal.entity_type}
            </Badge>
            {meta.isHighRisk && (
              <Badge
                variant="outline"
                className="text-[10px] border-destructive/40 text-destructive bg-destructive/5"
              >
                Yuqori xavf
              </Badge>
            )}
          </div>
          <DialogTitle className="text-base font-semibold leading-snug">
            {pendingProposal.title}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
            {pendingProposal.summary}
          </DialogDescription>
        </DialogHeader>

        {meta.isHighRisk && (
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Diqqat! Ushbu amal bazadagi muhim ma&apos;lumotlarga bevosita ta&apos;sir qiladi va
              audit jurnalida sizning nomingizdan qayd etiladi. Faqat ishonchingiz komil bo&apos;lsa
              tasdiqlang.
            </span>
          </div>
        )}

        {pendingProposal.diff.length > 0 && (
          <div className="rounded-lg border border-border/80 overflow-hidden">
            <div className="bg-muted/40 px-3 py-1.5 text-[11px] font-semibold text-muted-foreground border-b border-border/70">
              Kutilayotgan o&apos;zgarishlar (Oldin → Keyin)
            </div>
            <div className="divide-y divide-border/60 max-h-56 overflow-y-auto">
              {pendingProposal.diff.map((row) => (
                <div
                  key={`${row.field}-${row.label}`}
                  className="px-3 py-2 text-xs grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-1.5 items-start"
                >
                  <span className="font-medium text-muted-foreground truncate" title={row.label}>
                    {row.label}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 break-words">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground line-through">
                      {row.before ?? '—'}
                    </span>
                    <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[11px] font-medium',
                        meta.isDestructive
                          ? 'bg-destructive/15 text-destructive'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                      )}
                    >
                      {row.after ?? "O'chiriladi"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!perm.allowed && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{perm.reason || 'Sizning rolingizda bu amalni tasdiqlash taqiqlangan.'}</span>
          </div>
        )}

        {execError && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{execError}</span>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={submitting}
            className="cursor-pointer"
          >
            Bekor qilish
          </Button>
          <Button
            type="button"
            variant={meta.isDestructive ? 'destructive' : 'default'}
            onClick={() => void handleConfirm()}
            disabled={submitting || !perm.allowed}
            className="gap-1.5 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {meta.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});
