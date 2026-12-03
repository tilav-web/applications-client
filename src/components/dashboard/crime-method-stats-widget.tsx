import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { DashboardStatistics } from '@/lib/api';
import { cn } from '@/lib/utils';

type CrimeAndMethodGroup = NonNullable<DashboardStatistics['byCrimeAndMethod']>[number];

interface CrimeMethodStatsWidgetProps {
  groups: CrimeAndMethodGroup[];
  totalApplications: number;
  unspecifiedCrimeCount?: number;
  unspecifiedCrimeLoss?: number;
  isLoading?: boolean;
}

const formatCompactCurrency = (amount?: number | null) => {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num <= 0) return '0 UZS';
  if (num >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} mlrd UZS`;
  }
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} mln UZS`;
  }
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(num))} UZS`;
};

const formatFullCurrency = (amount?: number | null) => {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num <= 0) return '0 UZS';
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(num))} UZS`;
};

function getCrimeTheme(article: string) {
  const lower = (article || '').toLowerCase();
  if (lower.includes('firibgar')) {
    return {
      subtitle: 'JK 168-modda',
      cardBg: 'bg-blue-500/[0.06] dark:bg-blue-500/[0.09]',
      cardBorder: 'border-blue-500/25 hover:border-blue-500/50',
      activeRing: 'ring-2 ring-blue-500/40 border-blue-500',
      textAccent: 'text-blue-700 dark:text-blue-400',
      barBg: 'bg-blue-500',
      barTrack: 'bg-blue-500/15',
      badgeCls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
      dotCls: 'bg-blue-500',
    };
  }
  if (lower.includes("o'g'r") || lower.includes("o'g'ir") || lower.includes('o‘g‘r')) {
    return {
      subtitle: 'JK 169-modda',
      cardBg: 'bg-rose-500/[0.06] dark:bg-rose-500/[0.09]',
      cardBorder: 'border-rose-500/25 hover:border-rose-500/50',
      activeRing: 'ring-2 ring-rose-500/40 border-rose-500',
      textAccent: 'text-rose-700 dark:text-rose-400',
      barBg: 'bg-rose-500',
      barTrack: 'bg-rose-500/15',
      badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
      dotCls: 'bg-rose-500',
    };
  }
  return {
    subtitle: 'Umumiy va boshqa usullar',
    cardBg: 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]',
    cardBorder: 'border-emerald-500/25 hover:border-emerald-500/50',
    activeRing: 'ring-2 ring-emerald-500/40 border-emerald-500',
    textAccent: 'text-emerald-700 dark:text-emerald-400',
    barBg: 'bg-emerald-500',
    barTrack: 'bg-emerald-500/15',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dotCls: 'bg-emerald-500',
  };
}

