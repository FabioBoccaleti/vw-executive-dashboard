import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kvGet, kvKeys, kvSet } from '@/lib/kvClient';
import {
  getAllImportedMesesData,
  getActiveBaseGerencialDreAdjustments,
  getBaseGerencialMes,
  loadClassificacoesConta,
  loadBaseGerencialDreAdjustments,
  loadClassificacaoRevendas,
  loadRegrasDre,
} from '@/components/BaseGerencialDashboard/baseGerencialStorage';
import {
  loadBaseGerencialDreSnapshot,
  processDepartamentoData,
} from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import {
  initializeInfluenciaAudiSimulation,
  loadInfluenciaAudiDF,
  saveInfluenciaAudiDF,
} from '@/components/EbitdaDashboard/ebitdaInfluenciaAudiStorage';
import type { InfluenciaDFRule } from '@/components/EbitdaDashboard/ebitdaInfluenciaStorage';
import {
  computeSimulatedAudiFinanceByDreDepartment,
  detectLatestSimulatedAudiDrePeriod,
  loadSimulatedAudiDreAccountDetails,
  loadSimulatedAudiDreRows,
  loadSimulatedAudiAccountGroups,
  loadSimulatedAudiExcludedAccounts,
  loadSimulatedAudiExcludedRevendas,
  loadSimulatedAudiFinancialAccounts,
  loadSimulatedAudiRevendas,
  refreshSimulatedAudiDreRows,
  saveSimulatedAudiExcludedRevendas,
  saveSimulatedAudiExcludedAccounts,
} from '@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage';

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn(),
  kvKeys: vi.fn(),
  kvSet: vi.fn(),
}));

vi.mock('@/components/BaseGerencialDashboard/baseGerencialStorage', () => ({
  getAllImportedMesesData: vi.fn(),
  getActiveBaseGerencialDreAdjustments: vi.fn(),
  getBaseGerencialMes: vi.fn(),
  loadBaseGerencialDreAdjustments: vi.fn(),
  loadClassificacoesConta: vi.fn(),
  loadClassificacaoRevendas: vi.fn(),
  loadRegrasDre: vi.fn(),
}));

vi.mock('@/components/BaseGerencialDashboard/baseGerencialDataProcessor', () => ({
  getBaseGerencialAccountId: (account: string) => account.split(' - ')[0],
  loadBaseGerencialDreSnapshot: vi.fn(),
  processConsolidadoData: vi.fn(),
  processDepartamentoData: vi.fn(),
  processDepartamentoDataRaw: vi.fn(),
}));

const persisted = new Map<string, unknown>();

beforeEach(() => {
  vi.resetAllMocks();
  persisted.clear();
  vi.mocked(kvGet).mockImplementation(async key => persisted.get(key) ?? null);
  vi.mocked(kvSet).mockImplementation(async (key, value) => {
    persisted.set(key, value);
    return true;
  });
  vi.mocked(kvKeys).mockResolvedValue([]);
  vi.mocked(getBaseGerencialMes).mockImplementation(async (year, month, scope) =>
    scope === 'simulacao' && year === 2026 && month === 1
      ? { rows: [], totalRow: null, importedAt: '', fileName: 'simulacao.txt' }
      : null
  );
  vi.mocked(getAllImportedMesesData).mockResolvedValue([]);
  vi.mocked(loadClassificacaoRevendas).mockResolvedValue({});
  vi.mocked(getActiveBaseGerencialDreAdjustments).mockImplementation((adjustments, marca, department, year, month) =>
    adjustments.filter(adjustment =>
      adjustment.marca === marca &&
      adjustment.departamento === department &&
      adjustment.year === year &&
      adjustment.month === month &&
      adjustment.status === 'active'
    )
  );
  vi.mocked(loadBaseGerencialDreAdjustments).mockResolvedValue([]);
  vi.mocked(loadRegrasDre).mockResolvedValue({});
  vi.mocked(loadBaseGerencialDreSnapshot).mockResolvedValue({
    months: [{
      month: 1,
      values: {
        volumeVendas: 42,
        receitaOperacionalLiquida: 100,
        lucroLiquidoExercicio: 25,
      },
    }],
  });
  vi.mocked(loadClassificacoesConta).mockResolvedValue({
    '5.1.1': 'despesas_financeiras',
    '5.1.2': 'despesas_pessoal',
  });
  vi.mocked(processDepartamentoData).mockResolvedValue({
    grupos: {
      despesas_financeiras: {
        contas: [
          { conta: '5.1.1', valor: 10 },
          { conta: '5.1.2', valor: 5 },
        ],
        subtotal: 15,
      },
    },
    total: 15,
  } as Awaited<ReturnType<typeof processDepartamentoData>>);
});

