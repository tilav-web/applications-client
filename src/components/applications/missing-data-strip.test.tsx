import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { Application } from '@/types/models';

import { MissingDataStrip } from './missing-data-strip';

const app = { id: 'a1' } as Application;

const setup = (canEdit: boolean) =>
  render(
    <MemoryRouter>
      <MissingDataStrip app={app} canEdit={canEdit} />
    </MemoryRouter>,
  );

describe('MissingDataStrip', () => {
  it('har bir band tahrirlash sahifasiga focus bilan havola', () => {
    setup(true);
    expect(screen.getByRole('link', { name: 'zarar' })).toHaveAttribute(
      'href',
      '/applications/edit/a1?focus=damage',
    );
    expect(screen.getByRole('link', { name: 'jinoyat usuli' })).toHaveAttribute(
      'href',
      '/applications/edit/a1?focus=crime_method',
    );
  });

  it('faqat o‘qish huquqida ko‘rinmaydi', () => {
    const { container } = setup(false);
    expect(container).toBeEmptyDOMElement();
  });
});