export function CrimeMethodStatsWidget({
  groups,
  totalApplications,
  unspecifiedCrimeCount = 0,
  unspecifiedCrimeLoss = 0,
  isLoading = false,
}: CrimeMethodStatsWidgetProps) {
  const navigate = useNavigate();
  const [selectedCrimeId, setSelectedCrimeId] = useState<string>('all');
  const [expandedCrimes, setExpandedCrimes] = useState<Record<string, boolean>>({});

  const activeGroup = useMemo(
    () => (selectedCrimeId === 'all' ? null : groups.find((g) => g.id === selectedCrimeId) || null),
    [groups, selectedCrimeId],
  );

  const toggleExpandCrime = (crimeId: string) => {
    setExpandedCrimes((prev) => ({ ...prev, [crimeId]: !prev[crimeId] }));
  };

  if (isLoading && groups.length === 0) {
    return (
      <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm">
        <CardContent className="p-6">
          <div className="space-y-4 animate-pulse">
            <div className="h-5 w-64 rounded bg-muted/60" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="h-24 rounded-xl bg-muted/50" />
              <div className="h-24 rounded-xl bg-muted/50" />
              <div className="h-24 rounded-xl bg-muted/50" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm overflow-hidden">
      <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-sm sm:text-base font-bold text-foreground">
                Jinoyat Turlari va Sodir Etish Usullari Statistikasi
              </CardTitle>
              <CardDescription className="text-xs">
                Firibgarlik (168-m.), O‘g‘rilik (169-m.) va Boshqa yo‘nalishlar kesimida murojaatlar
                taqsimoti
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setSelectedCrimeId('all')}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                  selectedCrimeId === 'all'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Barchasi
              </button>
              {groups.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedCrimeId((prev) => (prev === grp.id ? 'all' : grp.id))}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                    selectedCrimeId === grp.id
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {grp.article}
                </button>
              ))}
            </div>

            <Button
              variant="outline"
              size="sm"
              data-nav-to="/applications"
              onClick={() => navigate('/applications')}
              className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
            >
              <span>Barchasini ko‘rish</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-4">
        {groups.length === 0 ? (
          <div className="py-10 flex flex-col items-center justify-center text-xs text-muted-foreground">
            <ShieldAlert className="h-8 w-8 mb-2 opacity-40" />
            <span>Jinoyat turlari bo‘yicha ma‘lumot topilmadi</span>
          </div>
        ) : (
          <>
            {/* 1. 3 TA ASOSIY JINOYAT TURI KPI KARTALARI */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {groups.map((grp) => {
                const theme = getCrimeTheme(grp.article);
                const isSelected = selectedCrimeId === grp.id;
                const crimeUrl = `/applications?crime_id=${encodeURIComponent(grp.id)}`;

                return (
                  <div
                    key={grp.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedCrimeId((prev) => (prev === grp.id ? 'all' : grp.id))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedCrimeId((prev) => (prev === grp.id ? 'all' : grp.id));
                      }
                    }}
                    className={cn(
                      'group relative rounded-xl border p-3.5 transition-all cursor-pointer select-none',
                      theme.cardBg,
                      theme.cardBorder,
                      isSelected && theme.activeRing,
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={cn('h-2 w-2 rounded-full shrink-0', theme.dotCls)} />
                          <span className="text-xs font-bold text-foreground truncate">
                            {grp.article}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{theme.subtitle}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-mono font-bold px-1.5 py-0',
                            theme.badgeCls,
                          )}
                        >
                          {grp.percent}%
                        </Badge>
                        <button
                          type="button"
                          data-nav-to={crimeUrl}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(crimeUrl);
                          }}
                          title={`${grp.article} arizalarini ochish`}
                          className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors cursor-pointer"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span
                          className={cn(
                            'text-2xl font-extrabold tracking-tight font-mono',
                            theme.textAccent,
                          )}
                        >
                          {grp.count}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">ta ariza</span>
                      </div>
                      <span
                        className="text-[11px] font-mono font-semibold text-foreground/80 truncate"
                        title={formatFullCurrency(grp.totalLoss)}
                      >
                        {formatCompactCurrency(grp.totalLoss)}
                      </span>
                    </div>

                    <div
                      className={cn(
                        'mt-2.5 h-1.5 w-full rounded-full overflow-hidden',
                        theme.barTrack,
                      )}
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          theme.barBg,
                        )}
                        style={{
                          width: `${Math.min(100, Math.max(grp.count > 0 ? 4 : 0, grp.percent))}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>{grp.methods.length} ta usul</span>
                      {grp.unspecifiedMethodCount > 0 ? (
                        <span>Usulsiz: {grp.unspecifiedMethodCount} ta</span>
                      ) : (
                        <span>Hal qilingan: {grp.resolvedCount} ta</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. USULLAR KESIMIDA BATAFSIL TAQSIMOT */}
            {activeGroup ? (
              (() => {
                const theme = getCrimeTheme(activeGroup.article);
                const maxMethodCount = Math.max(...activeGroup.methods.map((m) => m.count), 1);

                return (
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={cn('h-2.5 w-2.5 rounded-full', theme.dotCls)} />
                        <h4 className="text-xs sm:text-sm font-bold text-foreground">
                          {activeGroup.article} — sodir etish usullari ({activeGroup.methods.length}{' '}
                          ta)
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCrimeId('all')}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Barcha turlarga qaytish
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {activeGroup.methods.map((method, idx) => {
                        const widthPct =
                          method.count > 0
                            ? Math.max(6, Math.round((method.count / maxMethodCount) * 100))
                            : 0;
                        const methodUrl = `/applications?crime_id=${encodeURIComponent(activeGroup.id)}&crime_method_id=${encodeURIComponent(method.id)}`;

                        return (
                          <div
                            key={method.id}
                            role="button"
                            tabIndex={0}
                            data-nav-to={methodUrl}
                            onClick={() => navigate(methodUrl)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                navigate(methodUrl);
                              }
                            }}
                            className="rounded-lg border border-border/60 bg-background/80 hover:bg-background hover:border-primary/40 px-3 py-2.5 transition-all cursor-pointer space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <span className="text-[10px] font-mono text-muted-foreground/70 mt-0.5 shrink-0 w-4">
                                  {idx + 1}.
                                </span>
                                <span
                                  className="text-xs font-medium text-foreground leading-snug line-clamp-2"
                                  title={method.name}
                                >
                                  {method.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={cn(
                                    'text-xs font-bold font-mono',
                                    method.count > 0
                                      ? theme.textAccent
                                      : 'text-muted-foreground/60',
                                  )}
                                >
                                  {method.count}
                                </span>
                                {method.count > 0 && (
                                  <span className="text-[10px] font-mono text-muted-foreground">
                                    ({method.percentOfCrime}%)
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <div
                                className={cn(
                                  'h-1.5 flex-1 rounded-full overflow-hidden',
                                  theme.barTrack,
                                )}
                              >
                                <div
                                  className={cn(
                                    'h-full rounded-full transition-all duration-500',
                                    theme.barBg,
                                  )}
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                              {method.totalLoss > 0 && (
                                <span
                                  className="text-[10px] font-mono text-muted-foreground shrink-0"
                                  title={formatFullCurrency(method.totalLoss)}
                                >
                                  {formatCompactCurrency(method.totalLoss)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5">
                {groups.map((grp) => {
                  const theme = getCrimeTheme(grp.article);
                  const isExpanded = Boolean(expandedCrimes[grp.id]);
                  const defaultLimit = 8;
                  const visibleMethods = isExpanded
                    ? grp.methods
                    : grp.methods.slice(0, defaultLimit);
                  const hiddenCount = Math.max(0, grp.methods.length - defaultLimit);
                  const maxMethodCount = Math.max(...grp.methods.map((m) => m.count), 1);

                  return (
                    <div
                      key={grp.id}
                      className="rounded-xl border border-border/70 bg-muted/20 p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/50">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={cn('h-2.5 w-2.5 rounded-full shrink-0', theme.dotCls)}
                            />
                            <h4 className="text-xs font-bold text-foreground truncate">
                              {grp.article}
                            </h4>
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              ({theme.subtitle})
                            </span>
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] font-mono font-bold px-1.5 py-0',
                              theme.badgeCls,
                            )}
                          >
                            {grp.count} ta
                          </Badge>
                        </div>

                        <div className="space-y-1.5">
                          {visibleMethods.map((method) => {
                            const widthPct =
                              method.count > 0
                                ? Math.max(8, Math.round((method.count / maxMethodCount) * 100))
                                : 0;
                            const methodUrl = `/applications?crime_id=${encodeURIComponent(grp.id)}&crime_method_id=${encodeURIComponent(method.id)}`;

                            return (
                              <div
                                key={method.id}
                                role="button"
                                tabIndex={0}
                                data-nav-to={methodUrl}
                                onClick={() => navigate(methodUrl)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    navigate(methodUrl);
                                  }
                                }}
                                className="rounded-lg bg-background/75 hover:bg-background border border-transparent hover:border-border/80 px-2.5 py-1.5 transition-all cursor-pointer space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={cn(
                                      'text-[11px] leading-snug truncate',
                                      method.count > 0
                                        ? 'font-medium text-foreground'
                                        : 'text-muted-foreground',
                                    )}
                                    title={method.name}
                                  >
                                    {method.name}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {method.totalLoss > 0 && (
                                      <span
                                        className="text-[10px] font-mono text-muted-foreground hidden sm:inline"
                                        title={formatFullCurrency(method.totalLoss)}
                                      >
                                        {formatCompactCurrency(method.totalLoss)}
                                      </span>
                                    )}
                                    <span
                                      className={cn(
                                        'text-[11px] font-bold font-mono min-w-[20px] text-right',
                                        method.count > 0
                                          ? theme.textAccent
                                          : 'text-muted-foreground/50',
                                      )}
                                    >
                                      {method.count}
                                    </span>
                                  </div>
                                </div>
                                <div
                                  className={cn(
                                    'h-1 w-full rounded-full overflow-hidden',
                                    theme.barTrack,
                                  )}
                                >
                                  <div
                                    className={cn(
                                      'h-full rounded-full transition-all duration-500',
                                      theme.barBg,
                                    )}
                                    style={{ width: `${widthPct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpandCrime(grp.id)}
                          className="w-full pt-1.5 border-t border-border/50 inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span>Qisqartirish</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span>Yana {hiddenCount} ta usulni ko‘rsatish</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 3. QO'SHIMCHA IZOH (TUR BELGILANMAGAN ARIZALAR BO'LSA) */}
            {(unspecifiedCrimeCount > 0 || totalApplications > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-primary" />
                  <span>
                    Tanlangan davrda jami{' '}
                    <strong className="text-foreground">{totalApplications} ta</strong> ariza tahlil
                    qilindi
                  </span>
                </div>
                {unspecifiedCrimeCount > 0 && (
                  <span>
                    Jinoyat turi belgilanmagan:{' '}
                    <strong className="font-mono text-foreground">
                      {unspecifiedCrimeCount} ta
                    </strong>
                    {unspecifiedCrimeLoss > 0
                      ? ` (${formatCompactCurrency(unspecifiedCrimeLoss)})`
                      : ''}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
