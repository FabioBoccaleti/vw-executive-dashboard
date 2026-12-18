import { kvKeys } from '@/lib/kvClient';
import {
  getActiveBaseGerencialDreAdjustments,
  getBaseGerencialMes,
  loadBaseGerencialDreAdjustments,
  loadClassificacoesConta,
  loadRegrasDre,
  type BaseGerencialDreLine,
  type DeptoClassificacao,
} from '@/components/BaseGerencialDashboard/baseGerencialStorage';
import {
  loadBaseGerencialDreSnapshot,
  processConsolidadoData,
  processDepartamentoData,
  processDepartamentoDataRaw,
  type GrupoData,
} from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import {
  createEmptyDreAudiRow,
  type DreAudiDept,
  type DreAudiRow,
} from '@/components/ResumoDREDashboard/dreAudiStorage';
import type { DreTargetField, InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const SIMULATION_PREFIX = 'basegesim';

const SIMULATED_DRE_DEPARTMENTS = [
  { key: 'novos', dashboardDepartment: 'novos' },
  { key: 'usados', dashboardDepartment: 'usados' },
  { key: 'pecas', dashboardDepartment: 'pecas' },
  { key: 'oficina', dashboardDepartment: 'oficina' },
  { key: 'funilaria', dashboardDepartment: 'funilaria' },
  { key: 'adm', dashboardDepartment: 'administracao' },
] as const;

const SIMULATED_DRE_FIELDS: [keyof DreAudiDept, string][] = [
  ['quant', 'volumeVendas'],
  ['receitaOperacionalLiquida', 'receitaOperacionalLiquida'],
  ['custoOperacionalReceita', 'custoOperacionalReceita'],
  ['lucroPrejOperacionalBruto', 'lucroOperacionalBruto'],
  ['outrasReceitasOperacionais', 'outrasReceitasOperacionais'],
  ['outrasDespesasOperacionais', 'outrasDespesasOperacionais'],
  ['margemContribuicao', 'margemContribuicao'],
  ['despPessoal', 'despesasPessoal'],
  ['despServTerceiros', 'despesasServTerceiros'],
  ['despOcupacao', 'despesasOcupacao'],
  ['despFuncionamento', 'despesasFuncionamento'],
  ['despVendas', 'despesasVendas'],
  ['lucroPrejOperacionalLiquido', 'lucroOperacionalLiquido'],
  ['amortizacoesDepreciacoes', 'amortizacoesDepreciacoes'],
  ['outrasReceitasFinanceiras', 'outrasReceitasFinanceiras'],
  ['despFinanceirasNaoOperacional', 'despesasFinanceirasNaoOperacional'],
  ['despesasNaoOperacionais', 'despesasNaoOperacionais'],
  ['outrasRendasNaoOperacionais', 'outrasRendasNaoOperacionais'],
  ['lucroPrejAntesImpostos', 'lucroAntesImpostos'],
  ['provisoesIrpjCs', 'provisoesIrpjCs'],
  ['participacoes', 'participacoes'],
  ['lucroLiquidoExercicio', 'lucroLiquidoExercicio'],
];

const DRE_RULE_BY_FIELD: Partial<Record<keyof DreAudiDept, BaseGerencialDreLine>> = {
  receitaOperacionalLiquida: 'receita_operacional_liquida',
  custoOperacionalReceita: 'custo_operacional_receita',
  outrasReceitasOperacionais: 'outras_receitas_operacionais',
  outrasDespesasOperacionais: 'outras_despesas_operacionais',
  despPessoal: 'despesas_pessoal',
  despServTerceiros: 'despesas_servicos_terceiros',
  despOcupacao: 'despesas_ocupacao',
  despFuncionamento: 'despesas_funcionamento',
  despVendas: 'despesas_vendas',
  amortizacoesDepreciacoes: 'amortizacoes_depreciacoes',
  outrasReceitasFinanceiras: 'outras_receitas_financeiras',
  despFinanceirasNaoOperacional: 'despesas_financeiras_nao_operacional',
  despesasNaoOperacionais: 'despesas_nao_operacionais',
  outrasRendasNaoOperacionais: 'outras_rendas_nao_operacionais',
  provisoesIrpjCs: 'provisoes_irpj_cs',
  participacoes: 'participacoes',
};

const INFLUENCE_FIELD_BY_DRE_FIELD: Partial<Record<keyof DreAudiDept, DreTargetField>> = {
  receitaOperacionalLiquida: 'receitaOperacionalLiquida',
  custoOperacionalReceita: 'custoOperacionalReceita',
  outrasReceitasOperacionais: 'outrasReceitasOperacionais',
  outrasDespesasOperacionais: 'outrasDespesasOperacionais',
  despPessoal: 'despPessoal',
  despServTerceiros: 'despServTerceiros',
  despOcupacao: 'despOcupacao',
  despFuncionamento: 'despFuncionamento',
  despVendas: 'despVendas',
  amortizacoesDepreciacoes: 'amortizacoesDepreciacoes',
  outrasReceitasFinanceiras: 'outrasReceitasFinanceiras',
  despFinanceirasNaoOperacional: 'despFinanceirasNaoOperacional',
  despesasNaoOperacionais: 'despesasNaoOperacionais',
  outrasRendasNaoOperacionais: 'outrasRendasNaoOperacionais',
  provisoesIrpjCs: 'provisoesIrpjCs',
  participacoes: 'participacoes',
};

export type SimulatedAudiDreDepartment = 'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm';

export interface SimulatedAudiDreAccountDetail {
  account: string;
  value: number;
}

const DEPARTMENT_TO_STORAGE: Record<SimulatedAudiDreDepartment, DeptoClassificacao> = {
  novos: 'veiculos_novos',
  usados: 'veiculos_usados',
  pecas: 'pecas',
  oficina: 'oficina',
  funilaria: 'funilaria',
  adm: 'administracao',
};

const SIMULATED_FINANCE_DEPARTMENTS: { department: DeptoClassificacao; target: 'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm' }[] = [
  { department: 'veiculos_novos', target: 'novos' },
  { department: 'veiculos_usados', target: 'usados' },
  { department: 'pecas', target: 'pecas' },
  { department: 'oficina', target: 'oficina' },
  { department: 'funilaria', target: 'funilaria' },
  { department: 'administracao', target: 'adm' },
  { department: 'diretoria', target: 'adm' },
];

export async function detectLatestSimulatedAudiDrePeriod(): Promise<{ year: number; month: number } | null> {
  const keys = await kvKeys(`${SIMULATION_PREFIX}:*`, { throwOnError: true });
  const years = [new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2];
  const periods = keys
    .map(key => {
      const match = key.match(/^basegesim:(\d{4}):M(0[1-9]|1[0-2])$/);
      return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
    })
    .filter((period): period is { year: number; month: number } =>
      period !== null && years.includes(period.year)
    )
    .sort((a, b) => b.year - a.year || b.month - a.month);

  for (const period of periods) {
    if (await getBaseGerencialMes(period.year, period.month, 'simulacao')) return period;
  }
  return null;
}

export async function loadSimulatedAudiDreRows(year: number): Promise<(DreAudiRow | null)[]> {
  const importedMonths = await Promise.all(
    Array.from({ length: 12 }, (_, index) => getBaseGerencialMes(year, index + 1, 'simulacao')),
  );
  if (importedMonths.every(month => month === null)) return Array(12).fill(null);

  const snapshots = await Promise.all(
    SIMULATED_DRE_DEPARTMENTS.map(async department => ({
      key: department.key,
      snapshot: await loadBaseGerencialDreSnapshot(
        'audi',
        year,
        department.dashboardDepartment,
        'simulacao',
      ),
    })),
  );

  return importedMonths.map((imported, index) => {
    if (!imported) return null;
    const monthNumber = index + 1;
    const row = createEmptyDreAudiRow(year, monthNumber);

    for (const department of snapshots) {
      const month = department.snapshot.months.find(item => item.month === monthNumber);
      if (!month) continue;
      const target = row[department.key];
      for (const [field, source] of SIMULATED_DRE_FIELDS) {
        const value = month.values[source];
        if (value !== undefined) target[field] = String(value);
      }
    }

    return row;
  });
}

export async function loadSimulatedAudiDreAccountDetails(
  year: number,
  month: number,
  department: SimulatedAudiDreDepartment,
  field: keyof DreAudiDept,
  influenceRule?: InfluenciaDFRule,
): Promise<SimulatedAudiDreAccountDetail[]> {
  const dreLine = DRE_RULE_BY_FIELD[field];
  const targetRuleField = INFLUENCE_FIELD_BY_DRE_FIELD[field];
  if (!dreLine || (targetRuleField && influenceRule?.zeroedLines?.includes(targetRuleField))) return [];
  if (department === 'adm' && field === 'receitaOperacionalLiquida') return [];

  const [rules, adjustments] = await Promise.all([
    loadRegrasDre('simulacao'),
    loadBaseGerencialDreAdjustments('simulacao'),
  ]);
  const accountGroups = rules[dreLine] ?? [];
  const hasDreAdjustment = field === 'receitaOperacionalLiquida' || field === 'outrasReceitasOperacionais';
  const adjustmentDepartments = !hasDreAdjustment
    ? []
    : department === 'adm' && field === 'outrasReceitasOperacionais'
    ? ['administracao', 'veiculos_novos', 'veiculos_usados', 'pecas', 'oficina', 'funilaria', 'diretoria'] as DeptoClassificacao[]
    : [DEPARTMENT_TO_STORAGE[department]];
  const data = await processDepartamentoData(
    'audi',
    DEPARTMENT_TO_STORAGE[department],
    year,
    month,
    'simulacao',
  );
  const accountValues = new Map<string, number>();
  for (const group of accountGroups) {
    for (const account of data.grupos[group].contas) {
      accountValues.set(account.conta, (accountValues.get(account.conta) ?? 0) + account.valor);
    }
  }

  const details: SimulatedAudiDreAccountDetail[] = [...accountValues]
    .map(([account, value]) => ({ account, value }));
  const adjustmentMonths = month === 0
    ? Array.from({ length: 12 }, (_, index) => index + 1)
    : [month];
  const adjustmentAmount = adjustmentDepartments
    .flatMap(adjustmentDepartment =>
      adjustmentMonths.flatMap(adjustmentMonth =>
        getActiveBaseGerencialDreAdjustments(
          adjustments,
          'audi',
          adjustmentDepartment,
          year,
          adjustmentMonth,
        )
      )
    )
    .reduce((sum, adjustment) => sum + adjustment.amount, 0);
  if (adjustmentAmount !== 0) {
    const sign = field === 'outrasReceitasOperacionais' ? -1 : 1;
    details.push({ account: 'Ajustes da Simulação', value: sign * adjustmentAmount });
  }

  if (
    targetRuleField &&
    influenceRule?.targetField === targetRuleField &&
    (influenceRule.selectedContas === undefined || influenceRule.selectedContas.length > 0)
  ) {
    const influenceDepartments = department === 'adm'
      ? ['administracao', 'diretoria'] as DeptoClassificacao[]
      : [DEPARTMENT_TO_STORAGE[department]];
    const selectedAccounts = influenceRule.selectedContas
      ? new Set(influenceRule.selectedContas)
      : null;
    const financialData = await Promise.all(
      influenceDepartments.map(sourceDepartment =>
        processDepartamentoData('audi', sourceDepartment, year, month, 'simulacao')
      ),
    );
    for (const sourceData of financialData) {
      for (const account of sourceData.grupos.despesas_financeiras.contas) {
        if (selectedAccounts && !selectedAccounts.has(account.conta)) continue;
        details.push({
          account: account.conta,
          value: influenceRule.sign * account.valor,
        });
      }
    }
  }

  return details;
}

export async function loadSimulatedAudiFinancialAccounts(): Promise<string[]> {
  const classifications = await loadClassificacoesConta('simulacao');
  return Object.entries(classifications)
    .filter(([, classification]) => classification === 'despesas_financeiras')
    .map(([account]) => account)
    .sort((a, b) => a.localeCompare(b));
}

export async function computeSimulatedAudiFinanceByDreDepartment(
  year: number,
  month: number,
  selectedAccounts?: string[],
): Promise<Record<'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm', number>> {
  const result = { novos: 0, usados: 0, pecas: 0, oficina: 0, funilaria: 0, adm: 0 };
  const departments = await Promise.all(
    SIMULATED_FINANCE_DEPARTMENTS.map(async item => ({
      ...item,
      data: await processDepartamentoData('audi', item.department, year, month, 'simulacao'),
    })),
  );
  const selected = selectedAccounts === undefined ? null : new Set(selectedAccounts);

  for (const department of departments) {
    const accounts = department.data.grupos.despesas_financeiras.contas;
    result[department.target] += accounts.reduce(
      (sum, account) => sum + (selected && !selected.has(account.conta) ? 0 : account.valor),
      0,
    );
  }

  return result;
}

export type SimulatedAudiFinanceDepartment =
  | 'veiculos_novos'
  | 'venda_direta'
  | 'veiculos_usados'
  | 'pecas'
  | 'oficina'
  | 'funilaria'
  | 'administracao'
  | 'diretoria'
  | 'consolidado';

export async function loadSimulatedAudiFinanceDepartment(
  year: number,
  department: SimulatedAudiFinanceDepartment,
): Promise<GrupoData> {
  const data = department === 'consolidado'
    ? await processConsolidadoData('audi', year, 0, 'simulacao')
    : await processDepartamentoDataRaw('audi', department, year, 0, 'simulacao');
  return data.grupos.despesas_financeiras;
}
