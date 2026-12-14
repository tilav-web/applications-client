import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Pin,
  ShieldAlert,
  User,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { toast } from '@/components/ui/sonner';
import { copyTextToClipboard } from '@/lib/clipboard';
import { cn } from '@/lib/utils';
import type { IGraphNode, LinkedApplicationInfo } from '@/types/models';

import { SCHEMA_NODE_HEADER_HEIGHT, SCHEMA_NODE_WIDTH } from './schema-diagram-layout';
import {
  formatCardHeaderTitle,
  formatCompactSum,
  formatFullSum,
  formatShortDate,
  getRoleVisualConfig,
  isNonCardNode,
} from './schema-diagram-theme';

interface SchemaDiagramNodeCardProps {
  node: IGraphNode;
  x: number;
  y: number;
  isExpanded: boolean;
  isPinned: boolean;
  isHovered: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  isSearchMatch: boolean;
  isDragging: boolean;
  hasIncoming: boolean;
  hasOutgoing: boolean;
  onMouseEnter: (nodeId: string) => void;
  onMouseLeave: (nodeId: string) => void;
  onTogglePin: (nodeId: string) => void;
  onOpenDetails: (node: IGraphNode) => void;
  onStartDrag: (nodeId: string, clientX: number, clientY: number) => void;
}

