import { describe, expect, it } from 'vitest';

import { listColumns } from './list-columns';

const item = (value: string, delta?: string) => ({
  label: value,
  value,
  bar: 10,
  ...(delta ? { delta: { text: delta, tone: 'bad' as const } } : {}),
});
const valueEm = (columns: string) => Number.parseFloat(columns.split(' ')[3]);

describe('listColumns', () => {
  it('sizes the value column by the widest value of the whole list', () => {
    const narrow = listColumns([item('88', '+83'), item('75', '+70')], true);
    const wide = listColumns([item('88', '+83'), item('1 215', '+1 197')], true);
    expect(valueEm(wide)).toBeGreaterThan(valueEm(narrow));
    expect(wide.split(' ').slice(0, 3)).toEqual(narrow.split(' ').slice(0, 3));
  });

  it('never uses a content-sized value column and adds a delta column only when needed', () => {
    expect(listColumns([item('2,8 mlrd')], false).split(' ')).toHaveLength(4);
    expect(listColumns([item('5', '+1'), item('4')], false).split(' ')).toHaveLength(5);
    expect(listColumns([item('5')], false)).toMatch(/em$/);
  });
});
