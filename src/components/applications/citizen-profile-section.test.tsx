import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { Citizen } from '@/types/models';

import { type CitizenFormState, CitizenProfileSection } from './citizen-profile-section';

const emptyForm: CitizenFormState = {
  full_name: '',
  passport: '',
  phone_number: '',
  pinfl: '',
  address: '',
  birth_date: '',
  gender: '',
};

const existingCitizen: Citizen = {
  id: 'cit-1',
  full_name: 'Karimov Sardorbek Akmalovich',
  passport: 'AB1234567',
  pinfl: '31001901234567',
  phone_number: '+998901112233',
  district_id: 'dist-1',
  neighborhood_id: null,
  address: 'Qarshi sh.',
  birth_date: '1990-01-10',
  gender: 'male',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

vi.mock('@/components/watch-notes/watch-hit-badge', () => ({ WatchHitBadge: () => null }));

describe('CitizenProfileSection (AGENTS.md §1.B deduplication UX)', () => {
  const buildProps = (overrides: Partial<Parameters<typeof CitizenProfileSection>[0]> = {}) => ({
    applicationNumber: '',
    onApplicationNumberChange: vi.fn(),
    selectedCitizenId: null,
    isEditMode: false,
    onUnlinkCitizen: vi.fn(),
    citizenPopoverRef: createRef<HTMLDivElement>(),
    citizenForm: emptyForm,
    onCitizenFormChange: vi.fn(),
    showRequiredRed: false,
    showCitizenPopover: false,
    onShowCitizenPopoverChange: vi.fn(),
    allDistricts: [],
    citizenDistrictId: null,
    onCitizenDistrictChange: vi.fn(),
    allCitizenMahallas: [],
    citizenMahallaId: null,
    onCitizenMahallaChange: vi.fn(),
    isLoadingCitizenMahallas: false,
    canWrite: true,
    onOpenQuickLocation: vi.fn(),
    matchedCitizens: [],
    isSearchingCitizens: false,
    debouncedCitizenFullName: '',
    onSelectCitizen: vi.fn(),
    ...overrides,
  });

  it('shows new-citizen badge initially and selects an existing database citizen from autocomplete popover', async () => {
    const user = userEvent.setup();
    const onSelectCitizen = vi.fn();

    render(
      <CitizenProfileSection
        {...buildProps({
          citizenForm: { ...emptyForm, full_name: 'Karimov' },
          showCitizenPopover: true,
          debouncedCitizenFullName: 'Karimov',
          matchedCitizens: [existingCitizen],
          onSelectCitizen,
        })}
      />,
    );

    expect(screen.getByText('Yangi fuqaro sifatida qayd etiladi')).toBeInTheDocument();
    const matchOption = screen.getByText(/Karimov Sardorbek Akmalovich/i);
    expect(matchOption).toBeInTheDocument();

    await user.click(matchOption);
    expect(onSelectCitizen).toHaveBeenCalledWith(existingCitizen);
  });

  it('displays database-linked badge when citizen is attached and allows unlinking', async () => {
    const user = userEvent.setup();
    const onUnlinkCitizen = vi.fn();

    render(
      <CitizenProfileSection
        {...buildProps({
          selectedCitizenId: existingCitizen.id,
          citizenForm: {
            ...emptyForm,
            full_name: existingCitizen.full_name || '',
            passport: existingCitizen.passport || '',
            gender: 'male',
          },
          onUnlinkCitizen,
        })}
      />,
    );

    expect(screen.getByText('Bazadagi fuqaro biriktirildi')).toBeInTheDocument();
    const unlinkBtn = screen.getByTitle(/Bog‘lanishni bekor qilish/i);
    await user.click(unlinkBtn);
    expect(onUnlinkCitizen).toHaveBeenCalledTimes(1);
  });
});
