import type { AgentCommandResponse } from '@/lib/agent/site-manifest';
import type { VoiceBridgeLang } from '@/store/use-extensions-store';

export interface ModelDownloadProgress {
  state: 'idle' | 'downloading' | 'verifying' | 'done' | 'error';
  model_id: string | null;
  model_name: string | null;
  downloaded_bytes: number;
  total_bytes: number | null;
  percent: number;
  message: string | null;
}

export interface VoiceBridgeModelInfo {
  id: string;
  name?: string;
  kind?: 'asr' | 'vad' | 'punct' | string;
  filename?: string;
  source: string;
  langs: string[];
  installed?: boolean;
  loaded: boolean;
  required?: boolean;
  size_bytes?: number | null;
  local_size_bytes?: number | null;
  download_url?: string | null;
  sha256?: string | null;
}

export interface VoiceBridgeHealth {
  status: string;
  agent_name?: string;
  version: string;
  engine: string;
  capabilities?: string[];
  state: 'idle' | 'listening' | 'protected';
  voice_ready?: boolean;
  active_model: string;
  active_lang: string;
  device: string | null;
  models_dir?: string;
  update_server_url?: string;
  latest_version?: string | null;
  update_available?: boolean;
  model_download?: ModelDownloadProgress;
  models: VoiceBridgeModelInfo[];
  wake_word_enabled?: boolean;
  wake_word?: string;
  wake_listening?: boolean;
  site_url?: string;
}

export interface InstallModelsResponse {
  ok: boolean;
  installed: string[];
  voice_ready: boolean;
  models: VoiceBridgeModelInfo[];
}

export interface DeleteModelResponse {
  ok: boolean;
  deleted: string;
  voice_ready: boolean;
  models: VoiceBridgeModelInfo[];
}

export interface AudioDeviceInfo {
  name: string;
  is_default: boolean;
  sample_rate: number;
  channels: number;
}

export interface VoiceBridgeConfigPatch {
  active_model?: string;
  active_lang?: string;
  device_name?: string | null;
  beam?: number;
  low_cpu?: boolean;
  use_paragraphs?: boolean;
  update_server_url?: string;
  auto_check_updates?: boolean;
  wake_word?: string;
  wake_word_enabled?: boolean;
}

export type VoiceBridgeWsEvent =
  | {
      type: 'status';
      state: 'idle' | 'listening';
      model: string;
      lang: string;
      device: string | null;
    }
  | {
      type: 'partial';
      open_text: string;
      tail_text: string;
      text: string;
    }
  | {
      type: 'final';
      text: string;
      lang: string;
    }
  | {
      type: 'replace';
      text: string;
    }
  | {
      type: 'language';
      lang: string;
    }
  | {
      type: 'eou';
      at: number;
      p: number;
    }
  | {
      type: 'error';
      message: string;
    }
  | {
      type: 'wake_armed';
      wake_word: string;
    }
  | {
      type: 'wake_heard';
      text: string;
      stage: string;
    }
  | {
      type: 'agent_command';
      command: AgentCommandResponse;
      target_tab_id?: string;
      /** Agent 0.4.5+: it can say the answer aloud via `POST /speak`. */
      voice_reply?: boolean;
    }
  | {
      type: 'agent_step';
      step: number;
      max_steps: number;
      label: string;
      target_tab_id?: string;
    }
  | {
      type: 'pong';
    };

export const VOICE_BRIDGE_LANG_OPTIONS: ReadonlyArray<{
  value: VoiceBridgeLang;
  label: string;
}> = [
  { value: 'uz-Latn', label: "O'zbekcha (Lotin)" },
  { value: 'uz-Latin-Russian', label: "O'zbekcha + Ruscha (Aralash)" },
  { value: 'uz-Cyrl', label: "O'zbekcha (Kirill)" },
  { value: 'ru', label: 'Ruscha (Русский)' },
  { value: 'en', label: 'Inglizcha' },
];

const EDITABLE_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'tel', 'email']);

const DEFAULT_SAFE_BRIDGE_PORT = 18490;

export function normalizeVoiceBridgePort(port: number): number {
  const n = Math.trunc(Number(port));
  if (!Number.isFinite(n) || n < 1024 || n > 65535) {
    return DEFAULT_SAFE_BRIDGE_PORT;
  }
  return n;
}