export const SchemaDiagramNodeCard: React.FC<SchemaDiagramNodeCardProps> = React.memo(
  ({
    node,
    x,
    y,
    isExpanded,
    isPinned,
    isHovered,
    isHighlighted,
    isDimmed,
    isSearchMatch,
    isDragging,
    hasIncoming,
    hasOutgoing,
    onMouseEnter,
    onMouseLeave,
    onTogglePin,
    onOpenDetails,
    onStartDrag,
  }) => {
    const navigate = useNavigate();
    const [copied, setCopied] = useState(false);
    const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
    const didDragRef = useRef(false);
    const copyTimerRef = useRef<number | null>(null);
    const activePointerCleanupRef = useRef<(() => void) | null>(null);

    useEffect(() => {
      return () => {
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
          copyTimerRef.current = null;
        }
        activePointerCleanupRef.current?.();
        activePointerCleanupRef.current = null;
      };
    }, []);

    const visual = getRoleVisualConfig(node);
    const nonCard = isNonCardNode(node);
    const title = formatCardHeaderTitle(node);
    const linkedApps = node.linkedApplications || [];
    const appsCount = linkedApps.length || node.reportsCount || 0;

    const dossierRoute = node.id.startsWith('ident__')
      ? `/dossier/identifier/${node.id.replace(/^ident__/, '')}`
      : !nonCard && /^[0-9a-f-]{36}$/i.test(node.id)
        ? `/cards/${node.id}`
        : null;

    const handleCopy = (e: React.MouseEvent) => {
      e.stopPropagation();
      void copyTextToClipboard(node.cardNumber.replace(/\s+/g, '')).then((ok) => {
        if (!ok) {
          toast.error('Nusxa olib bo‘lmadi');
          return;
        }
        setCopied(true);
        toast.success('Karta raqami nusxalandi');
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopied(false);
        }, 1800);
      });
    };

    const handleHeaderPointerDown = (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      activePointerCleanupRef.current?.();
      pointerDownRef.current = { x: e.clientX, y: e.clientY };
      didDragRef.current = false;

      const startX = e.clientX;
      const startY = e.clientY;

      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleCancel);
        if (activePointerCleanupRef.current === cleanup) {
          activePointerCleanupRef.current = null;
        }
      };

      const handleMove = (ev: PointerEvent) => {
        if (didDragRef.current) return;
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (dist > 4) {
          didDragRef.current = true;
          cleanup();
          onStartDrag(node.id, startX, startY);
        }
      };

      const handleUp = () => {
        cleanup();
        if (!didDragRef.current) {
          onTogglePin(node.id);
        }
        pointerDownRef.current = null;
      };

      const handleCancel = () => {
        cleanup();
        pointerDownRef.current = null;
      };

      activePointerCleanupRef.current = cleanup;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleCancel);
    };

    const zIndexClass = isDragging
      ? 'z-50'
      : isHovered
        ? 'z-40'
        : isPinned
          ? 'z-30'
          : isSearchMatch || isHighlighted
            ? 'z-20'
            : 'z-10';

    return (
      <div
        data-schema-node-id={node.id}
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width: SCHEMA_NODE_WIDTH,
        }}
        onMouseEnter={() => onMouseEnter(node.id)}
        onMouseLeave={() => onMouseLeave(node.id)}
        className={cn(
          'rounded-md bg-white dark:bg-card border transition-[box-shadow,opacity,border-color] duration-150 select-none',
          zIndexClass,
          isDimmed ? 'opacity-25 dark:opacity-40' : 'opacity-100',
          isExpanded
            ? 'shadow-xl ring-1 ring-primary/30 border-border'
            : isSearchMatch
              ? 'shadow-md ring-2 ring-primary border-primary'
              : isHighlighted
                ? 'shadow-md border-primary/60'
                : 'shadow-xs border-[#d2d6de] dark:border-border hover:border-primary/50',
          isDragging && 'cursor-grabbing shadow-2xl ring-2 ring-primary/50',
        )}
      >
        {/* Chap ulanish porti (Incoming) */}
        {hasIncoming && (
          <span
            aria-hidden="true"
            style={{
              top: SCHEMA_NODE_HEADER_HEIGHT / 2 - 4,
              backgroundColor: isHighlighted || isExpanded ? visual.accentColor : undefined,
            }}
            className={cn(
              'absolute -left-[5px] h-2.5 w-2.5 rounded-full border-2 border-white dark:border-card pointer-events-none transition-colors',
              !(isHighlighted || isExpanded) && 'bg-slate-400 dark:bg-slate-500',
            )}
          />
        )}

        {/* O'ng ulanish porti (Outgoing) */}
        {hasOutgoing && (
          <span
            aria-hidden="true"
            style={{
              top: SCHEMA_NODE_HEADER_HEIGHT / 2 - 4,
              backgroundColor: isHighlighted || isExpanded ? visual.accentColor : undefined,
            }}
            className={cn(
              'absolute -right-[5px] h-2.5 w-2.5 rounded-full border-2 border-white dark:border-card pointer-events-none transition-colors',
              !(isHighlighted || isExpanded) && 'bg-slate-400 dark:bg-slate-500',
            )}
          />
        )}

        {/* 1-QATOR (HAR DOIM KO'RINADIGAN IXCHAM SARLAVHA — DRAWSQL TABLE HEADER) */}
        <div
          onPointerDown={handleHeaderPointerDown}
          style={{
            height: SCHEMA_NODE_HEADER_HEIGHT,
            borderTopColor: visual.accentColor,
          }}
          className={cn(
            'border-t-[3px] px-2.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing transition-colors',
            isExpanded ? 'rounded-t-[5px] border-b border-border/70' : 'rounded-[5px]',
            visual.headerBgClass,
          )}
          title={`${title} · ${visual.label} (Qulflash uchun bosing, ko'chirish uchun sudrang)`}
        >
          <span className="flex items-center gap-1.5 min-w-0 flex-1">
            <span
              aria-hidden="true"
              className="text-[11px] leading-none text-muted-foreground/60 shrink-0 tracking-tighter"
            >
              ⋮⋮
            </span>
            <span className="font-mono text-[11.5px] font-bold tracking-tight text-foreground truncate">
              {title}
            </span>
          </span>

          <span className="flex items-center gap-1 shrink-0">
            {appsCount > 0 && (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/85 dark:bg-background/70 border border-border/70 text-[10px] font-mono font-semibold text-foreground"
                title={`${appsCount} ta bog'langan ariza`}
              >
                #{appsCount}
              </span>
            )}
            {isPinned && (
              <Pin
                className="h-3 w-3 text-primary fill-primary/20 shrink-0"
                aria-label="Qulflangan"
              />
            )}
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
                isExpanded && 'rotate-180 text-foreground',
              )}
            />
          </span>
        </div>

        {/* ACCORDION TANASI (FAQAT HOVER YOKI PIN BO'LGANDA DOM'GA CHIZILADI) */}
        {isExpanded && (
          <div className="bg-white dark:bg-card rounded-b-[5px]">
            {/* A. DrawSQL uslubidagi karta rekvizitlari (Key - Value satrlari) */}
            <div className="divide-y divide-border/50 text-[11px]">
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                  <ShieldAlert className="h-3 w-3" style={{ color: visual.accentColor }} />
                  Rol
                </span>
                <span
                  className={cn(
                    'px-1.5 py-0.5 text-[10px] font-semibold border rounded-xs truncate',
                    visual.badgeClass,
                  )}
                >
                  {visual.label}
                </span>
              </div>

              {node.bankName && (
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                    <Building2 className="h-3 w-3 text-muted-foreground" />
                    Bank
                  </span>
                  <span className="font-medium text-foreground truncate text-right">
                    {node.bankName}
                  </span>
                </div>
              )}

              {node.ownerName && (
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                    <User className="h-3 w-3 text-muted-foreground" />
                    Egasi
                  </span>
                  <span className="font-medium text-foreground truncate text-right">
                    {node.ownerName}
                  </span>
                </div>
              )}

              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                  <ArrowDownLeft className="h-3 w-3 text-emerald-600" />
                  Kirim ({node.inDegree})
                </span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                  {node.totalIn > 0 ? `+${formatFullSum(node.totalIn)}` : '0 UZS'}
                </span>
              </div>

              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                  <ArrowUpRight className="h-3 w-3 text-rose-600" />
                  Chiqim ({node.outDegree})
                </span>
                <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 truncate">
                  {node.totalOut > 0 ? `-${formatFullSum(node.totalOut)}` : '0 UZS'}
                </span>
              </div>
            </div>

            {/* B. Pastida: Bog'langan Arizalar Ro'yxati */}
            <div className="border-t border-border/80 bg-muted/25 dark:bg-muted/15">
              <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-border/50">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <FileText className="h-3 w-3 text-primary" />
                  Arizalar ro‘yxati
                </span>
                <span className="font-mono text-[10px] font-bold text-primary">
                  {linkedApps.length} ta
                </span>
              </div>

              {linkedApps.length === 0 ? (
                <div className="px-2.5 py-2.5 text-[10.5px] text-muted-foreground text-center italic">
                  Bog‘langan arizalar topilmadi
                </div>
              ) : (
                <div
                  onWheel={(e) => e.stopPropagation()}
                  className="max-h-[196px] overflow-y-auto divide-y divide-border/50"
                >
                  {linkedApps.map((appItem: LinkedApplicationInfo) => {
                    const isReceiver = appItem.role_in_that_app === 'RECEIVER';
                    const isSender = appItem.role_in_that_app === 'SENDER';
                    return (
                      <button
                        key={appItem.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/applications/${appItem.id}`);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-primary/5 transition-colors cursor-pointer group block"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-primary group-hover:underline flex items-center gap-1 truncate">
                            № {appItem.application_number}
                            <ExternalLink className="h-2.5 w-2.5 opacity-0 group-hover:opacity-100 shrink-0" />
                          </span>
                          <span
                            className={cn(
                              'text-[9.5px] px-1 py-0 rounded-xs border shrink-0 font-medium',
                              isReceiver
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                                : isSender
                                  ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                            )}
                          >
                            {isReceiver ? 'Qabul' : isSender ? 'Jo‘natuvchi' : 'Bog‘liq'}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px] text-muted-foreground">
                          <span className="truncate">{appItem.citizen_name || 'Noma‘lum'}</span>
                          {appItem.transfer_amount !== undefined &&
                            appItem.transfer_amount !== null &&
                            appItem.transfer_amount > 0 && (
                              <span className="font-mono font-semibold text-foreground shrink-0">
                                {formatCompactSum(appItem.transfer_amount, appItem.currency)}
                              </span>
                            )}
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[9.5px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 truncate">
                            <span
                              className="h-1.5 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: appItem.status_color || '#3b82f6' }}
                            />
                            <span className="truncate">{appItem.status_label || 'Yangi'}</span>
                          </span>
                          {appItem.date && (
                            <span className="font-mono inline-flex items-center gap-0.5 shrink-0">
                              <Calendar className="h-2.5 w-2.5" />
                              {formatShortDate(appItem.date)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* C. Pastki tezkor tugmalar */}
            <div className="px-2 py-1.5 border-t border-border/70 bg-muted/40 dark:bg-muted/25 flex items-center justify-between gap-1 rounded-b-[5px]">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-background rounded-xs transition-colors cursor-pointer"
                title="Karta raqamini nusxalash"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copied ? 'Nusxalandi' : 'Nusxa'}</span>
              </button>

              <div className="flex items-center gap-1">
                {dossierRoute && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(dossierRoute);
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-primary/10 rounded-xs transition-colors cursor-pointer"
                    title="360° Dosyeni ochish"
                  >
                    <CreditCard className="h-3 w-3" />
                    <span>Dosye</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetails(node);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded-xs transition-colors cursor-pointer"
                  title="O‘ng tarafdagi batafsil panelni ochish"
                >
                  <Eye className="h-3 w-3" />
                  <span>Batafsil</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
);

SchemaDiagramNodeCard.displayName = 'SchemaDiagramNodeCard';
