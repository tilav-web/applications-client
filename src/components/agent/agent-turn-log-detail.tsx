import { useQuery } from '@tanstack/react-query';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { agentApi } from '@/lib/api/agent';
import { formatDateTimeDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="text-sm break-words whitespace-pre-wrap">{children}</div>
    </div>
  );
}

/** Yon oyna ichidagi to'liq yozuv (faqat ochilganda lazy yuklanadi). */
export default function AgentTurnLogDetail({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ['agent-turn-log', id],
    queryFn: () => agentApi.getTurnLog(id),
    staleTime: 30_000,
  });

  if (query.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        Yozuvni yuklab bo‘lmadi: {getErrorMessage(query.error)}
      </div>
    );
  }

  const d = query.data;
  const hasParams = d.params && Object.keys(d.params).length > 0;
  const kpis = d.kpis ?? [];
  const highlights = d.highlights ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{formatDateTimeDMY(d.created_at, { seconds: true })}</span>
        <span>·</span>
        <span>{d.user ? `${d.user.full_name} (${d.user.role})` : 'Noma’lum hodim'}</span>
        {d.ok ? (
          <Badge variant="secondary">Muvaffaqiyatli</Badge>
        ) : (
          <Badge variant="destructive">Xato</Badge>
        )}
      </div>

      <Field label="Savol">{d.question}</Field>
      {d.routed_question && d.routed_question !== d.question && (
        <Field label="Tushunilgan savol">{d.routed_question}</Field>
      )}
      <Field label="Vosita">
        {d.tool_id ?? '—'} <span className="text-muted-foreground">/ {d.action}</span>
      </Field>
      {d.topic && <Field label="Mavzu">{d.topic}</Field>}
      {d.error && (
        <Field label="Xato">
          <span className="text-destructive">{d.error}</span>
        </Field>
      )}
      {d.summary && <Field label="Javob (to‘liq)">{d.summary}</Field>}

      {kpis.length > 0 && (
        <Field label="KPI">
          <ul className="grid grid-cols-2 gap-2">
            {kpis.map((k, i) => (
              <li key={`${k.label}-${i}`} className="rounded-md border bg-muted/30 px-2 py-1">
                <div className="text-xs text-muted-foreground">{k.label}</div>
                <div className="font-semibold">{String(k.value)}</div>
              </li>
            ))}
          </ul>
        </Field>
      )}
      {highlights.length > 0 && (
        <Field label="Muhim nuqtalar">
          <ul className="list-disc space-y-0.5 pl-5">
            {highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </Field>
      )}
      {hasParams && (
        <Field label="Parametrlar">
          <pre className="max-h-64 overflow-auto rounded-md border bg-muted/30 p-2 text-xs">
            {JSON.stringify(d.params, null, 2)}
          </pre>
        </Field>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Versiya: {d.agent_version ?? '—'}</span>
        <span>Manba: {d.source === 'voice' ? 'ovoz' : d.source === 'text' ? 'matn' : '—'}</span>
        <span>Kechikish: {d.latency_ms != null ? `${d.latency_ms} ms` : '—'}</span>
      </div>
    </div>
  );
}
