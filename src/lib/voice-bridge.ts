import type { VoiceBridgeLang } from '@/store/use-extensions-store';

export interface VoiceBridgeModelInfo {
  id: string;
  source: string;
  langs: string[];
  loaded: boolean;
}

export interface VoiceBridgeHealth {
  status: string;
  version: string;
  engine: string;
  state: 'idle' | 'listening';
  active_model: string;
  active_lang: string;
  device: string | null;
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
      type: 'pong';
    };

export const VOICE_BRIDGE_LANG_OPTIONS: ReadonlyArray<{
  value: VoiceBridgeLang;
  label: string;
}> = [
  { value: 'uz-Latn', label: "O'zbekcha (Lotin)" },
  { value: 'uz-Latin-Russian', label: "O'zbekcha + Ruscha (Aralash)" },
  { value: 'uz-Cyrl', label: "O'zbekcha (Kirill)" },
  { value: 'en', label: 'Inglizcha' },
];

const EDITABLE_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'tel', 'email']);

export function getVoiceBridgeBaseUrl(port: number): string {
  return `http://127.0.0.1:${port}`;
}

export function getVoiceBridgeWsUrl(port: number, token?: string): string {
  const base = `ws://127.0.0.1:${port}/ws`;
  const trimmed = token?.trim();
  return trimmed ? `${base}?token=${encodeURIComponent(trimmed)}` : base;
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

  const current = el.value ?? '';
  const start = el.selectionStart ?? current.length;
  const end = el.selectionEnd ?? current.length;
  const before = current.slice(0, start);
  const after = current.slice(end);

  const needsSpaceBefore = before.length > 0 && !/\s$/.test(before);
  const needsSpaceAfter = after.length > 0 && !/^\s/.test(after);
  const inserted = `${needsSpaceBefore ? ' ' : ''}${text}${needsSpaceAfter ? ' ' : ''}`;
  const nextValue = `${before}${inserted}${after}`;

  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));

  const nextCaret = start + inserted.length - (needsSpaceAfter ? 1 : 0);
  try {
    el.focus();
    el.setSelectionRange(nextCaret, nextCaret);
  } catch {
    // Ignore selection errors on unsupported input types
  }
  return true;
}
