import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { getOccupationIcon, OCCUPATION_ICON_GROUPS, OCCUPATION_ICONS } from './occupation-icons';

describe('occupation icons', () => {
  it('every icon in the picker groups resolves to a component', () => {
    for (const g of OCCUPATION_ICON_GROUPS)
      for (const n of g.names) expect(OCCUPATION_ICONS[n], n).toBeTruthy();
    expect(getOccupationIcon('constructor')).toBeNull();
    expect(getOccupationIcon(null)).toBeNull();
  });

  it('knows every default icon the server writes to the database', () => {
    const file = resolve(
      __dirname,
      '../../../server/src/modules/applications/occupations/occupation-icons.data.ts',
    );
    if (!existsSync(file)) return; // client alohida tekshirilganda
    const names = [...readFileSync(file, 'utf8').matchAll(/:\s*'([A-Za-z0-9]+)'/g)].map(
      (m) => m[1],
    );
    expect(names.length).toBeGreaterThan(50);
    expect(names.filter((n) => !getOccupationIcon(n))).toEqual([]);
  });
});
