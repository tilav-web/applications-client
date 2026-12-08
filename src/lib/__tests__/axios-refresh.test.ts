import axios, { AxiosError, type AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiClient, setInMemoryAccessToken } from '@/lib/axios';

describe('axios 401 refresh interceptor hardening (Bo‘lim 4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setInMemoryAccessToken(null);
  });

  it('marks queued concurrent 401 requests with _retry = true and replays them with fresh token without infinite loop', async () => {
    let resolveRefresh!: (val: { data: { access_token: string } }) => void;
    const refreshSpy = vi.spyOn(axios, 'post').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    let callCount = 0;
    const adapterMock = vi.fn((config: InternalAxiosRequestConfig & { _retry?: boolean }) => {
      callCount += 1;
      // First two concurrent calls fail with 401
      if (callCount <= 2) {
        return Promise.reject(
          new AxiosError('Unauthorized', '401', config, null, {
            status: 401,
            statusText: 'Unauthorized',
            headers: {},
            config,
            data: {},
          }),
        );
      }
      // Second request still fails with 401 after replay -> must NOT loop because _retry is true!
      if (config.url === '/second') {
        expect(config._retry).toBe(true);
        return Promise.reject(
          new AxiosError('Still Unauthorized', '401', config, null, {
            status: 401,
            statusText: 'Unauthorized',
            headers: {},
            config,
            data: {},
          }),
        );
      }
      expect(config._retry).toBe(true);
      expect(config.headers?.Authorization).toBe('Bearer fresh-jwt-token');
      return Promise.resolve({
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      });
    });

    const p1 = apiClient.get('/first', { adapter: adapterMock });
    const p2 = apiClient.get('/second', { adapter: adapterMock });

    // Wait a tick for both requests to enter the interceptor
    await new Promise((r) => setTimeout(r, 10));
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    resolveRefresh({ data: { access_token: 'fresh-jwt-token' } });

    const r1 = await p1;
    expect(r1.data).toEqual({ ok: true });
    await expect(p2).rejects.toThrow('Still Unauthorized');
    // Must never trigger a second /auth/refresh loop!
    expect(refreshSpy).toHaveBeenCalledTimes(1);
  });

  it('does not attach "Bearer undefined" when refresh succeeds via cookie without access_token body', async () => {
    vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: {} });

    let attempts = 0;
    const adapterMock = vi.fn((config: InternalAxiosRequestConfig) => {
      attempts += 1;
      if (attempts === 1) {
        return Promise.reject(
          new AxiosError('Unauthorized', '401', config, null, {
            status: 401,
            statusText: 'Unauthorized',
            headers: {},
            config,
            data: {},
          }),
        );
      }
      const authHeader = (config.headers as AxiosHeaders | undefined)?.Authorization;
      expect(authHeader).not.toBe('Bearer undefined');
      return Promise.resolve({
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      });
    });

    const res = await apiClient.get('/cookie-only', { adapter: adapterMock });
    expect(res.data).toEqual({ ok: true });
  });
});
