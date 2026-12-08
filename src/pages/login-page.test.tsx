import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '@/lib/axios';
import { useAuthStore } from '@/store';

import { LoginPage } from './login-page';

describe('LoginPage', () => {
  const setAuthMock = vi.fn();

  beforeEach(() => {
    setAuthMock.mockClear();
    useAuthStore.setState({
      isAuthenticated: false,
      user: null,
      setAuth: setAuthMock,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderLogin = () =>
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>DASHBOARD HOME</div>} />
        </Routes>
      </MemoryRouter>,
    );

  it('shows validation error on empty submit and toggles password visibility', async () => {
    const user = userEvent.setup();
    renderLogin();

    const passwordInput = screen.getByLabelText('Parol');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: "Parolni ko'rsatish" }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    // Submit form directly to bypass native HTML5 required constraint
    fireEvent.submit(passwordInput.closest('form')!);
    expect(await screen.findByText('Login va parolni kiriting')).toBeInTheDocument();
  });

  it('displays server error message and network outage message on failed login', async () => {
    const user = userEvent.setup();
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce({ response: { data: { message: "Login yoki parol noto'g'ri" } } })
      .mockRejectedValueOnce(new Error('Network Error'));

    renderLogin();

    await user.type(screen.getByLabelText('Login'), 'officer01');
    await user.type(screen.getByLabelText('Parol'), 'WrongPass');
    await user.click(screen.getByRole('button', { name: 'Kirish' }));

    expect(await screen.findByText("Login yoki parol noto'g'ri")).toBeInTheDocument();
    expect(setAuthMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Kirish' }));
    expect(
      await screen.findByText('Server bilan aloqa yo‘q. Backend ishlayotganini tekshiring.'),
    ).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('submits trimmed credentials, saves auth state, and redirects to dashboard on success', async () => {
    const user = userEvent.setup();
    const fakeUser = {
      id: 'u-1',
      username: 'admin',
      role: 'SUPER_ADMIN' as const,
      is_root: true,
      profile: null,
    };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { access_token: 'jwt-ok', user: fakeUser },
    });

    renderLogin();

    await user.type(screen.getByLabelText('Login'), '  admin  ');
    await user.type(screen.getByLabelText('Parol'), 'CorrectPass#2026');
    await user.click(screen.getByRole('button', { name: 'Kirish' }));

    await waitFor(() => {
      expect(screen.getByText('DASHBOARD HOME')).toBeInTheDocument();
    });
    expect(postSpy).toHaveBeenCalledWith('/auth/login', {
      username: 'admin',
      password: 'CorrectPass#2026',
    });
    expect(setAuthMock).toHaveBeenCalledWith('jwt-ok', fakeUser);
  });
});
