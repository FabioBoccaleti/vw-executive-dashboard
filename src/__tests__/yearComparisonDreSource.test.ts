import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadYearComparisonDre } from '@/components/yearComparisonDreSource';
import { loadBaseGerencialDreSnapshot } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import { loadDirectDREDataAsync } from '@/lib/dbStorage';
import { loadDREData } from '@/lib/dataStorage';

vi.mock('@/components/BaseGerencialDashboard/baseGerencialDataProcessor', async original => ({
  ...await original<typeof import('@/components/BaseGerencialDashboard/baseGerencialDataProcessor')>(),
  loadBaseGerencialDreSnapshot: vi.fn(),
}));
vi.mock('@/lib/dbStorage', () => ({ loadDirectDREDataAsync: vi.fn() }));
vi.mock('@/lib/dataStorage', () => ({ loadDREData: vi.fn() }));

const legacyLine = (descricao: string, meses: number[]) => ({ descricao, total: 0, percentTotal: 0, meses });
const janToAug = (value: number) => [...Array(8).fill(value), 0, 0, 0, 0];

describe('loadYearComparisonDre', () => {
  beforeEach(() => {
    vi.mocked(loadDirectDREDataAsync).mockResolvedValue(null);
    vi.mocked(loadDREData).mockReturnValue([
      legacyLine('VOLUME DE VENDAS', janToAug(150)),
      legacyLine('RECEITA OPERACIONAL LIQUIDA', janToAug(1000)),
    ] as any);
    vi.mocked(loadBaseGerencialDreSnapshot).mockResolvedValue({
      months: [9, 10, 11].map(month => ({
        month,
        values: { volumeVendas: 160 + month, receitaOperacionalLiquida: 2000.4 + month },
      })),
    } as any);
  });

  it('preenche setembro a novembro com a Base Gerencial e preserva os meses anteriores', async () => {
    const dre = await loadYearComparisonDre(2026, 'novos', 'vw');

    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith('vw', 2026, 'novos');
    const volume = dre?.find(line => line.descricao === 'VOLUME DE VENDAS');
    const receita = dre?.find(line => line.descricao === 'RECEITA OPERACIONAL LIQUIDA');
    expect(volume?.meses).toEqual([...Array(8).fill(150), 169, 170, 171, 0]);
    expect(receita?.meses.slice(8)).toEqual([2009, 2010, 2011, 0]);
    expect(receita?.total).toBe(8 * 1000 + 2009 + 2010 + 2011);
  });

  it('mantém a DRE salva quando a Base Gerencial não tem meses', async () => {
    vi.mocked(loadBaseGerencialDreSnapshot).mockResolvedValue({ months: [] });

    const dre = await loadYearComparisonDre(2025, 'novos', 'vw');

    expect(dre?.find(line => line.descricao === 'VOLUME DE VENDAS')?.meses).toEqual(janToAug(150));
  });
});
