import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { memo, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { agentApi, type AgentFeedbackQueueItem } from '@/lib/api/agent';

const EMPTY_QUEUE: AgentFeedbackQueueItem[] = [];
const EMPTY_TOOLS: Array<{ tool_id: string; title: string }> = [];

/**
 * Super Admin "AI O'rgatish Navbati" (lazy-loaded ONLY for SUPER_ADMIN):
 * - Shows PII-masked employee feedback stats & pending review queue
 * - Lets admin approve with human-readable Uzbek tool labels -> updates live Knowledge Pack
 * - Exports clean ChatML `.jsonl` dataset for offline QLoRA fine-tuning
 */
export const AgentLearningQueueCard = memo(function AgentLearningQueueCard() {
  const queryClient = useQueryClient();
  const [selectedTools, setSelectedTools] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const [exportSplit, setExportSplit] = useState<'train' | 'gold-test'>('train');

  const statsQuery = useQuery({
    queryKey: ['agent', 'feedback', 'stats'],
    queryFn: () => agentApi.getFeedbackStats(),
    staleTime: 60_000,
  });

  const queueQuery = useQuery({
    queryKey: ['agent', 'feedback', 'queue', 'pending'],
    queryFn: () => agentApi.getFeedbackQueue('pending', 25),
    staleTime: 30_000,
  });

  const toolsQuery = useQuery({
    queryKey: ['agent', 'feedback', 'tools'],
    queryFn: () => agentApi.getFeedbackTools(),
    staleTime: 10 * 60_000,
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      review_status,
      corrected_tool_id,
    }: {
      id: string;
      review_status: 'approved' | 'rejected';
      corrected_tool_id?: string;
    }) => agentApi.reviewFeedback(id, { review_status, corrected_tool_id }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.review_status === 'approved'
          ? 'Tasdiqlandi — bilim paketi avtomatik yangilandi'
          : 'Yozuv rad etildi',
      );
      void queryClient.invalidateQueries({ queryKey: ['agent', 'feedback'] });
    },
    onError: () => {
      toast.error('Tasdiqlashda xatolik yuz berdi');
    },
  });

  const handleExportJsonl = async () => {
    setExporting(true);
    try {
      const blob = await agentApi.exportFeedbackJsonl(exportSplit);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `e-cyber-agent-${exportSplit}-${new Date().toISOString().slice(0, 10)}.jsonl`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('O‘qitish JSONL fayli yuklab olindi');
    } catch {
      toast.error('JSONL eksportida xatolik yuz berdi');
    } finally {
      setExporting(false);
    }
  };

  const stats = statsQuery.data;
  const items = queueQuery.data?.items ?? EMPTY_QUEUE;
  const tools = toolsQuery.data ?? EMPTY_TOOLS;

  const toolLabelOf = (toolId: string | null | undefined): string => {
    if (!toolId) return 'Aniqlanmagan';
    return tools.find((t) => t.tool_id === toolId)?.title ?? toolId;
  };

  return (
    <Card className="border-border/80">
      <CardContent className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>AI O‘rgatish Navbati va Bilim Paketi</span>
              {stats && (
                <Badge variant="outline" className="text-[10px]">
                  {stats.approved_prototypes_count} ta faol prototip
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Hodimlar belgilagan xatolar (PII tozalanib) bu yerda ko‘rinadi. Tasdiqlasangiz, barcha
              agentlar yangi iborani avtomatik o‘rganadi.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void statsQuery.refetch();
                void queueQuery.refetch();
              }}
              className="h-8 text-xs gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Yangilash
            </Button>
            <select
              aria-label="Eksport turi"
              value={exportSplit}
              onChange={(e) => setExportSplit(e.target.value as 'train' | 'gold-test')}
              className="h-8 rounded-md border border-border bg-background px-2 text-xs cursor-pointer"
            >
              <option value="train">train</option>
              <option value="gold-test">gold-test</option>
            </select>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={exporting}
              onClick={() => void handleExportJsonl()}
              className="h-8 text-xs gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              JSONL eksport
            </Button>
          </div>
        </div>

        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">To‘g‘rilik darajasi (👍)</div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {stats.positive_rate_pct}% ({stats.up_count}/{stats.total})
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Fast-Path ulushi</div>
              <div className="text-sm font-bold text-primary">{stats.fast_path_rate_pct}%</div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">O‘rtacha tezlik</div>
              <div className="text-sm font-bold text-foreground">
                {stats.avg_latency_ms > 0 ? `${stats.avg_latency_ms} ms` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
              <div className="text-[10px] text-muted-foreground">Tekshiruv kutilmoqda</div>
              <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                {stats.pending_review_count} ta
              </div>
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            Hozircha tasdiqlash kutilayotgan tuzatishlar yo‘q.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((row) => {
              const chosenTool =
                selectedTools[row.id] ?? row.corrected_tool_id ?? row.routed_tool_id;
              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-border/80 bg-muted/15 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        “{row.masked_query}”
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Agent tanlagan:{' '}
                        <span className="font-medium">{toolLabelOf(row.routed_tool_id)}</span>
                      </div>
                      {row.masked_user_note && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-400">
                          Hodim izohi: “{row.masked_user_note}”
                        </div>
                      )}
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {row.user_role}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="To‘g‘ri bo‘limni tanlang"
                      value={chosenTool}
                      onChange={(e) =>
                        setSelectedTools((prev) => ({ ...prev, [row.id]: e.target.value }))
                      }
                      className="h-8 flex-1 min-w-[200px] rounded-md border border-input bg-background px-2 text-xs text-foreground"
                    >
                      {tools.map((t) => (
                        <option key={t.tool_id} value={t.tool_id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({
                          id: row.id,
                          review_status: 'approved',
                          corrected_tool_id: chosenTool,
                        })
                      }
                      className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Tasdiqlash
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({
                          id: row.id,
                          review_status: 'rejected',
                        })
                      }
                      className="h-8 px-2 text-xs text-muted-foreground hover:text-destructive gap-1 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Rad etish
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
});
