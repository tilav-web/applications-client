import { describe, expect, it, vi } from 'vitest';

import { apiClient } from '@/lib/axios';

import { workplacesApi } from './references';

describe('workplacesApi.update contract', () => {
  it('maps legacy mahalla_id to neighborhood_id and preserves explicit neighborhood_id', async () => {
    const patchSpy = vi
      .spyOn(apiClient, 'patch')
      .mockResolvedValue({ data: { id: 'wp-1', name: 'Maktab #12' } });

    await workplacesApi.update('wp-1', {
      name: 'Maktab #12',
      mahalla_id: 'nb-legacy-1',
    });

    expect(patchSpy).toHaveBeenCalledWith('/workplaces/wp-1', {
      name: 'Maktab #12',
      neighborhood_id: 'nb-legacy-1',
    });

    patchSpy.mockClear();
    await workplacesApi.update('wp-1', {
      name: 'Maktab #12',
      neighborhood_id: 'nb-canonical-2',
      mahalla_id: 'nb-ignored',
    });

    expect(patchSpy).toHaveBeenCalledWith('/workplaces/wp-1', {
      name: 'Maktab #12',
      neighborhood_id: 'nb-canonical-2',
    });

    patchSpy.mockRestore();
  });
});
