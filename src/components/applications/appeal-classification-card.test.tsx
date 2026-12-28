import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { applicationsApi } from '@/lib/api';
import type { CitizenPreviousApplication } from '@/types/models';

import { AppealClassificationCard } from './appeal-classification-card';

const prevApp = (id: string, number: string, date: string) =>
  ({
    id,
    application_number: number,
    date,
    status_name: 'Yangi',
  }) as CitizenPreviousApplication;

afterEach(() => vi.restoreAllMocks());

function renderCard(repeatType: 'PRIMARY' | 'REPEAT') {
  vi.spyOn(applicationsApi, 'getByCitizen').mockResolvedValue([
    prevApp('old', '10/2026', '2026-01-10'),
    prevApp('new', '20/2026', '2026-05-20'),
  ]);
  const onType = vi.fn();
  const onParent = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppealClassificationCard
        selectedCitizenId="cit-1"
        repeatType={repeatType}
        onRepeatTypeChange={onType}
        parentApplicationId={null}
        onParentApplicationChange={onParent}
        repeatReason=""
        onRepeatReasonChange={vi.fn()}
        isReviewTerminated={false}
        onIsReviewTerminatedChange={vi.fn()}
        terminationNote=""
        onTerminationNoteChange={vi.fn()}
      />
    </QueryClientProvider>,
  );
  return { onType, onParent };
}

describe('AppealClassificationCard: takroriy murojaat taklifi', () => {
  it('birlamchi holatda oxirgi arizani birinchi ko‘rsatib, bir bosishda bog‘laydi', async () => {
    const { onType, onParent } = renderCard('PRIMARY');
    const marker = await screen.findByText('Oxirgi');
    expect(marker.parentElement?.textContent).toContain('20/2026');

    fireEvent.click(screen.getAllByRole('button', { name: 'Takroriy' })[0]);
    expect(onType).toHaveBeenCalledWith('REPEAT');
    expect(onParent).toHaveBeenCalledWith('new', expect.objectContaining({ id: 'new' }));
  });

  it('takroriy tanlangan, ota ariza tanlanmagan holatda ham oxirgisi birinchi', async () => {
    const { onParent } = renderCard('REPEAT');
    const marker = await screen.findByText('Oxirgi');

    fireEvent.click(marker.closest('button')!);
    expect(onParent).toHaveBeenCalledWith('new', expect.objectContaining({ id: 'new' }));
  });
});
