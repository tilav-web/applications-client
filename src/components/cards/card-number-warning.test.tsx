import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { CardNumberWarning } from './card-number-warning';

const TEXT = 'Karta raqamida xato bo‘lishi mumkin, tekshiring';

describe('CardNumberWarning', () => {
  afterEach(cleanup);

  it('shows the hint only for a failing 16-digit number', () => {
    const { rerender } = render(<CardNumberWarning value="4111 1111 1111 1112" />);
    expect(screen.queryByText(TEXT)).not.toBeNull();
    rerender(<CardNumberWarning value="4111 1111 1111 1111" />);
    expect(screen.queryByText(TEXT)).toBeNull();
  });
});
