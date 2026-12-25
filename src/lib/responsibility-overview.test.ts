import { describe, expect, it } from 'vitest';

import type { ResponsibilityOverview } from '@/lib/api';

import {
  buildOverviewRows,
  countResponsibilitiesByUser,
  usersWithoutResponsibility,
} from './responsibility-overview';

const user = (id: string, role = 'DISTRICT_OFFICER') => ({
  id,
  username: id,
  role,
  first_name: null,
  last_name: null,
  districts_count: 1,
});
const data: ResponsibilityOverview = {
  users: [user('a'), user('b'), user('boss', 'BOSS')],
  assignments: [
    {
      user_id: 'a',
      entity_type: 'APPLICATION',
      criterion: 'CRIME_METHOD',
      crime_method_id: 'm1',
      source: 'ADMIN',
    },
    {
      user_id: 'a',
      entity_type: 'APPLICATION',
      criterion: 'MIN_AMOUNT',
      min_amount: 50_000_000,
      source: 'SELF',
    },
  ],
  counts: [
    { entity_type: 'APPLICATION', crime_method_id: 'm1', crime_id: 'c1', count: 3 },
    { entity_type: 'APPLICATION', crime_method_id: 'm2', crime_id: 'c1', count: 4 },
    { entity_type: 'CRIMINAL_CASE', crime_method_id: 'm1', crime_id: null, count: 90 },
  ],
};
const methods = [
  { id: 'm1', name: 'APK', group_name: 'G' },
  { id: 'm2', name: 'Fishing', group_name: 'G' },
];
const crimes = [{ id: 'c1', article: '168', title: 'Firibgarlik' }];

describe('responsibility overview', () => {
  it('sums counts per method and crime inside one record kind, busiest first', () => {
    const rows = buildOverviewRows(data, 'APPLICATION', methods, crimes);
    expect(rows.map((r) => [r.label, r.count, r.owners.map((o) => o.user.id)])).toEqual([
      ['Zarar 50 000 000 so‘mdan yuqori', null, ['a']],
      ['168 — Firibgarlik', 7, []],
      ['Fishing', 4, []],
      ['APK', 3, ['a']],
    ]);
    expect(buildOverviewRows(data, 'CRIMINAL_CASE', methods, crimes)[0]).toMatchObject({
      label: 'APK',
      count: 90,
      owners: [],
    });
  });

  it('counts criteria per user and record kind', () => {
    expect([...countResponsibilitiesByUser(data.assignments)]).toEqual([['a', { APPLICATION: 2 }]]);
  });

  it('lists officers without any responsibility, not leaders', () => {
    expect(usersWithoutResponsibility(data).map((u) => u.id)).toEqual(['b']);
  });
});
