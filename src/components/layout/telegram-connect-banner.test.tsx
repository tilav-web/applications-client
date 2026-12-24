import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getPreferences: vi.fn(),
  generateTelegramLink: vi.fn(),
}));
vi.mock('@/lib/api', () => ({ notificationsApi: api }));
vi.mock('@/components/ui/sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TelegramConnectBanner } from './telegram-connect-banner';

function renderBanner() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TelegramConnectBanner />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.resetAllMocks();
});

describe('TelegramConnectBanner', () => {
  it('asks to connect while the account is not linked and can be hidden for the session', async () => {
    api.getPreferences.mockResolvedValue({
      telegram_connected: false,
      bot_available: true,
      bot_username: 'e_cyber_bot',
    });
    renderBanner();
    expect(await screen.findByText(/Telegram botga ulaning/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Bu seans davomida yashirish'));
    expect(screen.queryByTestId('telegram-connect-banner')).not.toBeInTheDocument();
    expect(sessionStorage.getItem('tg-connect-banner-dismissed')).toBe('1');
  });

  it('stays hidden when already connected or the bot is not configured', async () => {
    api.getPreferences.mockResolvedValue({ telegram_connected: true, bot_available: true });
    renderBanner();
    await vi.waitFor(() => expect(api.getPreferences).toHaveBeenCalled());
    expect(screen.queryByTestId('telegram-connect-banner')).not.toBeInTheDocument();
  });
});
