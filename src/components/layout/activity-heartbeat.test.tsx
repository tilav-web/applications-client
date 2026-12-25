import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffActivityApi } from '@/lib/api/staff-activity';

import { ActivityHeartbeat, activitySection } from './activity-heartbeat';

/** jsdom hodisalari isTrusted=false; hodim harakatini taqlid qilish uchun handler to'g'ridan chaqiriladi */
describe('ActivityHeartbeat', () => {
  let handlers: Map<string, (e: Partial<Event>) => void>;
  const move = (isTrusted = true) => handlers.get('pointermove')!({ isTrusted });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] });
    handlers = new Map();
    vi.spyOn(window, 'addEventListener').mockImplementation((name, fn) => {
      handlers.set(name, fn as unknown as (e: Partial<Event>) => void);
    });
    vi.spyOn(staffActivityApi, 'ping').mockResolvedValue();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('pings at most once a minute and only while the person is active', () => {
    render(<ActivityHeartbeat />);
    expect(staffActivityApi.ping).not.toHaveBeenCalled();
    move();
    move();
    expect(staffActivityApi.ping).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10 * 60_000);
    expect(staffActivityApi.ping).toHaveBeenCalledTimes(1);
    move();
    expect(staffActivityApi.ping).toHaveBeenCalledTimes(2);
  });

  it('ignores events made by scripts', () => {
    render(<ActivityHeartbeat />);
    move(false);
    expect(staffActivityApi.ping).not.toHaveBeenCalled();
  });

  it('sends the section only, never the record id', () => {
    expect(activitySection('/')).toBe('dashboard');
    expect(activitySection('/applications/7a1c/relations')).toBe('applications');
  });
});
