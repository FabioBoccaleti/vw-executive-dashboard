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
  type DepartamentoData,
  type GrupoData,
} from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import { createEmptyDreAudiRow } from '@/components/ResumoDREDashboard/dreAudiStorage';
import { createEmptyDreVwRow } from '@/components/ResumoDREDashboard/dreVwStorage';
import {
  computeSimulatedVwFinanceByDreDepartment,
  initializeInfluenciaVwSimulation,
  loadSimulatedVwDreRows,
  loadSimulatedVwExcludedAccounts,
  loadSimulatedVwExcludedRevendas,
  loadSimulatedVwInfluenceRule,
  loadSimulatedVwAccountNatures,
  loadSimulatedVwRevendas,
  refreshSimulatedVwDreRows,
  saveSimulatedVwAccountNatures,
  saveSimulatedVwExcludedAccounts,
  saveSimulatedVwExcludedRevendas,
  saveSimulatedVwInfluenceRule,
} from '@/components/EbitdaDashboard/ebitdaSimulacaoVwStorage';
import { makeInfluenciaOverlay } from '@/components/EbitdaDashboard/ebitdaInfluenciaStorage';
import {
  initializeInfluenciaAudiSimulation,
  loadInfluenciaAudiDF,
  saveInfluenciaAudiDF,
} from '@/components/EbitdaDashboard/ebitdaInfluenciaAudiStorage';
import type { InfluenciaDFRule } from '@/components/EbitdaDashboard/ebitdaInfluenciaStorage';
import {
  calculateSimulatedAudiBreakEven,
  calculateSimulatedVwBreakEven,
  applySimulatedAudiDreAccountAdjustmentsToRow,
  applySimulatedVwDreAccountAdjustmentsToRow,
  computeSimulatedAudiFinanceByDreDepartment,
  detectLatestSimulatedAudiDrePeriod,
  initializeSimulatedAudiAccountNatures,
  loadSimulatedAudiDreAccountDetails,
  loadSimulatedAudiDreAccountAdjustments,
  loadSimulatedAudiDreRows,
  loadSimulatedAudiAccountGroups,
  loadSimulatedAudiExcludedAccounts,
  loadSimulatedAudiExcludedRevendas,
  loadSimulatedAudiFinancialAccounts,
  loadSimulatedAudiAccountNatures,
  loadSimulatedAudiAdminAllocation,
  loadSimulatedAudiBreakEvenInputs,
  loadSimulatedAudiBreakEvenInclusions,
  loadSimulatedAudiRevendas,
  refreshSimulatedAudiDreRows,
  saveSimulatedAudiExcludedRevendas,
  saveSimulatedAudiExcludedAccounts,
  saveSimulatedAudiAccountNatures,
  saveSimulatedAudiAdminAllocation,
  saveSimulatedAudiBreakEvenInclusions,
  saveSimulatedAudiDreAccountAdjustments,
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
  it('calcula o P.E. VW com Venda Direta, ajuste por conta e rateio próprios', async () => {
    vi.mocked(loadClassificacoesConta).mockResolvedValue({
      '1.1 - Receita': 'receita_vendas',
      '3.1.1 - Custo': 'custos_operacionais',
      '5.1.2 - Salários': 'despesas_pessoal',
    });
    vi.mocked(loadRegrasDre).mockResolvedValue({
      receita_operacional_liquida: ['receita_vendas'],
      custo_operacional_receita: ['custos_operacionais'],
      despesas_pessoal: ['despesas_pessoal'],
    });
    const emptyGroup = (): GrupoData => ({ contas: [], subtotal: 0 });
    vi.mocked(processDepartamentoData).mockImplementation(async (_brand, department) => ({
      grupos: {
        receita_vendas: { contas: department === 'venda_direta' ? [{ conta: '1.1 - Receita', valor: 100 }] : [], subtotal: 0 },
        custos_operacionais: { contas: department === 'venda_direta' ? [{ conta: '3.1.1 - Custo', valor: -20 }] : [], subtotal: 0 },
        despesas_pessoal: { contas: department === 'administracao' ? [{ conta: '5.1.2 - Salários', valor: -20 }] : [], subtotal: 0 },
        receitas_operacionais: emptyGroup(), receitas_financeiras: emptyGroup(), outras_receitas_financeiras: emptyGroup(),
        receitas_nao_operacionais: emptyGroup(), despesas_servicos_terceiros: emptyGroup(), despesas_ocupacao: emptyGroup(),
        despesas_funcionamento: emptyGroup(), despesas_vendas: emptyGroup(), amortizacoes_depreciacoes: emptyGroup(),
        despesas_financeiras: emptyGroup(), outras_despesas_operacionais: emptyGroup(), despesas_financeiras_nao_operacional: emptyGroup(),
        despesas_nao_operacionais: emptyGroup(), outras_rendas_nao_operacionais: emptyGroup(), provisoes_irpj_cs: emptyGroup(), participacoes: emptyGroup(),
      },
      total: 0,
    }));
    const inclusions = await loadSimulatedAudiBreakEvenInclusions('vw');
    const inputs = await loadSimulatedAudiBreakEvenInputs(
      2026, 1, { '3.1.1': 'variavel', '5.1.2': 'fixa' }, inclusions, null, [], [],
      [{ department: 'direta', field: 'custoOperacionalReceita', accountId: '3.1.1', percentage: 50 }], 'vw',
    );
    expect(inputs.departments.direta.revenue).toBe(100);
    expect(inputs.departments.direta.variableExpenses).toBe(-30);
    expect(inputs.departments.adm.fixedExpenses).toBe(-20);
    await saveSimulatedAudiAdminAllocation({ direta: 100 }, 'vw');
    const allocation = await loadSimulatedAudiAdminAllocation('vw');
    expect(await loadSimulatedAudiAdminAllocation()).toEqual({});
    const result = calculateSimulatedVwBreakEven(inputs.departments, allocation);
    expect(result.generalBreakEven).toBeCloseTo(20 / 0.7);
    expect(result.departments.direta.allocatedBreakEven).toBeCloseTo(20 / 0.7);
    expect(processDepartamentoData).toHaveBeenCalledWith('vw', 'venda_direta', 2026, 1, 'simulacao', new Set());
    await saveSimulatedAudiBreakEvenInclusions({ ...inclusions, custoOperacionalReceita: false }, 'vw');
    expect((await loadSimulatedAudiBreakEvenInclusions('vw')).custoOperacionalReceita).toBe(false);
    expect((await loadSimulatedAudiBreakEvenInclusions()).custoOperacionalReceita).toBe(true);
  });

  it('isola ajustes VW por mês e aplica Venda Direta sem alterar Novos ou a linha original', async () => {
    const adjustment = { department: 'direta' as const, field: 'custoOperacionalReceita' as const, accountId: '3.1.1', percentage: 20 };
    await saveSimulatedAudiDreAccountAdjustments(2026, 1, [adjustment], 'vw');
    expect(await loadSimulatedAudiDreAccountAdjustments(2026, 1, 'vw')).toEqual([adjustment]);
    expect(await loadSimulatedAudiDreAccountAdjustments(2026, 2, 'vw')).toEqual([]);
    expect(await loadSimulatedAudiDreAccountAdjustments(2026, 1)).toEqual([]);
    vi.mocked(loadRegrasDre).mockResolvedValue({ custo_operacional_receita: ['custos_operacionais'] });
    vi.mocked(processDepartamentoData).mockResolvedValue({
      grupos: { custos_operacionais: { contas: [{ conta: '3.1.1 - Custo', valor: -80 }], subtotal: -80 } },
      total: -80,
    } as Awaited<ReturnType<typeof processDepartamentoData>>);
    const row = createEmptyDreVwRow(2026, 1);
    row.direta.receitaOperacionalLiquida = '100';
    row.direta.custoOperacionalReceita = '-80';
    row.novos.receitaOperacionalLiquida = '200';
    const adjusted = await applySimulatedVwDreAccountAdjustmentsToRow(row, 2026, 1, [adjustment]);
    expect(adjusted.direta.custoOperacionalReceita).toBe('-96');
    expect(adjusted.direta.lucroPrejOperacionalBruto).toBe('4');
    expect(adjusted.novos.receitaOperacionalLiquida).toBe('200');
    expect(row.direta.custoOperacionalReceita).toBe('-80');
    expect(processDepartamentoData).toHaveBeenCalledWith('vw', 'venda_direta', 2026, 1, 'simulacao', new Set());
  });

  it('rejeita ajustes VW duplicados ou inválidos sem gravá-los', async () => {
    const adjustment = { department: 'direta' as const, field: 'custoOperacionalReceita' as const, accountId: '3.1.1', percentage: 20 };
    await expect(saveSimulatedAudiDreAccountAdjustments(2026, 1, [adjustment, adjustment], 'vw')).rejects.toThrow();
    await expect(saveSimulatedAudiDreAccountAdjustments(2026, 1, [{ ...adjustment, percentage: 101 }], 'vw')).rejects.toThrow();
    expect(await loadSimulatedAudiDreAccountAdjustments(2026, 1, 'vw')).toEqual([]);
  });

  it('keeps VW account, nature and dealership settings isolated from Audi', async () => {
    vi.mocked(loadClassificacaoRevendas).mockResolvedValue({ '1': 'vw', '4': 'audi' });
    await saveSimulatedVwExcludedAccounts(['5.1 - Financeira']);
    await saveSimulatedVwExcludedRevendas(['1']);
    await saveSimulatedVwAccountNatures({ '5.1': 'fixa' });
    expect(await loadSimulatedVwExcludedAccounts()).toEqual(['5.1 - Financeira']);
    expect(await loadSimulatedVwExcludedRevendas()).toEqual(['1']);
    expect(await loadSimulatedVwAccountNatures()).toEqual({ '5.1': 'fixa' });
    expect(await loadSimulatedVwRevendas()).toEqual([{ id: '1', name: 'Revenda 1' }]);
    expect(await loadSimulatedAudiExcludedAccounts()).toEqual([]);
    expect(await loadSimulatedAudiExcludedRevendas()).toEqual([]);
    expect(await loadSimulatedAudiAccountNatures()).toEqual({});
    expect(await loadSimulatedAudiRevendas()).toEqual([{ id: '4', name: 'Revenda 4' }]);
  });

  it('applies saved VW exclusions to DRE snapshots and financial influence', async () => {
    await loadSimulatedVwDreRows(2026, ['1'], ['5.1 - Financeira']);
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith(
      'vw', 2026, 'vendaDireta', 'simulacao', new Set(['1']), new Set(['5.1']), expect.any(Set),
    );
    const amounts = await computeSimulatedVwFinanceByDreDepartment(
      2026, 1, undefined, ['1'], ['5.1.1 - Financeira'],
    );
    expect(amounts.novos).toBe(5);
    expect(processDepartamentoData).toHaveBeenCalledWith(
      'vw', 'venda_direta', 2026, 1, 'simulacao', new Set(['1']),
    );
  });

  it('initializes and saves VW simulation rules independently from Audi and real VW', async () => {
    const initial: InfluenciaDFRule = { targetField: 'despVendas', sign: -1 };
    const changed: InfluenciaDFRule = { targetField: 'despPessoal', sign: 1 };
    persisted.set('ebitda:vw:influencia_df', initial);
    persisted.set('ebitda:simulacao_audi:influencia_df', initial);

    await initializeInfluenciaVwSimulation();
    expect(await loadSimulatedVwInfluenceRule()).toMatchObject(initial);
    await saveSimulatedVwInfluenceRule(changed);
    await initializeInfluenciaVwSimulation();

    expect(await loadSimulatedVwInfluenceRule()).toMatchObject(changed);
    expect(persisted.get('ebitda:vw:influencia_df')).toEqual(initial);
    expect(persisted.get('ebitda:simulacao_audi:influencia_df')).toEqual(initial);
  });

  it('applies VW simulated financial expenses to direct sales separately and combines administration with management', async () => {
    vi.mocked(processDepartamentoData).mockImplementation(async (_brand, department) => ({
      grupos: {
        despesas_financeiras: {
          contas: [
            { conta: '5.1.1', valor: department === 'venda_direta' ? 40 : department === 'diretoria' ? 5 : 10 },
            { conta: '5.1.2', valor: 99 },
          ],
          subtotal: 0,
        },
      },
      total: 0,
    } as Awaited<ReturnType<typeof processDepartamentoData>>));
    const amounts = await computeSimulatedVwFinanceByDreDepartment(2026, 1, ['5.1.1']);
    expect(amounts).toMatchObject({ novos: 10, direta: 40, adm: 15 });
    expect(processDepartamentoData).toHaveBeenCalledWith('vw', 'venda_direta', 2026, 1, 'simulacao', new Set());

    const row = createEmptyDreVwRow(2026, 1);
    const overlay = makeInfluenciaOverlay({ targetField: 'despVendas', sign: -1, selectedContas: ['5.1.1'] }, async () => amounts);
    const result = await overlay(row, 2026, 1);
    expect(result.novos.despVendas).toBe('-10');
    expect(result.direta.despVendas).toBe('-40');
    expect(result.adm.despVendas).toBe('-15');
    expect(row.direta.despVendas).toBe('');
  });

  it('uses the simulated VW source and keeps direct sales separate from new vehicles', async () => {
    vi.mocked(loadBaseGerencialDreSnapshot).mockImplementation(async (_brand, _year, department) => ({
      months: [{
        month: 1,
        values: {
          receitaOperacionalLiquida: department === 'novos' ? 100 : department === 'vendaDireta' ? 40 : 0,
          volumeVendas: department === 'vendaDireta' ? 3 : 0,
        },
      }],
    }));

    const rows = await loadSimulatedVwDreRows(2026);
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledTimes(7);
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith('vw', 2026, 'vendaDireta', 'simulacao', new Set(), new Set(), expect.any(Set));
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith('vw', 2026, 'novos', 'simulacao', new Set(), new Set(), expect.any(Set));
    expect(rows[0]?.novos.receitaOperacionalLiquida).toBe('100');
    expect(rows[0]?.direta.receitaOperacionalLiquida).toBe('40');
    expect(rows[0]?.direta.quant).toBe('3');
    expect(rows[1]).toBeNull();
  });

  it('mantém DRE VW salva por mês e filtro até a atualização solicitada', async () => {
    let value = 100;
    vi.mocked(loadBaseGerencialDreSnapshot).mockImplementation(async (_brand, _year, department, _scope, _revendas, _accounts, months) => ({
      months: [1, 2].filter(month => months?.has(month)).map(month => ({
        month,
        values: { receitaOperacionalLiquida: department === 'vendaDireta' ? value * month : 0 },
      })),
    }));

    const original = await loadSimulatedVwDreRows(2026, ['1']);
    expect(original[0]?.direta.receitaOperacionalLiquida).toBe('100');
    expect(original[1]?.direta.receitaOperacionalLiquida).toBe('200');
    value = 200;
    vi.mocked(loadBaseGerencialDreSnapshot).mockClear();
    const saved = await loadSimulatedVwDreRows(2026, ['1']);
    expect(saved[0]?.direta.receitaOperacionalLiquida).toBe('100');
    expect(loadBaseGerencialDreSnapshot).not.toHaveBeenCalled();

    const refreshed = await refreshSimulatedVwDreRows(2026, 1, ['1']);
    expect(refreshed[0]?.direta.receitaOperacionalLiquida).toBe('200');
    expect(refreshed[1]?.direta.receitaOperacionalLiquida).toBe('200');
    expect(loadBaseGerencialDreSnapshot).toHaveBeenCalledWith(
      'vw', 2026, 'vendaDireta', 'simulacao', new Set(['1']), new Set(), new Set([1]),
    );
    const otherFilter = await loadSimulatedVwDreRows(2026, ['2']);
    expect(otherFilter[1]?.direta.receitaOperacionalLiquida).toBe('400');
    const annual = await refreshSimulatedVwDreRows(2026, 0, ['1']);
    expect(annual[1]?.direta.receitaOperacionalLiquida).toBe('400');
    expect(await loadSimulatedAudiDreRows(2026)).toHaveLength(12);
    expect([...persisted.keys()].some(key => key.includes('simulacao_vw:dre-cache'))).toBe(true);
    expect([...persisted.keys()].some(key => key.includes('simulacao_audi:dre-cache'))).toBe(true);
  });

  it('mantém influência financeira VW salva e atualiza somente quando solicitada', async () => {
    let value = 10;
    vi.mocked(processDepartamentoData).mockImplementation(async (_brand, department) => ({
      grupos: {
        despesas_financeiras: {
          contas: [{ conta: '5.1.1', valor: department === 'venda_direta' ? value : 0 }],
          subtotal: 0,
        },
      },
      total: 0,
    } as Awaited<ReturnType<typeof processDepartamentoData>>));
    const first = await computeSimulatedVwFinanceByDreDepartment(2026, 1, ['5.1.1']);
    value = 25;
    vi.mocked(processDepartamentoData).mockClear();
    const saved = await computeSimulatedVwFinanceByDreDepartment(2026, 1, ['5.1.1']);
    expect(first.direta).toBe(10);
    expect(saved.direta).toBe(10);
    expect(processDepartamentoData).not.toHaveBeenCalled();
    const refreshed = await computeSimulatedVwFinanceByDreDepartment(2026, 1, ['5.1.1'], [], [], { forceRefresh: true });
    expect(refreshed.direta).toBe(25);
    expect((await computeSimulatedVwFinanceByDreDepartment(2026, 1, [], [], [])).direta).toBe(0);
    expect([...persisted.keys()].some(key => key.includes('simulacao_vw:finance-cache'))).toBe(true);
  });

  it('informa falha ao salvar cache de DRE ou influência VW', async () => {
    vi.mocked(kvSet).mockResolvedValue(false);
    await expect(loadSimulatedVwDreRows(2026)).rejects.toThrow('Não foi possível salvar o cache da DRE');
    await expect(computeSimulatedVwFinanceByDreDepartment(2026, 1)).rejects.toThrow('Não foi possível salvar o cache financeiro');
  });

  it('rejeita caches VW inválidos sem substituir os valores por dados atuais', async () => {
    await loadSimulatedVwDreRows(2026);
    const dreKey = [...persisted.keys()].find(key => key.includes('simulacao_vw:dre-cache:v1:2026:M01'));
    if (!dreKey) throw new Error('Cache da DRE VW não encontrado.');
    const invalidRow = createEmptyDreAudiRow(2026, 1);
    persisted.set(dreKey, { version: 1, filterSignature: '{}', generatedAt: '', row: invalidRow });
    await expect(loadSimulatedVwDreRows(2026)).rejects.toThrow('cache da DRE simulada');

    await computeSimulatedVwFinanceByDreDepartment(2026, 1);
    const financeKey = [...persisted.keys()].find(key => key.includes('simulacao_vw:finance-cache:v1:2026:M01'));
    if (!financeKey) throw new Error('Cache financeiro VW não encontrado.');
    persisted.set(financeKey, { version: 1, filterSignature: '{}', generatedAt: '', values: {
      novos: 0, usados: 0, pecas: 0, oficina: 0, funilaria: 0, adm: 0, direta: 'inválido',
    } });
    await expect(computeSimulatedVwFinanceByDreDepartment(2026, 1)).rejects.toThrow('cache das despesas financeiras');
  });

  it('calcula o ponto de equilíbrio consolidado sem somar os pontos departamentais', () => {
    const result = calculateSimulatedAudiBreakEven({
      novos: { revenue: 1000, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -200, variableExpenses: -300 },
      usados: { revenue: 500, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -100, variableExpenses: -100 },
      pecas: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      oficina: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      funilaria: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      adm: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -100, variableExpenses: -50 },
    }, {
      novos: 100,
      usados: 0,
      pecas: 0,
      oficina: 0,
    });

    expect(result.departments.novos.ownBreakEven).toBeCloseTo(200 / 0.7);
    expect(result.departments.novos.allocatedBreakEven).toBeCloseTo(300 / 0.65);
    expect(result.departments.usados.ownBreakEven).toBeCloseTo(100 / 0.8);
    expect(result.generalBreakEven).toBeCloseTo(400 / 0.7);
    expect(result.allocationComplete).toBe(true);
    expect(result.allocationTotal).toBe(100);
    expect(result.generalBreakEven).not.toBeCloseTo(
      (result.departments.novos.ownBreakEven ?? 0) + (result.departments.usados.ownBreakEven ?? 0),
    );
  });

  it('aplica receitas operacionais fixas e variáveis conforme a classificação da conta', () => {
    const result = calculateSimulatedAudiBreakEven({
      novos: { revenue: 1000, variableOperatingRevenue: 100, fixedOperatingRevenue: 50, fixedExpenses: -200, variableExpenses: -300 },
      usados: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      pecas: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      oficina: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      funilaria: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      adm: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
    }, {});

    expect(result.departments.novos.ownBreakEven).toBeCloseTo(150 / 0.8);
  });

  it('persists account nature and global admin allocation, while incomplete allocation remains unusable', async () => {
    await saveSimulatedAudiAccountNatures({ '5.1.1': 'fixa', '5.1.2': 'variavel' });
    await saveSimulatedAudiAdminAllocation({ novos: 60, usados: 30 });

    expect(await loadSimulatedAudiAccountNatures()).toEqual({ '5.1.1': 'fixa', '5.1.2': 'variavel' });
    expect(await loadSimulatedAudiAdminAllocation()).toEqual({ novos: 60, usados: 30 });
    const incomplete = calculateSimulatedAudiBreakEven({
      novos: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -10, variableExpenses: -20 },
      usados: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -10, variableExpenses: -20 },
      pecas: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      oficina: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      funilaria: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      adm: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -10, variableExpenses: -5 },
    }, await loadSimulatedAudiAdminAllocation());

    expect(incomplete.generalBreakEven).not.toBeNull();
    expect(incomplete.allocationComplete).toBe(false);
    expect(incomplete.departments.novos.allocatedBreakEven).toBeNull();
  });

  it('saves an omitted department allocation as zero when the entered shares total 100%', async () => {
    await saveSimulatedAudiAdminAllocation({
      novos: 40,
      usados: 15,
      pecas: 25,
      oficina: 20,
    });

    expect(await loadSimulatedAudiAdminAllocation()).toEqual({
      novos: 40,
      usados: 15,
      pecas: 25,
      oficina: 20,
      funilaria: 0,
    });
  });

  it('persists account adjustments separately for each year and month', async () => {
    const novemberAdjustment = {
      department: 'novos',
      field: 'custoOperacionalReceita',
      accountId: '3.1.1',
      percentage: 20,
    } as const;
    await saveSimulatedAudiDreAccountAdjustments(2026, 11, [novemberAdjustment]);

    expect(await loadSimulatedAudiDreAccountAdjustments(2026, 11)).toEqual([novemberAdjustment]);
    expect(await loadSimulatedAudiDreAccountAdjustments(2026, 10)).toEqual([]);
  });

  it('applies account adjustments to DRE lines and recalculates dependent totals', async () => {
    vi.mocked(loadRegrasDre).mockResolvedValue({
      custo_operacional_receita: ['custos_operacionais'],
    });
    vi.mocked(processDepartamentoData).mockResolvedValue({
      grupos: {
        custos_operacionais: {
          contas: [{ conta: '3.1.1 - Custo', valor: -80 }],
          subtotal: -80,
        },
      },
      total: -80,
    } as Awaited<ReturnType<typeof processDepartamentoData>>);
    const row = createEmptyDreAudiRow(2026, 11);
    row.novos.receitaOperacionalLiquida = '1000';
    row.novos.custoOperacionalReceita = '-80';
    row.novos.lucroPrejOperacionalBruto = '920';
    row.novos.margemContribuicao = '920';
    row.novos.despPessoal = '-50';
    row.novos.lucroPrejOperacionalLiquido = '870';

    const adjusted = await applySimulatedAudiDreAccountAdjustmentsToRow(row, 2026, 11, [{
      department: 'novos',
      field: 'custoOperacionalReceita',
      accountId: '3.1.1',
      percentage: 25,
    }]);

    expect(adjusted.novos.custoOperacionalReceita).toBe('-100');
    expect(adjusted.novos.lucroPrejOperacionalBruto).toBe('900');
    expect(adjusted.novos.margemContribuicao).toBe('900');
    expect(adjusted.novos.lucroPrejOperacionalLiquido).toBe('850');
    expect(row.novos.custoOperacionalReceita).toBe('-80');
  });

  it('recalculates the administration DRE totals after an account adjustment', async () => {
    vi.mocked(loadRegrasDre).mockResolvedValue({
      despesas_pessoal: ['despesas_pessoal'],
    });
    vi.mocked(processDepartamentoData).mockResolvedValue({
      grupos: {
        despesas_pessoal: {
          contas: [{ conta: '5.1.2 - Salários', valor: -50 }],
          subtotal: -50,
        },
      },
      total: -50,
    } as Awaited<ReturnType<typeof processDepartamentoData>>);
    const row = createEmptyDreAudiRow(2026, 11);
    row.adm.despPessoal = '-50';
    row.adm.lucroPrejOperacionalLiquido = '-50';
    row.adm.lucroPrejAntesImpostos = '-50';
    row.adm.lucroLiquidoExercicio = '-50';

    const adjusted = await applySimulatedAudiDreAccountAdjustmentsToRow(row, 2026, 11, [{
      department: 'adm',
      field: 'despPessoal',
      accountId: '5.1.2',
      percentage: 20,
    }]);

    expect(adjusted.adm.despPessoal).toBe('-60');
    expect(adjusted.adm.lucroPrejOperacionalLiquido).toBe('-60');
    expect(adjusted.adm.lucroPrejAntesImpostos).toBe('-60');
    expect(adjusted.adm.lucroLiquidoExercicio).toBe('-60');
  });

  it('applies account adjustments to the simulated break-even input', async () => {
    vi.mocked(loadClassificacoesConta).mockResolvedValue({
      '1.1 - Receita': 'receita_vendas',
      '3.1.1 - Custo': 'custos_operacionais',
      '5.1.2 - Salários': 'despesas_pessoal',
    });
    vi.mocked(loadRegrasDre).mockResolvedValue({
      receita_operacional_liquida: ['receita_vendas'],
      custo_operacional_receita: ['custos_operacionais'],
      despesas_pessoal: ['despesas_pessoal'],
    });
    const emptyGroup = (): GrupoData => ({ contas: [], subtotal: 0 });
    const groups: DepartamentoData['grupos'] = {
      receita_vendas: { contas: [{ conta: '1.1 - Receita', valor: 100 }], subtotal: 100 },
      receitas_operacionais: emptyGroup(),
      receitas_financeiras: emptyGroup(),
      outras_receitas_financeiras: emptyGroup(),
      receitas_nao_operacionais: emptyGroup(),
      custos_operacionais: { contas: [{ conta: '3.1.1 - Custo', valor: -20 }], subtotal: -20 },
      despesas_pessoal: { contas: [{ conta: '5.1.2 - Salários', valor: -10 }], subtotal: -10 },
      despesas_servicos_terceiros: emptyGroup(),
      despesas_ocupacao: emptyGroup(),
      despesas_funcionamento: emptyGroup(),
      despesas_vendas: emptyGroup(),
      amortizacoes_depreciacoes: emptyGroup(),
      despesas_financeiras: emptyGroup(),
      outras_despesas_operacionais: emptyGroup(),
      despesas_financeiras_nao_operacional: emptyGroup(),
      despesas_nao_operacionais: emptyGroup(),
      outras_rendas_nao_operacionais: emptyGroup(),
      provisoes_irpj_cs: emptyGroup(),
      participacoes: emptyGroup(),
    };
    vi.mocked(processDepartamentoData).mockResolvedValue({ grupos: groups, total: 70 });

    const result = await loadSimulatedAudiBreakEvenInputs(
      2026,
      11,
      { '3.1.1': 'variavel', '5.1.2': 'fixa' },
      await loadSimulatedAudiBreakEvenInclusions(),
      null,
      [],
      [],
      [{
        department: 'novos',
        field: 'custoOperacionalReceita',
        accountId: '3.1.1',
        percentage: 20,
      }],
    );

    expect(result.departments.novos).toMatchObject({
      revenue: 100,
      variableExpenses: -24,
      fixedExpenses: -10,
    });
  });

  it('does not report a positive break-even when contribution margin is negative', () => {
    const result = calculateSimulatedAudiBreakEven({
      novos: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -120 },
      usados: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      pecas: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      oficina: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      funilaria: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
      adm: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
    }, {});

    expect(result.departments.novos.ownBreakEven).toBeNull();
    expect(result.generalBreakEven).toBeNull();
  });

  it('seeds only missing account natures and persists group inclusion defaults and edits', async () => {
    vi.mocked(loadClassificacoesConta).mockResolvedValue({
      '3.1.1 - Custo': 'custos_operacionais',
      '4.1.1 - Outras receitas': 'receitas_operacionais',
      '5.1.2 - Salários': 'despesas_pessoal',
    });
    vi.mocked(loadRegrasDre).mockResolvedValue({
      custo_operacional_receita: ['custos_operacionais'],
      outras_receitas_operacionais: ['receitas_operacionais'],
      despesas_pessoal: ['despesas_pessoal'],
    });

    expect(await initializeSimulatedAudiAccountNatures(null)).toEqual({
      '3.1.1': 'variavel',
      '4.1.1': 'variavel',
      '5.1.2': 'fixa',
    });
    await saveSimulatedAudiAccountNatures({
      '3.1.1': 'variavel',
      '4.1.1': 'variavel',
      '5.1.2': 'variavel',
    });
    expect(await initializeSimulatedAudiAccountNatures(null)).toEqual({
      '3.1.1': 'variavel',
      '4.1.1': 'variavel',
      '5.1.2': 'variavel',
    });

    const defaults = await loadSimulatedAudiBreakEvenInclusions();
    expect(defaults.custoOperacionalReceita).toBe(true);
    expect(defaults.outrasReceitasOperacionais).toBe(true);
    expect(defaults.amortizacoesDepreciacoes).toBe(false);
    expect(defaults.outrasReceitasFinanceiras).toBe(false);
    expect(defaults.despFinanceirasNaoOperacional).toBe(false);
    await saveSimulatedAudiBreakEvenInclusions({ ...defaults, amortizacoesDepreciacoes: true });
    expect((await loadSimulatedAudiBreakEvenInclusions()).amortizacoesDepreciacoes).toBe(true);
  });

  it('builds break-even inputs from the simulated DRE groups and requires mapped accounts to be classified', async () => {
    vi.mocked(loadClassificacoesConta).mockResolvedValue({
      '1.1 - Receita': 'receita_vendas',
      '5.1.2 - Salários': 'despesas_pessoal',
    });
    vi.mocked(loadRegrasDre).mockResolvedValue({
      receita_operacional_liquida: ['receita_vendas'],
      despesas_pessoal: ['despesas_pessoal'],
    });
    const emptyGroup = (): GrupoData => ({ contas: [], subtotal: 0 });
    const groups: DepartamentoData['grupos'] = {
      receita_vendas: { contas: [{ conta: '1.1 - Receita', valor: 100 }], subtotal: 100 },
      receitas_operacionais: emptyGroup(),
      receitas_financeiras: emptyGroup(),
      outras_receitas_financeiras: emptyGroup(),
      receitas_nao_operacionais: emptyGroup(),
      custos_operacionais: emptyGroup(),
      despesas_pessoal: { contas: [{ conta: '5.1.2 - Salários', valor: -10 }], subtotal: -10 },
      despesas_servicos_terceiros: emptyGroup(),
      despesas_ocupacao: emptyGroup(),
      despesas_funcionamento: emptyGroup(),
      despesas_vendas: emptyGroup(),
      amortizacoes_depreciacoes: emptyGroup(),
      despesas_financeiras: emptyGroup(),
      outras_despesas_operacionais: emptyGroup(),
      despesas_financeiras_nao_operacional: emptyGroup(),
      despesas_nao_operacionais: emptyGroup(),
      outras_rendas_nao_operacionais: emptyGroup(),
      provisoes_irpj_cs: emptyGroup(),
      participacoes: emptyGroup(),
    };
    vi.mocked(processDepartamentoData).mockResolvedValue({ grupos: groups, total: 90 });

    const result = await loadSimulatedAudiBreakEvenInputs(
      2026,
      1,
      { '5.1.2': 'fixa' },
      await loadSimulatedAudiBreakEvenInclusions(),
      null,
    );

    expect(result.departments.novos).toEqual({
      revenue: 100,
      variableOperatingRevenue: 0,
      fixedOperatingRevenue: 0,
      fixedExpenses: -10,
      variableExpenses: 0,
    });
    expect(result.departments.adm.revenue).toBe(0);
    expect(result.unclassifiedAccounts).toEqual([]);
    expect(processDepartamentoData).toHaveBeenCalledTimes(6);

    const exclusions = await loadSimulatedAudiBreakEvenInclusions();
    const withoutPersonnel = await loadSimulatedAudiBreakEvenInputs(
      2026,
      1,
      { '5.1.2': 'fixa' },
      { ...exclusions, despPessoal: false },
      null,
    );
    expect(withoutPersonnel.departments.novos.fixedExpenses).toBe(0);
    expect(withoutPersonnel.unclassifiedAccounts).toEqual([]);
  });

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

  it.each([2027, 2028, 2029])('detecta período simulado de %s', async year => {
    vi.mocked(kvKeys).mockResolvedValue([`basegesim:${year}:M12`]);
    vi.mocked(getBaseGerencialMes).mockResolvedValue({
      rows: [], totalRow: null, importedAt: '', fileName: 'simulacao.txt',
    });
    expect(await detectLatestSimulatedAudiDrePeriod()).toEqual({ year, month: 12 });
    expect(getBaseGerencialMes).toHaveBeenCalledWith(year, 12, 'simulacao');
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
