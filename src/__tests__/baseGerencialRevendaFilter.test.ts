import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getBaseGerencialMes,
  loadClassificacaoRevendas,
  loadClassificacoesConta,
  loadContasTipoItem,
  loadRegrasDeptos,
  loadRegrasDre,
  loadAllDadosOperacionais,
  loadBaseGerencialDreAdjustments,
  getActiveBaseGerencialDreAdjustments,
} from '@/components/BaseGerencialDashboard/baseGerencialStorage';
import { loadBaseGerencialDreSnapshot, processDepartamentoData } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';

vi.mock('@/components/BaseGerencialDashboard/baseGerencialStorage', () => ({
  DEPTO_CLASSIFICACAO_LABELS: {},
  TIPOS_CONTA_ORDENADOS: [],
  getActiveBaseGerencialDreAdjustments: vi.fn(),
  getBaseGerencialMes: vi.fn(),
  loadAllDadosOperacionais: vi.fn(),
  loadBaseGerencialDreAdjustments: vi.fn(),
  loadClassificacaoRevendas: vi.fn(),
  loadClassificacoesConta: vi.fn(),
  loadContasTipoItem: vi.fn(),
  loadRegrasDeptos: vi.fn(),
  loadRegrasDre: vi.fn(),
  dadosOpKey: vi.fn(),
}));

const row = (conta: string, isMain: boolean, valCredito = 0) => ({
  conta,
  isMain,
  saldoAnterior: 0,
  valDebito: 0,
  valCredito,
  saldoPeriodo: valCredito,
  saldoAtual: valCredito,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.mocked(getBaseGerencialMes).mockResolvedValue({
    rows: [
      row('5.1.1 - Receita', true),
      row('4 - SORANA AUDI (Revenda)', false),
      row('101 - VEÍCULOS NOVOS (CCusto)', false),
      row('5.1.1 - Receita', false, 100),
      row('5 - SORANA PINHEIROS FARMA (Revenda)', false),
      row('101 - VEÍCULOS NOVOS (CCusto)', false),
      row('5.1.1 - Receita', false, 200),
    ],
    totalRow: null,
    importedAt: '',
    fileName: '',
  });
  vi.mocked(loadClassificacaoRevendas).mockResolvedValue({ '4': 'audi', '5': 'audi' });
  vi.mocked(loadClassificacoesConta).mockResolvedValue({
    '5.1.1 - Receita': 'receitas_operacionais',
  });
  vi.mocked(loadContasTipoItem).mockResolvedValue([]);
  vi.mocked(loadRegrasDeptos).mockResolvedValue({
    '101 -': { default: 'veiculos_novos' },
  });
});

describe('Filtro de revendas na DRE simulada', () => {
  it('remove somente os valores das revendas selecionadas do processamento financeiro', async () => {
    const allRevendas = await processDepartamentoData('audi', 'veiculos_novos', 2026, 1, 'simulacao');
    const excludingRevenda4 = await processDepartamentoData(
      'audi',
      'veiculos_novos',
      2026,
      1,
      'simulacao',
      new Set(['4']),
    );
    const excludingBoth = await processDepartamentoData(
      'audi',
      'veiculos_novos',
      2026,
      1,
      'simulacao',
      new Set(['4', '5']),
    );

    expect(allRevendas.grupos.receitas_operacionais.subtotal).toBe(300);
    expect(excludingRevenda4.grupos.receitas_operacionais.subtotal).toBe(200);
    expect(excludingBoth.grupos.receitas_operacionais.subtotal).toBe(0);
  });

  it('exclui contas da linha e dos totais sem afetar volume nem outros cálculos', async () => {
    const data = await getBaseGerencialMes(2026, 1, 'simulacao');
    if (!data) throw new Error('Dados de teste ausentes');
    data.rows.push(
      row('5.1.2 - Outra receita', true),
      row('4 - SORANA AUDI (Revenda)', false),
      row('101 - VEÍCULOS NOVOS (CCusto)', false),
      row('5.1.2 - Outra receita', false, 50),
    );
    vi.mocked(loadClassificacoesConta).mockResolvedValue({
      '5.1.1 - Receita': 'receitas_operacionais',
      '5.1.2 - Outra receita': 'receitas_operacionais',
    });
    vi.mocked(loadRegrasDre).mockResolvedValue({ receita_operacional_liquida: ['receitas_operacionais'] });
    vi.mocked(loadAllDadosOperacionais).mockResolvedValue({});
    vi.mocked(loadBaseGerencialDreAdjustments).mockResolvedValue([]);
    vi.mocked(getActiveBaseGerencialDreAdjustments).mockReturnValue([]);
    const original = await loadBaseGerencialDreSnapshot('audi', 2026, 'novos', 'simulacao');
    const filtered = await loadBaseGerencialDreSnapshot(
      'audi', 2026, 'novos', 'simulacao', new Set(), new Set(['5.1.1 - Receita renomeada']),
    );
    expect(original.months[0].values.receitaOperacionalLiquida).toBe(350);
    expect(original.months[0].values.lucroLiquidoExercicio).toBe(350);
    expect(filtered.months[0].values.receitaOperacionalLiquida).toBe(50);
    expect(filtered.months[0].values.lucroLiquidoExercicio).toBe(50);
    expect(filtered.months[0].values.volumeVendas).toBe(original.months[0].values.volumeVendas);
  });
});
