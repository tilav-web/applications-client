import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/store/use-auth-store';

import { AppSidebar } from './app-sidebar';

const show = (role: string) => {
  useAuthStore.setState({ user: { username: 'sinov', role } as never, isAuthenticated: true });
  render(
    <MemoryRouter initialEntries={['/']}>
      <AppSidebar />
    </MemoryRouter>,
  );
};

afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null, isAuthenticated: false });
});

describe('AppSidebar: Eslatmalar', () => {
  it.each(['SUPER_ADMIN', 'STAFF', 'DISTRICT_OFFICER'])('is not in the menu for %s', (role) => {
    show(role);
    expect(screen.getByRole('link', { name: 'Plastik Kartalar' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Eslatmalar' })).toBeNull();
  });
});
