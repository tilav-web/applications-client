import { describe, expect, it, vi } from 'vitest';

import {
  getVoiceBridgeBaseUrl,
  getVoiceBridgeWsUrl,
  insertTextIntoEditable,
  isEditableTextTarget,
  upsertLiveTextInEditable,
} from './voice-bridge';

describe('voice-bridge helpers', () => {
  it('builds HTTP and WebSocket URLs cleanly', () => {
    expect(getVoiceBridgeBaseUrl(18490)).toBe('http://127.0.0.1:18490');
    expect(getVoiceBridgeWsUrl(18490)).toBe('ws://127.0.0.1:18490/ws');
    expect(getVoiceBridgeWsUrl(18490, 'secret token')).toBe(
      'ws://127.0.0.1:18490/ws?token=secret%20token',
    );
  });

  it('filters editable text targets accurately', () => {
    const textarea = document.createElement('textarea');
    expect(isEditableTextTarget(textarea)).toBe(true);

    const readonlyArea = document.createElement('textarea');
    readonlyArea.readOnly = true;
    expect(isEditableTextTarget(readonlyArea)).toBe(false);

    const passwordInput = document.createElement('input');
    passwordInput.type = 'password';
    expect(isEditableTextTarget(passwordInput)).toBe(false);

    const textInput = document.createElement('input');
    textInput.type = 'text';
    expect(isEditableTextTarget(textInput)).toBe(true);

    const ignoredInput = document.createElement('input');
    ignoredInput.dataset.voiceIgnore = 'true';
    expect(isEditableTextTarget(ignoredInput)).toBe(false);
  });

  it('inserts text at cursor position and dispatches input event', () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.value = 'Salom dunyo';
    textarea.setSelectionRange(5, 5);

    const onInput = vi.fn();
    textarea.addEventListener('input', onInput);

    const ok = insertTextIntoEditable(textarea, 'yangi');
    expect(ok).toBe(true);
    expect(textarea.value).toBe('Salom yangi dunyo');
    expect(onInput).toHaveBeenCalledTimes(1);

    textarea.remove();
  });

  it('streams partial words directly inside editable and finalizes cleanly', () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.value = 'Qashqadaryo';
    textarea.setSelectionRange(11, 11);

    let range = upsertLiveTextInEditable(textarea, 'viloyati', null, false);
    expect(textarea.value).toBe('Qashqadaryo viloyati');
    expect(range).not.toBeNull();

    range = upsertLiveTextInEditable(textarea, 'viloyati qarshi', range, false);
    expect(textarea.value).toBe('Qashqadaryo viloyati qarshi');
    expect(range).not.toBeNull();

    range = upsertLiveTextInEditable(textarea, 'viloyati Qarshi shahar.', range, true);
    expect(textarea.value).toBe('Qashqadaryo viloyati Qarshi shahar.');
    expect(range).toBeNull();

    range = upsertLiveTextInEditable(textarea, 'Yangi gap', range, true);
    expect(textarea.value).toBe('Qashqadaryo viloyati Qarshi shahar. Yangi gap');
    expect(range).toBeNull();

    textarea.remove();
  });
});
