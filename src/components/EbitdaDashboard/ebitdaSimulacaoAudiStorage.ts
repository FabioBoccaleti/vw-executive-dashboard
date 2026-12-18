import { kvGet, kvKeys, kvSet } from '@/lib/kvClient';
import {
  getActiveBaseGerencialDreAdjustments,
  getAllImportedMesesData,
  getBaseGerencialMes,
  loadBaseGerencialDreAdjustments,
  loadClassificacoesConta,
  loadClassificacaoRevendas,
  loadRegrasDre,
  type BaseGerencialDreLine,
  type DeptoClassificacao,
} from '@/components/BaseGerencialDashboard/baseGerencialStorage';
import {
  loadBaseGerencialDreSnapshot,
  getBaseGerencialAccountId,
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
import { DRE_TARGET_LINES, type DreTargetField, type InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const SIMULATION_PREFIX = 'basegesim';
const EXCLUDED_REVENDAS_KEY = 'ebitda:simulacao_audi:excluded_revendas';
const EXCLUDED_ACCOUNTS_KEY = 'ebitda:simulacao_audi:excluded_accounts';

const SIMULATED_DRE_DEPARTMENTS = [
  { key: 'novos', dashboardDepartment: 'novos' },
  { key: 'usados', dashboardDepartment: 'usados' },
  { key: 'pecas', dashboardDepartment: 'pecas' },
  { key: 'oficina', dashboardDepartment: 'oficina' },
  { key: 'funilaria', dashboardDepartment: 'funilaria' },
  { key: 'adm', dashboardDepartment: 'administracao' },
] as const;

export interface SimulatedAudiRevendaOption {
  id: string;
  name: string;
}

export async function loadSimulatedAudiExcludedRevendas(): Promise<string[]> {
  const saved = await kvGet<unknown>(EXCLUDED_REVENDAS_KEY, { throwOnError: true });
  if (saved === null) return [];
  if (!Array.isArray(saved) || saved.some(id => typeof id !== 'string' || !/^\d+$/.test(id))) {
    throw new Error('A lista de revendas excluídas do Ebitda Simulado Audi está inválida.');
  }
  return [...new Set(saved)];
}

export async function saveSimulatedAudiExcludedRevendas(revendas: readonly string[]): Promise<void> {
  const unique = [...new Set(revendas)];
  if (unique.some(id => !/^\d+$/.test(id))) {
    throw new Error('Não foi possível salvar uma revenda inválida no Ebitda Simulado Audi.');
  }
  unique.sort((a, b) => Number(a) - Number(b));
  if (!await kvSet(EXCLUDED_REVENDAS_KEY, unique)) {
    throw new Error('Não foi possível salvar as revendas excluídas do Ebitda Simulado Audi.');
  }
}

export async function loadSimulatedAudiExcludedAccounts(): Promise<string[]> {
  const saved = await kvGet<unknown>(EXCLUDED_ACCOUNTS_KEY, { throwOnError: true });
  if (saved === null) return [];
  if (!Array.isArray(saved) || saved.some(account => typeof account !== 'string' || !account.trim())) {
    throw new Error('A lista de contas excluídas do Ebitda Simulado Audi está inválida.');
  }
  return [...new Set(saved)];
}

export async function saveSimulatedAudiExcludedAccounts(accounts: readonly string[]): Promise<void> {
  if (accounts.some(account => typeof account !== 'string' || !account.trim())) {
    throw new Error('Não é possível salvar uma conta inválida.');
  }
  const unique = [...new Set(accounts)].sort((a, b) => a.localeCompare(b));
  if (!await kvSet(EXCLUDED_ACCOUNTS_KEY, unique)) {
    throw new Error('Não foi possível salvar as contas excluídas.');
  }
}

export async function loadSimulatedAudiRevendas(): Promise<SimulatedAudiRevendaOption[]> {
  const [classifications, importedMonths] = await Promise.all([
    loadClassificacaoRevendas('simulacao'),
    getAllImportedMesesData('simulacao'),
  ]);
  const names = new Map<string, string>();
  for (const month of importedMonths) {
    for (const row of month.rows) {
      const match = row.conta.match(/^(\d+)\s*-\s*([^(]+)\s*\(Revenda\)/i);
      if (match && !names.has(match[1])) names.set(match[1], match[2].trim());
    }
  }

  return Object.entries(classifications)
    .filter(([, brand]) => brand === 'audi')
    .map(([id]) => ({ id, name: names.get(id) ?? `Revenda ${id}` }))
    .sort((a, b) => Number(a.id) - Number(b.id));
}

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

export async function loadSimulatedAudiAccountGroups(rule: InfluenciaDFRule | null): Promise<{ label: string; accounts: string[] }[]> {
  const [classifications, rules] = await Promise.all([
    loadClassificacoesConta('simulacao', { throwOnError: true }),
    loadRegrasDre('simulacao', { throwOnError: true }),
  ]);
  return DRE_TARGET_LINES.map(({ field, label }) => {
    const line = DRE_RULE_BY_FIELD[field];
    const groups = line ? rules[line] ?? [] : [];
    const accounts = Object.entries(classifications)
      .filter(([account, group]) =>
        groups.includes(group)
        || (rule?.targetField === field
          && group === 'despesas_financeiras'
          && (rule.selectedContas === undefined || rule.selectedContas.includes(account))))
      .map(([account]) => account)
      .sort((a, b) => a.localeCompare(b));
    return { label, accounts };
  });
}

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

export async function loadSimulatedAudiDreRows(
  year: number,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<(DreAudiRow | null)[]> {
  const excludedRevendaSet = new Set(excludedRevendas);
  const excludedAccountSet = new Set(excludedAccounts.map(getBaseGerencialAccountId));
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
        excludedRevendaSet,
        excludedAccountSet,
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
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<SimulatedAudiDreAccountDetail[]> {
  const dreLine = DRE_RULE_BY_FIELD[field];
  const targetRuleField = INFLUENCE_FIELD_BY_DRE_FIELD[field];
  if (!dreLine || (targetRuleField && influenceRule?.zeroedLines?.includes(targetRuleField))) return [];
  if (department === 'adm' && field === 'receitaOperacionalLiquida') return [];
  const excludedRevendaSet = new Set(excludedRevendas);
  const excludedAccountSet = new Set(excludedAccounts.map(getBaseGerencialAccountId));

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
    excludedRevendaSet,
  );
  const accountValues = new Map<string, number>();
  for (const group of accountGroups) {
    for (const account of data.grupos[group].contas) {
      if (excludedAccountSet.has(getBaseGerencialAccountId(account.conta))) continue;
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
        processDepartamentoData('audi', sourceDepartment, year, month, 'simulacao', excludedRevendaSet)
      ),
    );
    for (const sourceData of financialData) {
      for (const account of sourceData.grupos.despesas_financeiras.contas) {
        if (excludedAccountSet.has(getBaseGerencialAccountId(account.conta))) continue;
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
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<Record<'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm', number>> {
  const result = { novos: 0, usados: 0, pecas: 0, oficina: 0, funilaria: 0, adm: 0 };
  const excludedRevendaSet = new Set(excludedRevendas);
  const departments = await Promise.all(
    SIMULATED_FINANCE_DEPARTMENTS.map(async item => ({
      ...item,
      data: await processDepartamentoData(
        'audi',
        item.department,
        year,
        month,
        'simulacao',
        excludedRevendaSet,
      ),
    })),
  );
  const selected = selectedAccounts === undefined ? null : new Set(selectedAccounts);
  const excluded = new Set(excludedAccounts.map(getBaseGerencialAccountId));

  for (const department of departments) {
    const accounts = department.data.grupos.despesas_financeiras.contas;
    result[department.target] += accounts.reduce(
      (sum, account) => sum + (excluded.has(getBaseGerencialAccountId(account.conta)) || (selected && !selected.has(account.conta)) ? 0 : account.valor),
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
