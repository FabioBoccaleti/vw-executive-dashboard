import { describe, expect, it, vi } from 'vitest';
import { kvKeys } from '@/lib/kvClient';
import { detectLatestDrePeriod } from '@/components/EbitdaDashboard/detectLatestDrePeriod';

vi.mock('@/lib/kvClient', () => ({ kvKeys: vi.fn() }));
vi.mock('@/lib/dbStorage', () => ({ loadDREDataAsync: vi.fn().mockResolvedValue(null) }));

describe('último período da DRE no EBITDA', () => {
  it.each([2027, 2028, 2029])('detecta dados importados em %s', async year => {
    vi.mocked(kvKeys).mockImplementation(async pattern =>
      pattern === 'basege:*' ? [`basege:${year}:M12`] : [],
    );
    expect(await detectLatestDrePeriod('vw')).toEqual({ year, month: 12 });
    expect(await detectLatestDrePeriod('audi')).toEqual({ year, month: 12 });
  });
});
