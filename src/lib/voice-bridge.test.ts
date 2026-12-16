import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  deleteVoiceBridgeModel,
  formatBytes,
  getVoiceBridgeBaseUrl,
  getVoiceBridgeDesktopAppUrl,
  getVoiceBridgeModelStatus,
  getVoiceBridgeWsUrl,
  insertTextIntoEditable,
  installVoiceBridgeModels,
  isEditableTextTarget,
  sendVoiceBridgeWsAuth,
  synthesizeVoiceBridgeSpeech,
  upsertLiveTextInEditable,
} from './voice-bridge';

describe('voice-bridge helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('posts text to the agent TTS endpoint with bearer auth and returns the WAV blob', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('RIFF', { status: 200 }));

    const blob = await synthesizeVoiceBridgeSpeech(18490, ' tok ', 'Salom');

    expect(await blob.text()).toBe('RIFF');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:18490/tts');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ text: 'Salom' }));
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('explains TTS failures: old agent (404) and agent error text', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response("Ovoz modeli o'rnatilmagan", { status: 503 }));

    await expect(synthesizeVoiceBridgeSpeech(18490, undefined, 'x')).rejects.toThrow('0.4.4');
    await expect(synthesizeVoiceBridgeSpeech(18490, undefined, 'x')).rejects.toThrow(
      "Ovoz modeli o'rnatilmagan",
    );
  });

  it('builds HTTP, desktop app, and WebSocket URLs without leaking auth token in query string', () => {
    expect(getVoiceBridgeBaseUrl(18490)).toBe('http://127.0.0.1:18490');
    expect(getVoiceBridgeDesktopAppUrl(18490)).toBe('http://127.0.0.1:18490/app');
    expect(getVoiceBridgeWsUrl(18490)).toBe('ws://127.0.0.1:18490/ws');
    expect(getVoiceBridgeWsUrl(18490, 'secret token')).toBe('ws://127.0.0.1:18490/ws');
    expect(getVoiceBridgeWsUrl(18490, 'secret token', 'site')).toBe(
      'ws://127.0.0.1:18490/ws?client=site',
    );
  });

  it('sends first-frame WebSocket auth payload only when token is non-empty', () => {
    const send = vi.fn();

    expect(sendVoiceBridgeWsAuth({ send }, undefined)).toBe(false);
    expect(sendVoiceBridgeWsAuth({ send }, '   ')).toBe(false);
    expect(send).not.toHaveBeenCalled();

    expect(sendVoiceBridgeWsAuth({ send }, '  my-secret-token  ')).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(JSON.stringify({ action: 'auth', token: 'my-secret-token' }));
  });

  it('formats byte sizes cleanly for model manager UI', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(714_848)).toBe('698.1 KB');
    expect(formatBytes(34_192_850)).toBe('32.6 MB');
  });

  it('calls model status, install, and delete endpoints with auth headers', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            state: 'downloading',
            model_id: 'uz',
            model_name: "O'zbek tili",
            downloaded_bytes: 1000,
            total_bytes: 2000,
            percent: 50,
            message: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            installed: ['silero_vad', 'tinypar', 'uz'],
            voice_ready: true,
            models: [],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            deleted: 'en-ru-uk',
            voice_ready: true,
            models: [],
          }),
          { status: 200 },
        ),
      );

    const status = await getVoiceBridgeModelStatus(18490, 'tok123');
    expect(status.state).toBe('downloading');
    expect(status.percent).toBe(50);

    const installed = await installVoiceBridgeModels(18490, ['uz'], 'tok123');
    expect(installed.ok).toBe(true);
    expect(installed.voice_ready).toBe(true);
    expect(installed.installed).toContain('uz');

    const deleted = await deleteVoiceBridgeModel(18490, 'en-ru-uk', 'tok123');
    expect(deleted.ok).toBe(true);
    expect(deleted.deleted).toBe('en-ru-uk');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:18490/models/status',
      expect.objectContaining({
        headers: { Authorization: 'Bearer tok123' },
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:18490/models/install',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ ids: ['uz'] }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      'http://127.0.0.1:18490/models/en-ru-uk',
      expect.objectContaining({
        method: 'DELETE',
      }),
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