export function getVoiceBridgeBaseUrl(port: number): string {
  return `http://127.0.0.1:${normalizeVoiceBridgePort(port)}`;
}

export function getVoiceBridgeDesktopAppUrl(port: number): string {
  return `${getVoiceBridgeBaseUrl(port)}/app`;
}

export function getVoiceBridgeWsUrl(port: number, _token?: string, client?: string): string {
  const base = `ws://127.0.0.1:${normalizeVoiceBridgePort(port)}/ws`;
  const trimmedClient = client?.trim();
  return trimmedClient ? `${base}?client=${encodeURIComponent(trimmedClient)}` : base;
}

export function sendVoiceBridgeWsAuth(ws: Pick<WebSocket, 'send'>, token?: string): boolean {
  const trimmed = token?.trim();
  if (!trimmed) return false;
  ws.send(JSON.stringify({ action: 'auth', token: trimmed }));
  return true;
}

function buildAuthHeaders(token?: string): HeadersInit {
  const trimmed = token?.trim();
  if (!trimmed) return {};
  return { Authorization: `Bearer ${trimmed}` };
}

export async function checkVoiceBridgeHealth(
  port: number,
  token?: string,
): Promise<VoiceBridgeHealth> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/health`, {
    headers: buildAuthHeaders(token),
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as VoiceBridgeHealth;
}

/**
 * Agentning lokal o'zbekcha ovozi (MMS-TTS, agent >= 0.4.4): matn -> WAV.
 * Xato matni agentdan keladi (masalan, model o'rnatilmagan); 404 — agent eski versiyada.
 */
export async function synthesizeVoiceBridgeSpeech(
  port: number,
  token: string | undefined,
  text: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...buildAuthHeaders(token) },
    body: JSON.stringify({ text }),
    signal: signal ?? AbortSignal.timeout(60_000),
  });
  if (res.status === 404) {
    throw new Error('Ovoz uchun agentni 0.4.4 yoki yangi versiyaga yangilang');
  }
  if (!res.ok) {
    const message = (await res.text().catch(() => '')).trim();
    throw new Error(message || `HTTP ${res.status}`);
  }
  return res.blob();
}

/**
 * Asks the desktop agent to say `text` through the PC speakers (Siri-style voice reply).
 * Best effort: a missing voice model or an older agent simply stays silent.
 */
export async function speakViaVoiceBridge(
  port: number,
  token: string | undefined,
  text: string,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) return false;
  try {
    const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...buildAuthHeaders(token) },
      body: JSON.stringify({ text: trimmed }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function getVoiceBridgeDevices(
  port: number,
  token?: string,
): Promise<AudioDeviceInfo[]> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/devices`, {
    headers: buildAuthHeaders(token),
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as AudioDeviceInfo[];
}

export async function updateVoiceBridgeConfig(
  port: number,
  patch: VoiceBridgeConfigPatch,
  token?: string,
): Promise<void> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(token),
    },
    body: JSON.stringify(patch),
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
}

export async function applyVoiceBridgeUpdate(
  port: number,
  token?: string,
): Promise<{ ok: boolean; version: string; restarting: boolean }> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/update/apply`, {
    method: 'POST',
    headers: buildAuthHeaders(token),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; version: string; restarting: boolean };
}

export async function getVoiceBridgeModels(
  port: number,
  token?: string,
): Promise<VoiceBridgeModelInfo[]> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/models`, {
    headers: buildAuthHeaders(token),
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as VoiceBridgeModelInfo[];
}

export async function getVoiceBridgeModelStatus(
  port: number,
  token?: string,
): Promise<ModelDownloadProgress> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/models/status`, {
    headers: buildAuthHeaders(token),
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as ModelDownloadProgress;
}

export async function installVoiceBridgeModels(
  port: number,
  ids: string[],
  token?: string,
): Promise<InstallModelsResponse> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/models/install`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(token),
    },
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return (await res.json()) as InstallModelsResponse;
}

