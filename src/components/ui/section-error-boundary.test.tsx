import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SectionErrorBoundary } from './section-error-boundary';

function Boom({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Kutilmagan grafik xatosi');
  }
  return <div>NORMAL SECTION CONTENT</div>;
}

describe('SectionErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('catches render errors, shows role="alert" fallback, and recovers on retry button click', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const user = userEvent.setup();
    let explode = true;

    function ToggleableBoom() {
      return <Boom shouldThrow={explode} />;
    }

    render(
      <SectionErrorBoundary title="Xarita bo‘limi">
        <ToggleableBoom />
      </SectionErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Xarita bo‘limi');
    expect(alert).toHaveTextContent('Kutilmagan grafik xatosi');
    expect(errorSpy).toHaveBeenCalled();

    explode = false;
    await user.click(screen.getByRole('button', { name: /Qayta urinish/i }));
    expect(screen.getByText('NORMAL SECTION CONTENT')).toBeInTheDocument();
  });

  it('resets error state automatically when resetKey changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { rerender } = render(
      <SectionErrorBoundary resetKey="/route-a">
        <Boom shouldThrow={true} />
      </SectionErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <SectionErrorBoundary resetKey="/route-b">
        <Boom shouldThrow={false} />
      </SectionErrorBoundary>,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('NORMAL SECTION CONTENT')).toBeInTheDocument();
  });
});
