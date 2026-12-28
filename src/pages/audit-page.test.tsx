import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { auditApi } from '@/lib/api';
import { useAuthStore } from '@/store/use-auth-store';
import { renderAt } from '@/test/url-router';

import { AuditPage } from './audit-page';

const pending = () => new Promise<never>(() => undefined);

describe('AuditPage URL', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: { id: 'u1', role: 'SUPER_ADMIN' } as never });
    vi.spyOn(auditApi, 'getLogs').mockImplementation(pending);
    vi.spyOn(auditApi, 'getSettings').mockImplementation(pending);
    vi.spyOn(auditApi, 'getStats').mockImplementation(pending);
  });
  afterEach(() => vi.restoreAllMocks());

  const lastLogs = () => vi.mocked(auditApi.getLogs).mock.calls.at(-1)?.[0];

  it('reads filters from the URL, writes a choice and restores it on back', async () => {
    const view = renderAt(<AuditPage />, '/audit?severity=WARNING&page=2&search=abc');
    await waitFor(() => expect(auditApi.getLogs).toHaveBeenCalledTimes(1));
    expect(lastLogs()).toMatchObject({ severity: 'WARNING', page: 2, search: 'abc' });

    fireEvent.change(screen.getByDisplayValue('Diqqat (WARNING)'), {
      target: { value: 'CRITICAL' },
    });
    await waitFor(() => expect(view.params().get('severity')).toBe('CRITICAL'));
    expect(view.params().has('page')).toBe(false);
    await view.back();
    // So'rov keshdan olinadi — ko'rinish va URL tekshiriladi
    expect(screen.getByDisplayValue('Diqqat (WARNING)')).toBeInTheDocument();
    expect(view.params().get('page')).toBe('2');
  });
});
