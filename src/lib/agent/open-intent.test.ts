import { describe, expect, it } from 'vitest';

import { asksToOpen, pickOpenTarget } from './open-intent';

const app = (id: string) => ({ label: id, route: `/applications/${id}` });
const ID1 = '0b6f1c2e-6a8d-4c1e-9f7a-2d3c4b5a6e7f';
const ID2 = '1b6f1c2e-6a8d-4c1e-9f7a-2d3c4b5a6e7f';
const list = {
  label: "Ro'yxatni sahifada ochish",
  route: '/applications?crime_id=c1&date_from=2026-12-16',
};

describe('open intent', () => {
  it('detects open commands', () => {
    expect(asksToOpen('Bugun O‘g‘irlik bo‘yicha tushgan arizalarni och')).toBe(true);
    expect(asksToOpen('ochib ber')).toBe(true);
    expect(asksToOpen('Bugun nechta ariza kelib tushdi')).toBe(false);
  });

  it('opens the single matching application', () => {
    expect(pickOpenTarget({ mode: 'facts', links: [list, app(ID1)] })).toBe(`/applications/${ID1}`);
  });

  it('opens the filtered list when several match', () => {
    expect(pickOpenTarget({ mode: 'facts', links: [list, app(ID1), app(ID2)] })).toBe(list.route);
  });

  it('does nothing on errors or empty results', () => {
    expect(pickOpenTarget({ mode: 'error', links: [list] })).toBeNull();
    expect(pickOpenTarget({ mode: 'facts', links: [] })).toBeNull();
  });
});
