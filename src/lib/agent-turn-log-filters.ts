import type { AgentTurnLogQuery } from '@/lib/api/agent';
import { toTashkentDateInput } from '@/lib/date';

export const AGENT_LOG_PAGE_SIZE = 50;

export interface AgentLogFilters {
  page: number;
  dateFrom: string;
  dateTo: string;
  q: string;
  ok: '' | 'true' | 'false';
  toolId: string;
}

export function todayTashkent(now: Date = new Date()): string {
  return toTashkentDateInput(now);
}

/**
 * URL parametrlari -> filtrlar. `date_from` / `date_to` umuman berilmasa — bugun (Toshkent);
 * bo'sh qiymat bilan berilsa (`date_from=`) — chegarasiz.
 */
export function parseAgentLogFilters(
  params: URLSearchParams,
  today: string = todayTashkent(),
): AgentLogFilters {
  const pageNum = Number.parseInt(params.get('page') ?? '1', 10);
  const okRaw = params.get('ok');
  return {
    page: Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1,
    dateFrom: params.has('date_from') ? (params.get('date_from') ?? '') : today,
    dateTo: params.has('date_to') ? (params.get('date_to') ?? '') : today,
    q: params.get('q') ?? '',
    ok: okRaw === 'true' || okRaw === 'false' ? okRaw : '',
    toolId: params.get('tool_id') ?? '',
  };
}

/** Filtrlar -> URL parametrlari (standart qiymatlar yozilmaydi). */
export function serializeAgentLogFilters(
  filters: AgentLogFilters,
  today: string = todayTashkent(),
): URLSearchParams {
  const p = new URLSearchParams();
  if (filters.page > 1) p.set('page', String(filters.page));
  if (filters.dateFrom !== today) p.set('date_from', filters.dateFrom);
  if (filters.dateTo !== today) p.set('date_to', filters.dateTo);
  if (filters.q.trim()) p.set('q', filters.q.trim());
  if (filters.ok) p.set('ok', filters.ok);
  if (filters.toolId.trim()) p.set('tool_id', filters.toolId.trim());
  return p;
}

/** Filtrlar -> backend so'rovi (bo'sh maydonlar yuborilmaydi). */
export function toAgentLogQuery(filters: AgentLogFilters): AgentTurnLogQuery {
  const q: AgentTurnLogQuery = { page: filters.page, limit: AGENT_LOG_PAGE_SIZE };
  if (filters.dateFrom) q.date_from = filters.dateFrom;
  if (filters.dateTo) q.date_to = filters.dateTo;
  if (filters.q.trim()) q.q = filters.q.trim();
  if (filters.ok) q.ok = filters.ok;
  if (filters.toolId.trim()) q.tool_id = filters.toolId.trim();
  return q;
}

const TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tashkent',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const DAY_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tashkent',
  day: '2-digit',
  month: '2-digit',
});

/** `HH:mm` (Toshkent); bugun bo'lmasa oldidan `dd.MM`. */
export function formatLogTime(iso: string, today: string = todayTashkent()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const time = TIME_FMT.format(d);
  if (toTashkentDateInput(d) === today) return time;
  return `${DAY_FMT.format(d).replace('/', '.')} ${time}`;
}