describe('Ebitda Simulado Audi', () => {
  it('copia a regra do Ebitda Audi uma única vez e salva a regra simulada separadamente', async () => {
    const audiRule: InfluenciaDFRule = {
      targetField: 'despPessoal',
      sign: -1,
      zeroedLines: [],
      selectedContas: ['5.1.1'],
    };
    persisted.set('ebitda:audi:influencia_df', audiRule);

    await initializeInfluenciaAudiSimulation();
    expect(persisted.get('ebitda:simulacao_audi:influencia_df')).toEqual(audiRule);

    persisted.set('ebitda:audi:influencia_df', {
      targetField: 'outrasReceitasFinanceiras',
      sign: 1,
      zeroedLines: [],
    });
    await initializeInfluenciaAudiSimulation();
    expect(await loadInfluenciaAudiDF('simulacao')).toEqual(audiRule);

    const editedRule: InfluenciaDFRule = { ...audiRule, targetField: 'despesasNaoOperacionais' };
    await saveInfluenciaAudiDF(editedRule, 'simulacao');
    expect(await loadInfluenciaAudiDF('simulacao')).toEqual(editedRule);
    expect(await loadInfluenciaAudiDF('audi')).toMatchObject({ targetField: 'outrasReceitasFinanceiras' });
  });

  it('monta a DRE somente a partir dos períodos e configurações da Simulação', async () => {
    const rows = await loadSimulatedAudiDreRows(2026, ['4']);

    expect(rows[0]?.novos.quant).toBe('42');
    expect(rows[0]?.novos.receitaOperacionalLiquida).toBe('100');
    expect(rows[1]).toBeNull();
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith(
      'audi',
      2026,
      'novos',
      'simulacao',
      new Set(['4']),
      new Set(),
      new Set(Array.from({ length: 12 }, (_, index) => index + 1)),
    );
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledTimes(6);
  });

  it('reuses saved DRE rows on entry and refreshes only the selected month', async () => {
    const firstLoad = await loadSimulatedAudiDreRows(2026);
    expect(firstLoad[0]?.novos.quant).toBe('42');
    vi.mocked(loadBaseGerencialDreSnapshot).mockClear();

    const cachedLoad = await loadSimulatedAudiDreRows(2026);
    expect(cachedLoad).toEqual(firstLoad);
    expect(loadBaseGerencialDreSnapshot).not.toHaveBeenCalled();

    const refreshedRows = await refreshSimulatedAudiDreRows(2026, 1);
    expect(refreshedRows[0]?.novos.quant).toBe('42');
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledTimes(6);
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith(
      'audi',
      2026,
      'novos',
      'simulacao',
      new Set(),
      new Set(),
      new Set([1]),
    );
  });

  it('detecta períodos somente no namespace simulado e filtra contas financeiras simuladas', async () => {
    vi.mocked(kvKeys).mockResolvedValue([
      'basege:2026:M12',
      'basegesim:2026:M01',
    ]);

    expect(await detectLatestSimulatedAudiDrePeriod()).toEqual({ year: 2026, month: 1 });
    expect(getBaseGerencialMes).toHaveBeenCalledWith(2026, 1, 'simulacao');
    expect(await loadSimulatedAudiFinancialAccounts()).toEqual(['5.1.1']);
  });

  it('calcula despesas por departamento usando a classificação e os dados simulados', async () => {
    const result = await computeSimulatedAudiFinanceByDreDepartment(2026, 1, ['5.1.1']);

    expect(result).toEqual({
      novos: 10,
      usados: 10,
      pecas: 10,
      oficina: 10,
      funilaria: 10,
      adm: 20,
    });
    expect(processDepartamentoData).toHaveBeenCalledTimes(7);
    expect(vi.mocked(processDepartamentoData).mock.calls.every(call => call[4] === 'simulacao')).toBe(true);
  });

  it('reuses saved financial calculations and recomputes them on forced refresh', async () => {
    const first = await computeSimulatedAudiFinanceByDreDepartment(2026, 1, ['5.1.1']);
    vi.mocked(processDepartamentoData).mockClear();

    const cached = await computeSimulatedAudiFinanceByDreDepartment(2026, 1, ['5.1.1']);
    expect(cached).toEqual(first);
    expect(processDepartamentoData).not.toHaveBeenCalled();

    await computeSimulatedAudiFinanceByDreDepartment(2026, 1, ['5.1.1'], [], [], { forceRefresh: true });
    expect(processDepartamentoData).toHaveBeenCalledTimes(7);
  });

  it('detalha contas da regra simulada e inclui ajustes e influência selecionada', async () => {
    vi.mocked(loadRegrasDre).mockResolvedValue({
      outras_receitas_operacionais: ['despesas_pessoal'],
    });
    vi.mocked(loadBaseGerencialDreAdjustments).mockResolvedValue([{
      id: 'adjustment-1',
      marca: 'audi',
      departamento: 'veiculos_novos',
      year: 2026,
      month: 1,
      amount: 2,
      reason: 'Ajuste de teste',
      status: 'active',
      createdAt: '',
      createdBy: '',
    }]);
    vi.mocked(processDepartamentoData).mockResolvedValue({
      grupos: {
        despesas_financeiras: {
          contas: [
            { conta: '5.1.1', valor: 10 },
            { conta: '5.1.3', valor: 4 },
          ],
          subtotal: 14,
        },
        despesas_pessoal: {
          contas: [{ conta: '5.1.2', valor: 5 }],
          subtotal: 5,
        },
      },
      total: 19,
    } as Awaited<ReturnType<typeof processDepartamentoData>>);

    const details = await loadSimulatedAudiDreAccountDetails(
      2026,
      1,
      'novos',
      'outrasReceitasOperacionais',
      {
        targetField: 'outrasReceitasOperacionais',
        sign: -1,
        zeroedLines: [],
        selectedContas: ['5.1.1'],
      },
    );

    expect(details).toEqual([
      { account: '5.1.2', value: 5 },
      { account: 'Ajustes da Simulação', value: -2 },
      { account: '5.1.1', value: -10 },
    ]);
    expect(loadRegrasDre).toHaveBeenCalledWith('simulacao');
    expect(loadBaseGerencialDreAdjustments).toHaveBeenCalledWith('simulacao');
    expect(processDepartamentoData).toHaveBeenCalledWith(
      'audi',
      'veiculos_novos',
      2026,
      1,
      'simulacao',
      new Set(),
    );
  });

  it('não mostra contas em linhas zeradas nem na ROL da Administração', async () => {
    const zeroed = await loadSimulatedAudiDreAccountDetails(
      2026,
      1,
      'novos',
      'despFinanceirasNaoOperacional',
      {
        targetField: 'despPessoal',
        sign: -1,
        zeroedLines: ['despFinanceirasNaoOperacional'],
      },
    );
    const administrationRevenue = await loadSimulatedAudiDreAccountDetails(
      2026,
      1,
      'adm',
      'receitaOperacionalLiquida',
    );

    expect(zeroed).toEqual([]);
    expect(administrationRevenue).toEqual([]);
    expect(processDepartamentoData).not.toHaveBeenCalled();
  });

  it('salva as revendas excluídas e lista somente as revendas classificadas como Audi na Simulação', async () => {
    vi.mocked(loadClassificacaoRevendas).mockResolvedValue({
      '4': 'audi',
      '5': 'audi',
      '1': 'vw',
    });
    vi.mocked(getAllImportedMesesData).mockResolvedValue([{
      rows: [
        { conta: '4 - SORANA AUDI (Revenda)', isMain: false, saldoAnterior: 0, valDebito: 0, valCredito: 0, saldoPeriodo: 0, saldoAtual: 0 },
        { conta: '5 - SORANA PINHEIROS FARMA (Revenda)', isMain: false, saldoAnterior: 0, valDebito: 0, valCredito: 0, saldoPeriodo: 0, saldoAtual: 0 },
        { conta: '1 - SORANA NORTE (Revenda)', isMain: false, saldoAnterior: 0, valDebito: 0, valCredito: 0, saldoPeriodo: 0, saldoAtual: 0 },
      ],
      totalRow: null,
      importedAt: '',
      fileName: '',
    }]);

    await saveSimulatedAudiExcludedRevendas(['5', '4', '5']);

    expect(await loadSimulatedAudiExcludedRevendas()).toEqual(['4', '5']);
    expect(await loadSimulatedAudiRevendas()).toEqual([
      { id: '4', name: 'SORANA AUDI' },
      { id: '5', name: 'SORANA PINHEIROS FARMA' },
    ]);
    expect(getAllImportedMesesData).toHaveBeenCalledWith('simulacao');
    vi.mocked(getAllImportedMesesData).mockClear();
    expect(await loadSimulatedAudiRevendas()).toEqual([
      { id: '4', name: 'SORANA AUDI' },
      { id: '5', name: 'SORANA PINHEIROS FARMA' },
    ]);
    expect(getAllImportedMesesData).not.toHaveBeenCalled();
    expect(loadClassificacaoRevendas).toHaveBeenCalledWith('simulacao');
  });

  it('salva contas excluídas separadamente e lista contas por linha incluindo influência financeira', async () => {
    vi.mocked(loadRegrasDre).mockResolvedValue({ despesas_pessoal: ['despesas_pessoal'] });
    await saveSimulatedAudiExcludedAccounts(['5.1.1', '5.1.2', '5.1.1']);
    expect(await loadSimulatedAudiExcludedAccounts()).toEqual(['5.1.1', '5.1.2']);
    const groups = await loadSimulatedAudiAccountGroups({
      targetField: 'despPessoal',
      sign: -1,
      selectedContas: ['5.1.1'],
    });
    expect(groups.find(group => group.label.includes('Pessoal'))?.accounts).toEqual(['5.1.1', '5.1.2']);
  });

  it('exclui contas também da influência financeira e do detalhamento', async () => {
    vi.mocked(loadRegrasDre).mockResolvedValue({ despesas_pessoal: ['despesas_financeiras'] });
    const rule: InfluenciaDFRule = { targetField: 'despPessoal', sign: -1 };
    const details = await loadSimulatedAudiDreAccountDetails(2026, 1, 'novos', 'despPessoal', rule, [], ['5.1.1']);
    expect(details).toEqual([
      { account: '5.1.2', value: 5 },
      { account: '5.1.2', value: -5 },
    ]);
    const finance = await computeSimulatedAudiFinanceByDreDepartment(2026, 1, undefined, [], ['5.1.1']);
    expect(finance.novos).toBe(5);
    expect(finance.adm).toBe(10);
  });
});
