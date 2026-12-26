import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ChangeCatalogSection, NotificationItem } from '@/lib/api';

import { ChangeLines } from './change-lines';
import { parseChangeNotice } from './change-notice';
import { ChangeRulesSettings } from './change-rules-settings';

const groups = [
  {
    key: 'status',
    label: 'Holat',
    default_on: true,
    fields: [
      { key: 'status_id', label: 'Status' },
      { key: 'closed_at', label: 'Yopilgan sana' },
    ],
  },
  {
    key: 'text',
    label: 'Matn',
    default_on: false,
    fields: [{ key: 'description', label: 'Fabula' }],
  },
];
const sections: ChangeCatalogSection[] = [
  { kind: 'APPLICATION', label: 'Murojaatlar', noun: 'murojaat', groups },
  { kind: 'CRIMINAL_CASE', label: 'Jinoyatlar', noun: 'jinoyat ishi', groups },
];

afterEach(cleanup);

function setup(value = {}, silentKinds: string[] = []) {
  const onSave = vi.fn();
  render(
    <ChangeRulesSettings
      sections={sections}
      value={value}
      silentKinds={silentKinds}
      saving={false}
      onSave={onSave}
    />,
  );
  return onSave;
}
const saveButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Saqlash' });

describe('ChangeRulesSettings', () => {
  it('saves only what differs from the defaults, separately for each section', () => {
    const onSave = setup();
    expect(saveButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /^Holat/ }));
    fireEvent.click(screen.getByLabelText('Yopilgan sana'));
    fireEvent.click(screen.getByRole('tab', { name: 'Jinoyatlar' }));
    fireEvent.click(screen.getByLabelText('Matn: hammasi'));
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({
      APPLICATION: { closed_at: false },
      CRIMINAL_CASE: { description: true },
    });
  });

  it('a partly chosen group is shown as partial, and returning to the default is not a change', () => {
    setup({ APPLICATION: { closed_at: false } });
    const group = screen.getByLabelText<HTMLInputElement>('Holat: hammasi');
    expect(group.indeterminate).toBe(true);
    fireEvent.click(group);
    expect(group.checked).toBe(true);
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Holat/ }));
    fireEvent.click(screen.getByLabelText('Yopilgan sana'));
    expect(saveButton().disabled).toBe(true);
  });

  it('explains when the section is switched off or nothing is chosen', () => {
    setup({ APPLICATION: { status_id: false, closed_at: false } }, ['APPLICATION']);
    expect(screen.getByText(/yuqorida o‘chirilgan/)).toBeTruthy();
    expect(screen.getByText(/Hech narsa tanlanmagan/)).toBeTruthy();
  });
});

describe('change notice in the bell', () => {
  const item = (over: object): NotificationItem =>
    ({ type: 'RECORD_CHANGED', metadata: null, ...over }) as NotificationItem;

  it('shows old and new values, the person and the time', () => {
    const notice = parseChangeNotice(
      item({
        metadata: {
          changes: [
            { key: 'status_id', op: 'edit', label: 'Status', old: 'Yangi', new: 'Jarayonda' },
          ],
          more: 3,
          actor: 'Karimov Ali',
          role: 'Hodim',
          at: '2026-12-26T09:32:00.000Z',
          reasons: ['Usul: APK'],
        },
      }),
    );
    render(<ChangeLines notice={notice!} />);
    expect(screen.getByText('Yangi').className).toContain('line-through');
    expect(screen.getByText('Jarayonda')).toBeTruthy();
    expect(screen.getByText('Karimov Ali')).toBeTruthy();
    expect(screen.getByText(/yana 3 ta/)).toBeTruthy();
  });

  it('older and summary notices keep their plain text', () => {
    expect(parseChangeNotice(item({ type: 'STATUS_CHANGED' }))).toBeNull();
    expect(parseChangeNotice(item({ metadata: { bulk: true, count: 7 } }))).toBeNull();
  });
});
