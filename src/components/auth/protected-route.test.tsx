import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/store';
import type { AuthUser } from '@/types/auth';

import { ProtectedRoute, RoleRoute } from './protected-route';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'auth-1',
    username: 'officer',
    role: 'STAFF',
    is_root: false,
    profile: null,
    ...overrides,
  };
}

describe('ProtectedRoute & RoleRoute', () => {
  const fetchProfileMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    fetchProfileMock.mockClear();
    useAuthStore.setState({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      fetchProfile: fetchProfileMock,
    });
  });

  it('redirects unauthenticated visitors to /login without fetching profile', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>LOGIN PAGE</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>SECRET DASHBOARD</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
    expect(screen.queryByText('SECRET DASHBOARD')).not.toBeInTheDocument();
    expect(fetchProfileMock).not.toHaveBeenCalled();
  });

  it('renders outlet and invokes fetchProfile strictly once when authenticated', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      user: makeUser(),
    });

    const { rerender } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>SECRET DASHBOARD</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('SECRET DASHBOARD')).toBeInTheDocument();
    expect(fetchProfileMock).toHaveBeenCalledTimes(1);

    rerender(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>SECRET DASHBOARD</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(fetchProfileMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed in RoleRoute when role is missing (null while loading, redirect when idle)', () => {
    useAuthStore.setState({ isAuthenticated: true, isLoading: true, user: null });
    const { container, rerender } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/" element={<div>HOME PAGE</div>} />
          <Route
            path="/admin"
            element={
              <RoleRoute allowedRoles={['ADMIN']}>
                <div>ADMIN PANEL</div>
              </RoleRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(container.textContent).toBe('');

    act(() => {
      useAuthStore.setState({ isLoading: false, user: null });
    });
    rerender(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/" element={<div>HOME PAGE</div>} />
          <Route
            path="/admin"
            element={
              <RoleRoute allowedRoles={['ADMIN']}>
                <div>ADMIN PANEL</div>
              </RoleRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('HOME PAGE')).toBeInTheDocument();
  });

  it('enforces allowedRoles, disallowedRoles, and requiresRoot strictly', () => {
    const renderRoleGuard = (props: {
      allowedRoles?: string[];
      disallowedRoles?: string[];
      requiresRoot?: boolean;
    }) =>
      render(
        <MemoryRouter initialEntries={['/guarded']}>
          <Routes>
            <Route path="/" element={<div>HOME FALLBACK</div>} />
            <Route
              path="/guarded"
              element={
                <RoleRoute {...props}>
                  <div>PROTECTED CONTENT</div>
                </RoleRoute>
              }
            />
          </Routes>
        </MemoryRouter>,
      );

    // disallowedRoles blocks BOSS
    useAuthStore.setState({ user: makeUser({ role: 'BOSS' }) });
    const r1 = renderRoleGuard({ disallowedRoles: ['BOSS', 'USER'] });
    expect(screen.getByText('HOME FALLBACK')).toBeInTheDocument();
    r1.unmount();

    // allowedRoles rejects STAFF when only ADMIN allowed
    useAuthStore.setState({ user: makeUser({ role: 'STAFF' }) });
    const r2 = renderRoleGuard({ allowedRoles: ['ADMIN', 'SUPER_ADMIN'] });
    expect(screen.getByText('HOME FALLBACK')).toBeInTheDocument();
    r2.unmount();

    // requiresRoot rejects non-root SUPER_ADMIN
    useAuthStore.setState({ user: makeUser({ role: 'SUPER_ADMIN', is_root: false }) });
    const r3 = renderRoleGuard({ requiresRoot: true });
    expect(screen.getByText('HOME FALLBACK')).toBeInTheDocument();
    r3.unmount();

    // requiresRoot allows root SUPER_ADMIN
    useAuthStore.setState({ user: makeUser({ role: 'SUPER_ADMIN', is_root: true }) });
    renderRoleGuard({ allowedRoles: ['SUPER_ADMIN'], requiresRoot: true });
    expect(screen.getByText('PROTECTED CONTENT')).toBeInTheDocument();
  });
});