export async function deleteVoiceBridgeModel(
  port: number,
  modelId: string,
  token?: string,
): Promise<DeleteModelResponse> {
  const res = await fetch(`${getVoiceBridgeBaseUrl(port)}/models/${encodeURIComponent(modelId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(token),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return (await res.json()) as DeleteModelResponse;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function compareSemver(current: string, latest: string): number {
  const parse = (raw: string) =>
    raw
      .trim()
      .replace(/^v/i, '')
      .split(/[-+]/)[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const a = parse(current);
  const b = parse(latest);
  for (let i = 0; i < 3; i += 1) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function isEditableTextTarget(
  el: EventTarget | null,
): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) {
    return false;
  }
  if (el.dataset.voiceIgnore === 'true') {
    return false;
  }
  if (el instanceof HTMLTextAreaElement) {
    return !el.disabled && !el.readOnly;
  }
  if (el instanceof HTMLInputElement) {
    const type = (el.type || '').toLowerCase();
    return EDITABLE_INPUT_TYPES.has(type) && !el.disabled && !el.readOnly;
  }
  return false;
}

export function getEditableFieldLabel(el: HTMLInputElement | HTMLTextAreaElement): string {
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    const text = label?.textContent?.trim();
    if (text) return text;
  }
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  const placeholder = el.placeholder?.trim();
  if (placeholder) {
    return placeholder.length > 36 ? `${placeholder.slice(0, 36)}...` : placeholder;
  }
  return el instanceof HTMLTextAreaElement ? 'Matn maydoni' : 'Kiritish maydoni';
}

export interface LiveEditableRange {
  el: HTMLInputElement | HTMLTextAreaElement;
  start: number;
  end: number;
}

function applyNativeEditableValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
  nextCaret: number,
): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));

  try {
    el.focus();
    el.setSelectionRange(nextCaret, nextCaret);
  } catch {
    // Ignore selection errors on unsupported input types
  }
}

/**
 * Streams or finalizes recognized speech text directly inside a React-controlled
 * <input> or <textarea> (including BufferedTextarea) while preserving surrounding text.
 */
export function upsertLiveTextInEditable(
  el: HTMLInputElement | HTMLTextAreaElement,
  rawText: string,
  range: LiveEditableRange | null,
  finalize: boolean,
): LiveEditableRange | null {
  if (el.disabled || el.readOnly || !el.isConnected) {
    return null;
  }

  const current = el.value ?? '';
  const hasValidRange =
    range !== null &&
    range.el === el &&
    range.start >= 0 &&
    range.end >= range.start &&
    range.end <= current.length;

  const replaceStart = hasValidRange ? range.start : (el.selectionStart ?? current.length);
  const replaceEnd = hasValidRange ? range.end : (el.selectionEnd ?? current.length);

  const before = current.slice(0, replaceStart);
  const after = current.slice(replaceEnd);
  const text = rawText.trim();

  if (!text) {
    if (hasValidRange && replaceEnd > replaceStart) {
      applyNativeEditableValue(el, `${before}${after}`, before.length);
    }
    return null;
  }

  const needsSpaceBefore = before.length > 0 && !/\s$/.test(before);
  const needsSpaceAfter = after.length > 0 && !/^\s/.test(after);
  const inserted = `${needsSpaceBefore ? ' ' : ''}${text}${needsSpaceAfter ? ' ' : ''}`;
  const nextRangeEnd = before.length + inserted.length;
  const nextCaret = nextRangeEnd - (needsSpaceAfter ? 1 : 0);

  if (current.slice(replaceStart, replaceEnd) !== inserted) {
    applyNativeEditableValue(el, `${before}${inserted}${after}`, nextCaret);
  }

  return finalize ? null : { el, start: before.length, end: nextRangeEnd };
}

/**
 * Inserts recognized speech text at the current cursor position in a React-controlled
 * <input> or <textarea> (including BufferedTextarea) by invoking the native value setter
 * and dispatching a bubbling 'input' event.
 */
export function insertTextIntoEditable(
  el: HTMLInputElement | HTMLTextAreaElement,
  rawText: string,
): boolean {
  const text = rawText.trim();
  if (!text || el.disabled || el.readOnly || !el.isConnected) {
    return false;
  }
  upsertLiveTextInEditable(el, text, null, true);
  return true;
}
