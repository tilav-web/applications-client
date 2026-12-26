import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/store/use-auth-store';

import { AppSidebar } from './app-sidebar';

const show = (role: string, path = '/') => {
  useAuthStore.setState({ user: { username: 'sinov', role } as never, isAuthenticated: true });
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppSidebar />
    </MemoryRouter>,
  );
};

afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null, isAuthenticated: false });
});

describe('AppSidebar: Eslatmalar', () => {
  it.each(['SUPER_ADMIN', 'ADMIN', 'BOSS', 'STAFF', 'INSPECTOR'])('is shown to %s', (role) => {
    show(role);
    expect(screen.getByRole('link', { name: 'Eslatmalar' }).getAttribute('href')).toBe(
      '/watch-notes',
    );
  });

  it.each(['DISTRICT_OFFICER', 'OPERATOR'])('is hidden from %s', (role) => {
    show(role);
    expect(screen.getByRole('link', { name: 'Plastik Kartalar' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Eslatmalar' })).toBeNull();
  });

  it('stays highlighted on the new note page', () => {
    show('STAFF', '/watch-notes/new');
    expect(screen.getByRole('link', { name: 'Eslatmalar' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });
});
