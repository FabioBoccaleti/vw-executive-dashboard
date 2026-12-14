import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kvGet } from '@/lib/kvClient';
import { getDespachanteServices } from '../components/VendasBonificacoesDashboard/ServicosDespachante/storage';

vi.mock('@/lib/kvClient', () => ({
  kvDelete: vi.fn(),
  kvGet: vi.fn(),
  kvKeys: vi.fn(),
  kvSet: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(kvGet).mockResolvedValue(null);
});

describe('catálogo de serviços de despachante', () => {
  it('classifica serviços antigos sem categoria como Novos', async () => {
    vi.mocked(kvGet).mockResolvedValue([
      { id: 'legacy', name: 'Serviço existente' },
      { id: 'used', name: 'Serviço de usados', category: 'usados' },
    ]);

    await expect(getDespachanteServices()).resolves.toEqual([
      { id: 'legacy', name: 'Serviço existente', category: 'novos' },
      { id: 'used', name: 'Serviço de usados', category: 'usados' },
    ]);
  });
});
