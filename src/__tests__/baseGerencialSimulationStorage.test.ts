import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kvGet, kvKeys, kvSet } from '@/lib/kvClient';
import {
  getAllImportedMesesData,
  getBaseGerencialMes,
  initializeBaseGerencialSimulation,
  loadClassificacoesConta,
  saveClassificacoesConta,
  setBaseGerencialMes,
} from '@/components/BaseGerencialDashboard/baseGerencialStorage';

vi.mock('@/lib/kvClient', () => ({
  kvClearPattern: vi.fn(),
  kvGet: vi.fn(),
  kvKeys: vi.fn(),
  kvSet: vi.fn(),
}));

const persisted = new Map<string, unknown>();

beforeEach(() => {
  vi.resetAllMocks();
  persisted.clear();
  vi.mocked(kvGet).mockImplementation(async key => persisted.get(key as string) ?? null);
  vi.mocked(kvSet).mockImplementation(async (key, value) => {
    persisted.set(key as string, value);
    return true;
  });
  vi.mocked(kvKeys).mockImplementation(async pattern => {
    const prefix = (pattern as string).replace('*', '');
    return [...persisted.keys()].filter(key => key.startsWith(prefix));
  });
});

describe('armazenamento da Simulação do Gerencial', () => {
  it('copia as cinco configurações da Base uma única vez', async () => {
    const configSuffixes = [
      'classificacoes_conta',
      'revendas',
      'regras_departamentos',
      'contas_tipo_item',
      'regras_dre',
    ];
    for (const suffix of configSuffixes) {
      persisted.set(`basege:${suffix}`, { source: suffix });
    }

    await initializeBaseGerencialSimulation();

    for (const suffix of configSuffixes) {
      expect(persisted.get(`basegesim:${suffix}`)).toEqual({ source: suffix });
    }
    expect(persisted.get('basegesim:config-initialized')).toBe(true);

    persisted.set('basege:classificacoes_conta', { source: 'updated-base' });
    await initializeBaseGerencialSimulation();
    expect(persisted.get('basegesim:classificacoes_conta')).toEqual({ source: 'classificacoes_conta' });
  });

  it('mantém importações e classificações isoladas entre Base e Simulação', async () => {
    const baseData = { rows: [], totalRow: null, importedAt: 'base', fileName: 'base.txt' };
    const simulationData = { rows: [], totalRow: null, importedAt: 'simulation', fileName: 'simulation.txt' };
    await setBaseGerencialMes(2026, 1, baseData);
    await setBaseGerencialMes(2026, 1, simulationData, 'simulacao');
    await saveClassificacoesConta({ '1': 'receita_vendas' });
    await saveClassificacoesConta({ '1': 'despesas_pessoal' }, 'simulacao');

    expect(await getBaseGerencialMes(2026, 1)).toEqual(baseData);
    expect(await getBaseGerencialMes(2026, 1, 'simulacao')).toEqual(simulationData);
    expect(await getAllImportedMesesData()).toEqual([baseData]);
    expect(await getAllImportedMesesData('simulacao')).toEqual([simulationData]);
    expect(await loadClassificacoesConta()).toEqual({ '1': 'receita_vendas' });
    expect(await loadClassificacoesConta('simulacao')).toEqual({ '1': 'despesas_pessoal' });
  });
});
