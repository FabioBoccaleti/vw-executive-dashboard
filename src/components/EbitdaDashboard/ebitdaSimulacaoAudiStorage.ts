import { kvGet, kvKeys, kvSet } from '@/lib/kvClient';
import { incluirAnosDemonstrativo } from '@/lib/anosDemonstrativo';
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
import { createEmptyDreVwRow, type DreVwRow } from '@/components/ResumoDREDashboard/dreVwStorage';
import { DRE_TARGET_LINES, type DreTargetField, type InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const SIMULATION_PREFIX = 'basegesim';
const EXCLUDED_REVENDAS_KEY = 'ebitda:simulacao_audi:excluded_revendas';
const EXCLUDED_ACCOUNTS_KEY = 'ebitda:simulacao_audi:excluded_accounts';
const ACCOUNT_NATURES_KEY = 'ebitda:simulacao_audi:account_natures:v1';
const ADMIN_ALLOCATION_KEY = 'ebitda:simulacao_audi:admin_allocation:v1';
const BREAK_EVEN_INCLUSIONS_KEY = 'ebitda:simulacao_audi:break_even_inclusions:v1';
const SIMULATED_DRE_CACHE_PREFIX = 'ebitda:simulacao_audi:dre-cache:v1';
const SIMULATED_FINANCE_CACHE_PREFIX = 'ebitda:simulacao_audi:finance-cache:v1';
const SIMULATED_REVENDAS_CACHE_KEY = 'ebitda:simulacao_audi:revendas-cache:v1';
const SIMULATED_DRE_ACCOUNT_ADJUSTMENTS_PREFIX = 'ebitda:simulacao_audi:dre-account-adjustments:v1';

function hashSignature(signature: string): string {
  let hash = 2166136261;
  for (let index = 0; index < signature.length; index += 1) {
    hash ^= signature.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const SIMULATED_DRE_DEPARTMENTS = [
  { key: 'novos', dashboardDepartment: 'novos' },
  { key: 'usados', dashboardDepartment: 'usados' },
  { key: 'pecas', dashboardDepartment: 'pecas' },
  { key: 'oficina', dashboardDepartment: 'oficina' },
  { key: 'funilaria', dashboardDepartment: 'funilaria' },
  { key: 'adm', dashboardDepartment: 'administracao' },
] as const;
const SIMULATED_VW_DRE_DEPARTMENTS = [
  { key: 'novos', dashboardDepartment: 'novos' },
  { key: 'direta', dashboardDepartment: 'vendaDireta' },
  ...SIMULATED_DRE_DEPARTMENTS.slice(1),
] as const;

export interface SimulatedAudiRevendaOption {
  id: string;
  name: string;
}

function isSimulatedAudiRevendaOption(value: unknown): value is SimulatedAudiRevendaOption {
  return isRecord(value)
    && typeof value.id === 'string'
    && /^\d+$/.test(value.id)
    && typeof value.name === 'string';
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

export type SimulatedAudiAccountNature = 'fixa' | 'variavel';

export type SimulatedAudiBreakEvenDepartment = Exclude<SimulatedAudiDreDepartment, 'adm'>;

export type SimulatedAudiAdminAllocation = Partial<Record<SimulatedAudiBreakEvenDepartment, number>>;
export type SimulatedVwBreakEvenDepartment = SimulatedAudiBreakEvenDepartment | 'direta';
export type SimulatedVwAdminAllocation = Partial<Record<SimulatedVwBreakEvenDepartment, number>>;

export const SIMULATED_AUDI_BREAK_EVEN_GROUPS = [
  { field: 'custoOperacionalReceita', label: '(-) Custo Operacional da Receita', defaultNature: 'variavel', includedByDefault: true },
  { field: 'outrasReceitasOperacionais', label: 'Outras Receitas Operacionais', defaultNature: 'variavel', includedByDefault: true },
  { field: 'outrasDespesasOperacionais', label: '(-) Outras Despesas Operacionais', defaultNature: 'variavel', includedByDefault: true },
  { field: 'despPessoal', label: '(-) Despesas c/ Pessoal', defaultNature: 'fixa', includedByDefault: true },
  { field: 'despServTerceiros', label: '(-) Despesas c/ Serv. de Terceiros', defaultNature: 'fixa', includedByDefault: true },
  { field: 'despOcupacao', label: '(-) Despesas c/ Ocupação', defaultNature: 'fixa', includedByDefault: true },
  { field: 'despFuncionamento', label: '(-) Despesas c/ Funcionamento', defaultNature: 'fixa', includedByDefault: true },
  { field: 'despVendas', label: '(-) Despesas c/ Vendas', defaultNature: 'fixa', includedByDefault: true },
  { field: 'amortizacoesDepreciacoes', label: 'Amortizações e Depreciações', defaultNature: 'fixa', includedByDefault: false },
  { field: 'outrasReceitasFinanceiras', label: 'Outras Receitas Financeiras', defaultNature: 'fixa', includedByDefault: false },
  { field: 'despFinanceirasNaoOperacional', label: '(-) Despesas Financeiras Não Operacional', defaultNature: 'fixa', includedByDefault: false },
] as const satisfies readonly {
  field: DreTargetField;
  label: string;
  defaultNature: SimulatedAudiAccountNature;
  includedByDefault: boolean;
}[];

export type SimulatedAudiBreakEvenField = (typeof SIMULATED_AUDI_BREAK_EVEN_GROUPS)[number]['field'];
export type SimulatedAudiBreakEvenInclusions = Record<SimulatedAudiBreakEvenField, boolean>;

function getDefaultBreakEvenInclusions(): SimulatedAudiBreakEvenInclusions {
  const defaults = {} as SimulatedAudiBreakEvenInclusions;
  for (const group of SIMULATED_AUDI_BREAK_EVEN_GROUPS) {
    defaults[group.field] = group.includedByDefault;
  }
  return defaults;
}

export interface SimulatedAudiBreakEvenDepartmentInput {
  revenue: number;
  variableOperatingRevenue: number;
  fixedOperatingRevenue: number;
  fixedExpenses: number;
  variableExpenses: number;
}

export interface SimulatedAudiBreakEvenDepartmentResult {
  ownBreakEven: number | null;
  allocatedBreakEven: number | null;
}

export interface SimulatedAudiBreakEvenResult {
  departments: Record<SimulatedAudiBreakEvenDepartment, SimulatedAudiBreakEvenDepartmentResult>;
  generalBreakEven: number | null;
  allocationTotal: number;
  allocationComplete: boolean;
}

const SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS: SimulatedAudiBreakEvenDepartment[] = [
  'novos', 'usados', 'pecas', 'oficina', 'funilaria',
];
const SIMULATED_VW_BREAK_EVEN_DEPARTMENTS: SimulatedVwBreakEvenDepartment[] = [
  'novos', 'direta', 'usados', 'pecas', 'oficina', 'funilaria',
];
const ALL_SIMULATED_AUDI_DRE_DEPARTMENTS: SimulatedAudiDreDepartment[] = [
  ...SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS,
  'adm',
];

export function isSimulatedAudiAdminAllocationComplete(
  allocation: Readonly<SimulatedAudiAdminAllocation>,
): boolean {
  return isAdminAllocationComplete(allocation, SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS);
}

export function isSimulatedVwAdminAllocationComplete(allocation: Readonly<SimulatedVwAdminAllocation>): boolean {
  return isAdminAllocationComplete(allocation, SIMULATED_VW_BREAK_EVEN_DEPARTMENTS);
}

function isAdminAllocationComplete<Department extends string>(
  allocation: Readonly<Partial<Record<Department, number>>>,
  departments: readonly Department[],
): boolean {
  const valid = departments.every(department => {
    const value = allocation[department];
    return value === undefined
      || (Number.isFinite(value) && value >= 0 && value <= 100);
  });
  const total = departments.reduce(
    (sum, department) => sum + (allocation[department] ?? 0),
    0,
  );
  return valid && Math.abs(total - 100) < 0.005;
}

export function normalizeSimulatedAudiAdminAllocation(
  allocation: Readonly<SimulatedAudiAdminAllocation>,
): SimulatedAudiAdminAllocation {
  return Object.fromEntries(
    SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS.map(department => [department, allocation[department] ?? 0]),
  ) as SimulatedAudiAdminAllocation;
}

export function normalizeSimulatedVwAdminAllocation(
  allocation: Readonly<SimulatedVwAdminAllocation>,
): SimulatedVwAdminAllocation {
  return Object.fromEntries(
    SIMULATED_VW_BREAK_EVEN_DEPARTMENTS.map(department => [department, allocation[department] ?? 0]),
  );
}

export function calculateSimulatedAudiBreakEven(
  input: Record<SimulatedAudiBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput>,
  allocation: SimulatedAudiAdminAllocation,
): SimulatedAudiBreakEvenResult {
  return calculateSimulatedBreakEven(input, allocation, SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS);
}

export function calculateSimulatedVwBreakEven(
  input: Record<SimulatedVwBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput>,
  allocation: SimulatedVwAdminAllocation,
) {
  return calculateSimulatedBreakEven(input, allocation, SIMULATED_VW_BREAK_EVEN_DEPARTMENTS);
}

function calculateSimulatedBreakEven<Department extends string>(
  input: Record<Department | 'adm', SimulatedAudiBreakEvenDepartmentInput>,
  allocation: Partial<Record<Department, number>>,
  departments: readonly Department[],
): {
  departments: Record<Department, SimulatedAudiBreakEvenDepartmentResult>;
  generalBreakEven: number | null;
  allocationTotal: number;
  allocationComplete: boolean;
} {
  const allocationTotal = departments.reduce(
    (sum, department) => sum + (allocation[department] ?? 0),
    0,
  );
  const allocationComplete = isAdminAllocationComplete(allocation, departments);

  const departmentResults = {} as Record<Department, SimulatedAudiBreakEvenDepartmentResult>;
  let totalRevenue = 0;
  let totalOtherOperatingRevenue = 0;
  let totalFixedExpenses = 0;
  let totalVariableExpenses = 0;

  for (const department of departments) {
    const values = input[department];
    const ownFixedExpenses = Math.max(0, -(values.fixedExpenses + values.fixedOperatingRevenue));
    const ownContributionMargin = values.revenue + values.variableOperatingRevenue + values.variableExpenses;
    const ownMarginRate = values.revenue > 0 ? ownContributionMargin / values.revenue : 0;
    departmentResults[department] = {
      ownBreakEven: ownMarginRate > 0 ? ownFixedExpenses / ownMarginRate : null,
      allocatedBreakEven: null,
    };
    totalRevenue += values.revenue;
    totalOtherOperatingRevenue += values.variableOperatingRevenue;
    totalFixedExpenses += values.fixedExpenses + values.fixedOperatingRevenue;
    totalVariableExpenses += values.variableExpenses;
  }

  const admin = input.adm;
  totalOtherOperatingRevenue += admin.variableOperatingRevenue;
  totalFixedExpenses += admin.fixedExpenses + admin.fixedOperatingRevenue;
  totalVariableExpenses += admin.variableExpenses;
  const generalContributionMargin = totalRevenue + totalOtherOperatingRevenue + totalVariableExpenses;
  const generalMarginRate = totalRevenue > 0 ? generalContributionMargin / totalRevenue : 0;
  const generalBreakEven = generalMarginRate > 0
    ? Math.max(0, -totalFixedExpenses) / generalMarginRate
    : null;

  if (allocationComplete) {
    for (const department of departments) {
      const values = input[department];
      const share = (allocation[department] ?? 0) / 100;
      const allocatedFixedExpenses = Math.max(0, -(values.fixedExpenses + values.fixedOperatingRevenue))
        + Math.max(0, -(admin.fixedExpenses + admin.fixedOperatingRevenue)) * share;
      const contributionMargin = values.revenue
        + values.variableOperatingRevenue
        + values.variableExpenses
        + admin.variableOperatingRevenue * share
        + admin.variableExpenses * share;
      const marginRate = values.revenue > 0 ? contributionMargin / values.revenue : 0;
      departmentResults[department].allocatedBreakEven = marginRate > 0
        ? allocatedFixedExpenses / marginRate
        : null;
    }
  }

  return {
    departments: departmentResults,
    generalBreakEven,
    allocationTotal,
    allocationComplete,
  };
}

function isAccountNature(value: unknown): value is SimulatedAudiAccountNature {
  return value === 'fixa' || value === 'variavel';
}

export async function loadSimulatedAudiAccountNatures(): Promise<Record<string, SimulatedAudiAccountNature>> {
  const saved = await kvGet<unknown>(ACCOUNT_NATURES_KEY, { throwOnError: true });
  if (saved === null) return {};
  if (!isRecord(saved) || Object.entries(saved).some(([accountId, nature]) =>
    !/^\d+(?:\.\d+)*$/.test(accountId) || !isAccountNature(nature)
  )) {
    throw new Error('As classificações de custos da Simulação Audi estão inválidas.');
  }
  return saved as Record<string, SimulatedAudiAccountNature>;
}

export async function saveSimulatedAudiAccountNatures(
  natures: Readonly<Record<string, SimulatedAudiAccountNature>>,
): Promise<void> {
  const entries = Object.entries(natures);
  if (entries.some(([accountId, nature]) =>
    !/^\d+(?:\.\d+)*$/.test(accountId) || !isAccountNature(nature)
  )) {
    throw new Error('Não é possível salvar uma classificação de custo inválida.');
  }
  const sorted = Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
  if (!await kvSet(ACCOUNT_NATURES_KEY, sorted)) {
    throw new Error('Não foi possível salvar as classificações de custos da Simulação Audi.');
  }
}

export async function initializeSimulatedAudiAccountNatures(
  rule: InfluenciaDFRule | null,
  storage: {
    load: () => Promise<Record<string, SimulatedAudiAccountNature>>;
    save: (natures: Readonly<Record<string, SimulatedAudiAccountNature>>) => Promise<void>;
  } = { load: loadSimulatedAudiAccountNatures, save: saveSimulatedAudiAccountNatures },
): Promise<Record<string, SimulatedAudiAccountNature>> {
  const [saved, groups] = await Promise.all([
    storage.load(),
    loadSimulatedAudiAccountGroups(rule),
  ]);
  const next = { ...saved };
  const defaultsByAccount = new Map<string, SimulatedAudiAccountNature>();
  const defaultGroups = new Map<DreTargetField, SimulatedAudiAccountNature>();
  for (const group of SIMULATED_AUDI_BREAK_EVEN_GROUPS) {
    defaultGroups.set(group.field, group.defaultNature);
  }

  for (const group of groups) {
    const defaultNature = defaultGroups.get(group.field);
    if (!defaultNature) continue;
    for (const account of group.accounts) {
      const accountId = getBaseGerencialAccountId(account);
      if (!/^\d+(?:\.\d+)*$/.test(accountId)) {
        throw new Error(`Não foi possível aplicar a natureza padrão à conta "${account}".`);
      }
      const existingDefault = defaultsByAccount.get(accountId);
      if (existingDefault && existingDefault !== defaultNature) {
        throw new Error(`A conta "${account}" aparece em grupos com naturezas padrão diferentes.`);
      }
      defaultsByAccount.set(accountId, defaultNature);
    }
  }

  for (const [accountId, defaultNature] of defaultsByAccount) {
    if (!Object.prototype.hasOwnProperty.call(next, accountId)) next[accountId] = defaultNature;
  }

  if (Object.keys(next).length !== Object.keys(saved).length) {
    await storage.save(next);
  }
  return next;
}

export async function loadSimulatedAudiBreakEvenInclusions(brand: 'audi' | 'vw' = 'audi'): Promise<SimulatedAudiBreakEvenInclusions> {
  const key = brand === 'vw' ? 'ebitda:simulacao_vw:break_even_inclusions:v1' : BREAK_EVEN_INCLUSIONS_KEY;
  const saved = await kvGet<unknown>(key, { throwOnError: true });
  const defaults = getDefaultBreakEvenInclusions();
  if (saved === null) return defaults;
  const knownFields = new Set(SIMULATED_AUDI_BREAK_EVEN_GROUPS.map(group => group.field));
  if (!isRecord(saved) || Object.entries(saved).some(([field, included]) =>
    !knownFields.has(field as SimulatedAudiBreakEvenField) || typeof included !== 'boolean'
  )) {
    throw new Error('As opções de inclusão do Ponto de Equilíbrio estão inválidas.');
  }
  return { ...defaults, ...saved } as SimulatedAudiBreakEvenInclusions;
}

export async function saveSimulatedAudiBreakEvenInclusions(
  inclusions: Readonly<SimulatedAudiBreakEvenInclusions>,
  brand: 'audi' | 'vw' = 'audi',
): Promise<void> {
  const knownFields = new Set(SIMULATED_AUDI_BREAK_EVEN_GROUPS.map(group => group.field));
  const entries = Object.entries(inclusions);
  if (entries.some(([field, included]) =>
    !knownFields.has(field as SimulatedAudiBreakEvenField) || typeof included !== 'boolean'
  )) {
    throw new Error('Não é possível salvar uma opção de inclusão do Ponto de Equilíbrio inválida.');
  }
  const saved = { ...getDefaultBreakEvenInclusions(), ...Object.fromEntries(entries) };
  const key = brand === 'vw' ? 'ebitda:simulacao_vw:break_even_inclusions:v1' : BREAK_EVEN_INCLUSIONS_KEY;
  if (!await kvSet(key, saved)) {
    throw new Error('Não foi possível salvar as opções do Ponto de Equilíbrio.');
  }
}

export function loadSimulatedAudiAdminAllocation(): Promise<SimulatedAudiAdminAllocation>;
export function loadSimulatedAudiAdminAllocation(brand: 'vw'): Promise<SimulatedVwAdminAllocation>;
export async function loadSimulatedAudiAdminAllocation(brand: 'audi' | 'vw' = 'audi'): Promise<SimulatedVwAdminAllocation> {
  const key = brand === 'vw' ? 'ebitda:simulacao_vw:admin_allocation:v1' : ADMIN_ALLOCATION_KEY;
  const saved = await kvGet<unknown>(key, { throwOnError: true });
  if (saved === null) return {};
  const departments = new Set<string>(brand === 'vw' ? SIMULATED_VW_BREAK_EVEN_DEPARTMENTS : SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS);
  if (!isRecord(saved) || Object.entries(saved).some(([department, percentage]) =>
    !departments.has(department)
    || typeof percentage !== 'number'
    || !Number.isFinite(percentage)
    || percentage < 0
    || percentage > 100
  )) {
    throw new Error('O rateio da Administração da Simulação Audi está inválido.');
  }
  return saved as SimulatedVwAdminAllocation;
}

export function saveSimulatedAudiAdminAllocation(allocation: Readonly<SimulatedAudiAdminAllocation>): Promise<void>;
export function saveSimulatedAudiAdminAllocation(allocation: Readonly<SimulatedVwAdminAllocation>, brand: 'vw'): Promise<void>;
export async function saveSimulatedAudiAdminAllocation(
  allocation: Readonly<SimulatedVwAdminAllocation>,
  brand: 'audi' | 'vw' = 'audi',
): Promise<void> {
  const departments = new Set<string>(brand === 'vw' ? SIMULATED_VW_BREAK_EVEN_DEPARTMENTS : SIMULATED_AUDI_BREAK_EVEN_DEPARTMENTS);
  const entries = Object.entries(allocation);
  if (entries.some(([department, percentage]) =>
    !departments.has(department)
    || typeof percentage !== 'number'
    || !Number.isFinite(percentage)
    || percentage < 0
    || percentage > 100
  )) {
    throw new Error('Não é possível salvar um percentual inválido para o rateio da Administração.');
  }
  const normalized = brand === 'vw'
    ? (isSimulatedVwAdminAllocationComplete(allocation) ? normalizeSimulatedVwAdminAllocation(allocation) : allocation)
    : (isSimulatedAudiAdminAllocationComplete(allocation) ? normalizeSimulatedAudiAdminAllocation(allocation) : allocation);
  const sorted = Object.fromEntries(Object.entries(normalized).sort(([a], [b]) => a.localeCompare(b)));
  const key = brand === 'vw' ? 'ebitda:simulacao_vw:admin_allocation:v1' : ADMIN_ALLOCATION_KEY;
  if (!await kvSet(key, sorted)) {
    throw new Error(`Não foi possível salvar o rateio da Administração da Simulação ${brand.toUpperCase()}.`);
  }
}

export async function loadSimulatedAudiRevendas(
  options: { forceRefresh?: boolean } = {},
  brand: 'audi' | 'vw' = 'audi',
): Promise<SimulatedAudiRevendaOption[]> {
  const cacheKey = brand === 'audi' ? SIMULATED_REVENDAS_CACHE_KEY : 'ebitda:simulacao_vw:revendas-cache:v1';
  if (!options.forceRefresh) {
    const cached = await kvGet<unknown>(cacheKey, { throwOnError: true });
    if (cached !== null) {
      if (!Array.isArray(cached) || !cached.every(isSimulatedAudiRevendaOption)) {
        throw new Error(`O cache de revendas do Ebitda Simulado ${brand.toUpperCase()} está inválido.`);
      }
      return cached;
    }
  }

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

  const revendas = Object.entries(classifications)
    .filter(([, classifiedBrand]) => classifiedBrand === brand)
    .map(([id]) => ({ id, name: names.get(id) ?? `Revenda ${id}` }))
    .sort((a, b) => Number(a.id) - Number(b.id));
  if (!await kvSet(cacheKey, revendas)) {
    throw new Error(`Não foi possível salvar o cache de revendas do Ebitda Simulado ${brand.toUpperCase()}.`);
  }
  return revendas;
}

export const SIMULATED_DRE_FIELDS: [keyof DreAudiDept, string][] = [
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

export async function loadSimulatedAudiAccountGroups(rule: InfluenciaDFRule | null): Promise<{ field: DreTargetField; label: string; accounts: string[] }[]> {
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
    return { field, label, accounts };
  });
}

export function loadSimulatedAudiBreakEvenInputs(
  year: number,
  month: number,
  accountNatures: Readonly<Record<string, SimulatedAudiAccountNature>>,
  inclusions: Readonly<SimulatedAudiBreakEvenInclusions>,
  influenceRule: InfluenciaDFRule | null,
  excludedRevendas?: readonly string[],
  excludedAccounts?: readonly string[],
  accountAdjustments?: readonly SimulatedAudiDreAccountAdjustment[],
): Promise<{ departments: Record<SimulatedAudiBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput>; unclassifiedAccounts: string[] }>;
export function loadSimulatedAudiBreakEvenInputs(
  year: number,
  month: number,
  accountNatures: Readonly<Record<string, SimulatedAudiAccountNature>>,
  inclusions: Readonly<SimulatedAudiBreakEvenInclusions>,
  influenceRule: InfluenciaDFRule | null,
  excludedRevendas: readonly string[],
  excludedAccounts: readonly string[],
  accountAdjustments: readonly SimulatedVwDreAccountAdjustment[],
  brand: 'vw',
): Promise<{ departments: Record<SimulatedVwBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput>; unclassifiedAccounts: string[] }>;
export async function loadSimulatedAudiBreakEvenInputs(
  year: number,
  month: number,
  accountNatures: Readonly<Record<string, SimulatedAudiAccountNature>>,
  inclusions: Readonly<SimulatedAudiBreakEvenInclusions>,
  influenceRule: InfluenciaDFRule | null,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
  accountAdjustments: readonly SimulatedVwDreAccountAdjustment[] = [],
  brand: 'audi' | 'vw' = 'audi',
): Promise<{
  departments: Record<SimulatedVwBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput>;
  unclassifiedAccounts: string[];
}> {
  const [rules, adjustments, accountGroups] = await Promise.all([
    loadRegrasDre('simulacao', { throwOnError: true }),
    loadBaseGerencialDreAdjustments('simulacao'),
    loadSimulatedAudiAccountGroups(influenceRule),
  ]);
  const excludedRevendaSet = new Set(excludedRevendas);
  const excludedAccountIds = new Set(excludedAccounts.map(getBaseGerencialAccountId));
  const adjustmentPercentages = new Map(
    accountAdjustments.map(adjustment => [
      getSimulatedAudiDreAdjustmentIdentity(adjustment),
      adjustment.percentage,
    ]),
  );
  const adjustAccountValue = (
    department: SimulatedAudiDreDepartment | 'direta',
    field: DreTargetField,
    account: string,
    value: number,
  ) => {
    const identity = getSimulatedAudiDreAdjustmentIdentity({
      department,
      field,
      accountId: getBaseGerencialAccountId(account),
    });
    const percentage = adjustmentPercentages.get(identity) ?? 0;
    return value * (1 + percentage / 100);
  };
  const departmentKeys: (SimulatedAudiDreDepartment | 'direta')[] = brand === 'vw'
    ? [...SIMULATED_VW_BREAK_EVEN_DEPARTMENTS, 'adm']
    : ALL_SIMULATED_AUDI_DRE_DEPARTMENTS;
  const departmentEntries = await Promise.all(
    departmentKeys.map(async key => ({
      key,
      data: await processDepartamentoData(
        brand,
        DEPARTMENT_TO_STORAGE[key],
        year,
        month,
        'simulacao',
        excludedRevendaSet,
      ),
    })),
  );
  const dataByDepartment = Object.fromEntries(
    departmentEntries.map(({ key, data }) => [key, data]),
  ) as Record<SimulatedAudiDreDepartment | 'direta', Awaited<ReturnType<typeof processDepartamentoData>>>;
  const periods = month === 0 ? Array.from({ length: 12 }, (_, index) => index + 1) : [month];
  const breakEvenInfluenceFields = new Set<string>([
    'receitaOperacionalLiquida',
    ...SIMULATED_AUDI_BREAK_EVEN_GROUPS.map(group => group.field),
  ]);

  const addLineAccounts = (
    department: SimulatedAudiDreDepartment | 'direta',
    data: Awaited<ReturnType<typeof processDepartamentoData>>,
    field: keyof DreAudiDept,
    callback: (account: string, value: number) => void,
  ) => {
    const line = DRE_RULE_BY_FIELD[field];
    if (!line || influenceRule?.zeroedLines?.includes(field as DreTargetField)) return;
    for (const group of rules[line] ?? []) {
      const accounts = data.grupos[group as keyof typeof data.grupos]?.contas ?? [];
      for (const account of accounts) {
        if (!excludedAccountIds.has(getBaseGerencialAccountId(account.conta))) {
          const value = SIMULATED_DRE_ADJUSTABLE_FIELDS.has(field as DreTargetField)
            ? adjustAccountValue(department, field as DreTargetField, account.conta, account.valor)
            : account.valor;
          callback(account.conta, value);
        }
      }
    }
  };

  const getInfluenceAccounts = async (department: SimulatedAudiDreDepartment | 'direta') => {
    if (
      !influenceRule
      || influenceRule.targetField === ''
      || !breakEvenInfluenceFields.has(influenceRule.targetField)
      || (influenceRule.selectedContas !== undefined && influenceRule.selectedContas.length === 0)
      || (department === 'adm' && influenceRule.targetField === 'receitaOperacionalLiquida')
    ) return [];
    const field = INFLUENCE_FIELD_BY_DRE_FIELD[influenceRule.targetField as keyof DreAudiDept];
    if (!field || influenceRule.zeroedLines?.includes(field)) return [];
    const sourceDepartments = department === 'adm'
      ? ['administracao', 'diretoria'] as DeptoClassificacao[]
      : [DEPARTMENT_TO_STORAGE[department]];
    const selectedAccounts = influenceRule.selectedContas
      ? new Set(influenceRule.selectedContas)
      : null;
    const sourceData = await Promise.all(sourceDepartments.map(sourceDepartment => {
      if (sourceDepartment === DEPARTMENT_TO_STORAGE[department]) {
        return Promise.resolve(dataByDepartment[department]);
      }
      return processDepartamentoData(brand, sourceDepartment, year, month, 'simulacao', excludedRevendaSet);
    }));
    return sourceData.flatMap(data =>
      (data.grupos.despesas_financeiras?.contas ?? [])
        .filter(account =>
          !excludedAccountIds.has(getBaseGerencialAccountId(account.conta))
          && (!selectedAccounts || selectedAccounts.has(account.conta))
        )
        .map(account => ({ account: account.conta, value: influenceRule.sign * account.valor }))
    );
  };

  const inputs = {} as Record<SimulatedVwBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput>;
  const unclassified = new Map<string, string>();
  const activeIncludedFields = SIMULATED_AUDI_BREAK_EVEN_GROUPS
    .map(group => group.field)
    .filter(field =>
      inclusions[field] && !influenceRule?.zeroedLines?.includes(field)
  );

  for (const key of departmentKeys) {
    const data = dataByDepartment[key];
    const input: SimulatedAudiBreakEvenDepartmentInput = {
      revenue: 0,
      variableOperatingRevenue: 0,
      fixedOperatingRevenue: 0,
      fixedExpenses: 0,
      variableExpenses: 0,
    };
    if (key !== 'adm') {
      addLineAccounts(key, data, 'receitaOperacionalLiquida', (_account, value) => { input.revenue += value; });
    }

    const departmentAdjustments = key === 'adm'
      ? []
      : periods.flatMap(period =>
          getActiveBaseGerencialDreAdjustments(
            adjustments,
            brand,
            DEPARTMENT_TO_STORAGE[key],
            year,
            period,
          )
        );
    const adjustmentAmount = departmentAdjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0);
    input.revenue += adjustmentAmount;
    if (inclusions.outrasReceitasOperacionais) {
      input.variableOperatingRevenue -= adjustmentAmount;
    }

    const targetField = influenceRule?.targetField || undefined;
    const financeAccounts = targetField === 'receitaOperacionalLiquida'
      || (targetField !== undefined && activeIncludedFields.includes(targetField as SimulatedAudiBreakEvenField))
      ? await getInfluenceAccounts(key)
      : [];

    const addClassifiedValue = (field: SimulatedAudiBreakEvenField, account: string, value: number) => {
      const accountId = getBaseGerencialAccountId(account);
      const nature = accountNatures[accountId];
      if (!nature && value !== 0) unclassified.set(accountId, account);
      if (field === 'outrasReceitasOperacionais' || field === 'outrasReceitasFinanceiras') {
        if (nature === 'fixa') input.fixedOperatingRevenue += value;
        if (nature === 'variavel') input.variableOperatingRevenue += value;
      } else {
        if (nature === 'fixa') input.fixedExpenses += value;
        if (nature === 'variavel') input.variableExpenses += value;
      }
    };

    for (const field of activeIncludedFields) {
      addLineAccounts(key, data, field, (account, value) => addClassifiedValue(field, account, value));
      if (targetField === field) {
        for (const account of financeAccounts) {
          addClassifiedValue(
            field,
            account.account,
            adjustAccountValue(key, field, account.account, account.value),
          );
        }
      }
    }
    if (targetField === 'receitaOperacionalLiquida' && key !== 'adm') {
      for (const account of financeAccounts) {
        input.revenue += adjustAccountValue(key, 'receitaOperacionalLiquida', account.account, account.value);
      }
    }
    inputs[key] = input;
  }

  const requiredAccounts = accountGroups
    .filter(group => activeIncludedFields.includes(group.field as SimulatedAudiBreakEvenField))
    .flatMap(group => group.accounts)
    .filter(account => !excludedAccountIds.has(getBaseGerencialAccountId(account)));
  for (const account of requiredAccounts) {
    const accountId = getBaseGerencialAccountId(account);
    if (!accountNatures[accountId]) unclassified.set(accountId, account);
  }

  return { departments: inputs, unclassifiedAccounts: [...unclassified.values()].sort((a, b) => a.localeCompare(b)) };
}

export type SimulatedAudiDreDepartment = 'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm';

export interface SimulatedAudiDreAccountAdjustment {
  department: SimulatedAudiDreDepartment;
  field: DreTargetField;
  accountId: string;
  percentage: number;
}
export type SimulatedVwDreAccountAdjustment = Omit<SimulatedAudiDreAccountAdjustment, 'department'> & {
  department: SimulatedAudiDreDepartment | 'direta';
};

const SIMULATED_DRE_ADJUSTABLE_FIELDS = new Set<DreTargetField>(DRE_TARGET_LINES.map(line => line.field));
const SIMULATED_DRE_ADJUSTABLE_DEPARTMENTS = new Set<SimulatedAudiDreDepartment>([
  'novos', 'usados', 'pecas', 'oficina', 'funilaria', 'adm',
]);

function getSimulatedAudiDreAccountAdjustmentsKey(year: number, month: number, brand: 'audi' | 'vw'): string {
  const prefix = brand === 'audi' ? SIMULATED_DRE_ACCOUNT_ADJUSTMENTS_PREFIX : 'ebitda:simulacao_vw:dre-account-adjustments:v1';
  return `${prefix}:${year}-${String(month).padStart(2, '0')}`;
}

function isSimulatedDreAccountAdjustment(value: unknown, brand: 'audi' | 'vw'): value is SimulatedVwDreAccountAdjustment {
  if (!isRecord(value)) return false;
  return (SIMULATED_DRE_ADJUSTABLE_DEPARTMENTS.has(value.department as SimulatedAudiDreDepartment)
    || (brand === 'vw' && value.department === 'direta'))
    && SIMULATED_DRE_ADJUSTABLE_FIELDS.has(value.field as DreTargetField)
    && typeof value.accountId === 'string'
    && /^\d+(?:\.\d+)*$/.test(value.accountId)
    && typeof value.percentage === 'number'
    && Number.isFinite(value.percentage)
    && value.percentage >= -100
    && value.percentage <= 100;
}

function getSimulatedAudiDreAdjustmentIdentity(
  adjustment: Pick<SimulatedVwDreAccountAdjustment, 'department' | 'field' | 'accountId'>,
): string {
  return `${adjustment.department}|${adjustment.field}|${adjustment.accountId}`;
}

export function loadSimulatedAudiDreAccountAdjustments(year: number, month: number): Promise<SimulatedAudiDreAccountAdjustment[]>;
export function loadSimulatedAudiDreAccountAdjustments(year: number, month: number, brand: 'vw'): Promise<SimulatedVwDreAccountAdjustment[]>;
export async function loadSimulatedAudiDreAccountAdjustments(
  year: number,
  month: number,
  brand: 'audi' | 'vw' = 'audi',
): Promise<SimulatedVwDreAccountAdjustment[]> {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('O período dos ajustes da DRE simulada é inválido.');
  }
  const saved = await kvGet<unknown>(getSimulatedAudiDreAccountAdjustmentsKey(year, month, brand), { throwOnError: true });
  if (saved === null) return [];
  if (
    !Array.isArray(saved)
    || !saved.every(item => isSimulatedDreAccountAdjustment(item, brand))
    || new Set(saved.map(getSimulatedAudiDreAdjustmentIdentity)).size !== saved.length
  ) {
    throw new Error('Os ajustes por conta da DRE simulada estão inválidos.');
  }
  return saved;
}

export function saveSimulatedAudiDreAccountAdjustments(year: number, month: number, adjustments: readonly SimulatedAudiDreAccountAdjustment[]): Promise<void>;
export function saveSimulatedAudiDreAccountAdjustments(year: number, month: number, adjustments: readonly SimulatedVwDreAccountAdjustment[], brand: 'vw'): Promise<void>;
export async function saveSimulatedAudiDreAccountAdjustments(
  year: number,
  month: number,
  adjustments: readonly SimulatedVwDreAccountAdjustment[],
  brand: 'audi' | 'vw' = 'audi',
): Promise<void> {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('O período dos ajustes da DRE simulada é inválido.');
  }
  const identities = adjustments.map(getSimulatedAudiDreAdjustmentIdentity);
  if (
    !adjustments.every(item => isSimulatedDreAccountAdjustment(item, brand))
    || new Set(identities).size !== adjustments.length
  ) {
    throw new Error('Não é possível salvar ajustes inválidos ou duplicados na DRE simulada.');
  }
  const sorted = [...adjustments].sort((a, b) =>
    getSimulatedAudiDreAdjustmentIdentity(a).localeCompare(getSimulatedAudiDreAdjustmentIdentity(b))
  );
  if (!await kvSet(getSimulatedAudiDreAccountAdjustmentsKey(year, month, brand), sorted)) {
    throw new Error('Não foi possível salvar os ajustes da DRE simulada.');
  }
}

export interface SimulatedAudiDreAccountDetail {
  account: string;
  value: number;
}

interface SimulatedAudiDreCache {
  version: 1;
  filterSignature: string;
  row: DreAudiRow | null;
  generatedAt: string;
}

interface SimulatedAudiFinanceCache {
  version: 1;
  filterSignature: string;
  values: Record<'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm', number>;
  generatedAt: string;
}

function isSimulatedAudiDreCache(value: unknown): value is SimulatedAudiDreCache {
  return isRecord(value)
    && value.version === 1
    && typeof value.filterSignature === 'string'
    && typeof value.generatedAt === 'string'
    && (value.row === null || isRecord(value.row));
}

function isSimulatedAudiFinanceCache(value: unknown): value is SimulatedAudiFinanceCache {
  if (
    !isRecord(value)
    || value.version !== 1
    || typeof value.filterSignature !== 'string'
    || typeof value.generatedAt !== 'string'
  ) {
    return false;
  }
  const values = value.values;
  if (!isRecord(values)) return false;
  const departments = ['novos', 'usados', 'pecas', 'oficina', 'funilaria', 'adm'] as const;
  return departments.every(department => Number.isFinite(values[department]));
}

const DEPARTMENT_TO_STORAGE: Record<SimulatedAudiDreDepartment | 'direta', DeptoClassificacao> = {
  novos: 'veiculos_novos',
  direta: 'venda_direta',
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
const SIMULATED_VW_FINANCE_DEPARTMENTS = [
  ...SIMULATED_FINANCE_DEPARTMENTS,
  { department: 'venda_direta', target: 'direta' },
] as const;

export async function detectLatestSimulatedAudiDrePeriod(): Promise<{ year: number; month: number } | null> {
  const keys = await kvKeys(`${SIMULATION_PREFIX}:*`, { throwOnError: true });
  const years = incluirAnosDemonstrativo([new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2]);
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
  options: { refreshMonth?: number } = {},
): Promise<(DreAudiRow | null)[]> {
  return loadSimulatedDreRows(year, excludedRevendas, excludedAccounts, options, 'audi');
}

export function loadSimulatedDreRows(
  year: number, excludedRevendas: readonly string[], excludedAccounts: readonly string[],
  options: { refreshMonth?: number }, brand: 'audi',
): Promise<(DreAudiRow | null)[]>;
export function loadSimulatedDreRows(
  year: number, excludedRevendas: readonly string[], excludedAccounts: readonly string[],
  options: { refreshMonth?: number }, brand: 'vw',
): Promise<(DreVwRow | null)[]>;
export async function loadSimulatedDreRows(
  year: number,
  excludedRevendas: readonly string[],
  excludedAccounts: readonly string[],
  options: { refreshMonth?: number },
  brand: 'audi' | 'vw',
): Promise<(DreAudiRow | DreVwRow | null)[]> {
  const filters = {
    excludedRevendas: [...new Set(excludedRevendas)].sort((a, b) => a.localeCompare(b)),
    excludedAccounts: [...new Set(excludedAccounts)].sort((a, b) => a.localeCompare(b)),
  };
  const filterSignature = JSON.stringify(filters);
  const cachePrefix = brand === 'vw' ? 'ebitda:simulacao_vw:dre-cache:v1' : SIMULATED_DRE_CACHE_PREFIX;
  const cacheKey = (month: number) =>
    `${cachePrefix}:${year}:M${String(month).padStart(2, '0')}:${hashSignature(filterSignature)}`;
  const refreshMonth = options.refreshMonth;
  if (refreshMonth !== undefined && (!Number.isInteger(refreshMonth) || refreshMonth < 0 || refreshMonth > 12)) {
    throw new Error('O período informado para atualizar a DRE simulada é inválido.');
  }

  const monthsToLoad = new Set<number>();
  const rows: (DreAudiRow | DreVwRow | null)[] = Array(12).fill(null);
  const cachedMonths = await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      const month = index + 1;
      if (refreshMonth === 0 || refreshMonth === month) return { month, cached: null, shouldRefresh: true };
      return {
        month,
        cached: await kvGet<unknown>(cacheKey(month), { throwOnError: true }),
        shouldRefresh: false,
      };
    }),
  );
  for (const { month, cached, shouldRefresh } of cachedMonths) {
    if (shouldRefresh) {
      monthsToLoad.add(month);
      continue;
    }
    if (cached === null) {
      monthsToLoad.add(month);
      continue;
    }
    if (!isSimulatedAudiDreCache(cached) || (
      brand === 'vw' && cached.row !== null && (!('direta' in cached.row) || !isRecord(cached.row.direta))
    )) {
      throw new Error(`O cache da DRE simulada para ${year}/${String(month).padStart(2, '0')} está inválido.`);
    }
    if (cached.filterSignature !== filterSignature) {
      monthsToLoad.add(month);
      continue;
    }
    rows[month - 1] = cached.row;
  }

  if (monthsToLoad.size === 0) return rows;

  const excludedRevendaSet = new Set(excludedRevendas);
  const excludedAccountSet = new Set(excludedAccounts.map(getBaseGerencialAccountId));
  const snapshots = await Promise.all(
    (brand === 'vw' ? SIMULATED_VW_DRE_DEPARTMENTS : SIMULATED_DRE_DEPARTMENTS).map(async department => ({
      key: department.key,
      snapshot: await loadBaseGerencialDreSnapshot(
        brand,
        year,
        department.dashboardDepartment,
        'simulacao',
        excludedRevendaSet,
        excludedAccountSet,
        monthsToLoad,
      ),
    })),
  );

  const rowsToSave: Array<{ month: number; row: DreAudiRow | DreVwRow | null }> = [];
  for (const monthNumber of monthsToLoad) {
    const hasImportedMonth = snapshots.some(department =>
      department.snapshot.months.some(month => month.month === monthNumber)
    );
    if (!hasImportedMonth) {
      rows[monthNumber - 1] = null;
      rowsToSave.push({ month: monthNumber, row: null });
      continue;
    }

    const row = brand === 'vw' ? createEmptyDreVwRow(year, monthNumber) : createEmptyDreAudiRow(year, monthNumber);
    for (const department of snapshots) {
      const month = department.snapshot.months.find(item => item.month === monthNumber);
      if (!month) continue;
      const target = department.key === 'direta'
        ? ('direta' in row ? row.direta : undefined)
        : row[department.key];
      if (!target) throw new Error('Departamento de Venda Direta indisponível na DRE.');
      for (const [field, source] of SIMULATED_DRE_FIELDS) {
        const value = month.values[source];
        if (value !== undefined) target[field] = String(value);
      }
    }
    rows[monthNumber - 1] = row;
    rowsToSave.push({ month: monthNumber, row });
  }

  await Promise.all(rowsToSave.map(async ({ month, row }) => {
    const entry: SimulatedAudiDreCache = {
      version: 1,
      filterSignature,
      row,
      generatedAt: new Date().toISOString(),
    };
    if (!await kvSet(cacheKey(month), entry)) {
      throw new Error(`Não foi possível salvar o cache da DRE simulada para ${year}/${String(month).padStart(2, '0')}.`);
    }
  }));
  return rows;
}

export async function refreshSimulatedAudiDreRows(
  year: number,
  month: number,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<(DreAudiRow | null)[]> {
  return loadSimulatedAudiDreRows(year, excludedRevendas, excludedAccounts, { refreshMonth: month });
}

export async function loadSimulatedAudiDreAccountDetails(
  year: number,
  month: number,
  department: SimulatedAudiDreDepartment | 'direta',
  field: keyof DreAudiDept,
  influenceRule?: InfluenciaDFRule,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
  brand: 'audi' | 'vw' = 'audi',
): Promise<SimulatedAudiDreAccountDetail[]> {
  if (brand === 'audi' && department === 'direta') {
    throw new Error('Venda Direta não é um departamento separado na DRE Audi.');
  }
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
    ? (brand === 'vw'
      ? ['administracao', 'veiculos_novos', 'venda_direta', 'veiculos_usados', 'pecas', 'oficina', 'funilaria', 'diretoria']
      : ['administracao', 'veiculos_novos', 'veiculos_usados', 'pecas', 'oficina', 'funilaria', 'diretoria']) as DeptoClassificacao[]
    : [DEPARTMENT_TO_STORAGE[department]];
  const data = await processDepartamentoData(
    brand,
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
          brand,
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
        processDepartamentoData(brand, sourceDepartment, year, month, 'simulacao', excludedRevendaSet)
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

export async function applySimulatedAudiDreAccountAdjustmentsToRow(
  row: DreAudiRow,
  year: number,
  month: number,
  accountAdjustments: readonly SimulatedAudiDreAccountAdjustment[],
  influenceRule?: InfluenciaDFRule,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<DreAudiRow> {
  return applySimulatedDreAccountAdjustmentsToRow(row, year, month, accountAdjustments, influenceRule, excludedRevendas, excludedAccounts, 'audi');
}

export async function applySimulatedVwDreAccountAdjustmentsToRow(
  row: DreVwRow,
  year: number,
  month: number,
  accountAdjustments: readonly SimulatedVwDreAccountAdjustment[],
  influenceRule?: InfluenciaDFRule,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<DreVwRow> {
  return applySimulatedDreAccountAdjustmentsToRow(row, year, month, accountAdjustments, influenceRule, excludedRevendas, excludedAccounts, 'vw');
}

async function applySimulatedDreAccountAdjustmentsToRow<Row extends DreAudiRow & { direta?: DreAudiDept }>(
  row: Row,
  year: number,
  month: number,
  accountAdjustments: readonly SimulatedVwDreAccountAdjustment[],
  influenceRule: InfluenciaDFRule | undefined,
  excludedRevendas: readonly string[],
  excludedAccounts: readonly string[],
  brand: 'audi' | 'vw',
): Promise<Row> {
  const activeAdjustments = accountAdjustments.filter(adjustment => adjustment.percentage !== 0);
  if (activeAdjustments.length === 0) return row;

  const next: Row = {
    ...row,
    novos: { ...row.novos },
    ...(row.direta ? { direta: { ...row.direta } } : {}),
    usados: { ...row.usados },
    pecas: { ...row.pecas },
    oficina: { ...row.oficina },
    funilaria: { ...row.funilaria },
    adm: { ...row.adm },
    ajustes: row.ajustes.map(adjustment => ({ ...adjustment, values: { ...adjustment.values } })),
  };
  const groups = new Map<string, SimulatedVwDreAccountAdjustment[]>();
  for (const adjustment of activeAdjustments) {
    const key = `${adjustment.department}|${adjustment.field}`;
    const group = groups.get(key) ?? [];
    group.push(adjustment);
    groups.set(key, group);
  }

  await Promise.all([...groups.values()].map(async group => {
    const { department, field } = group[0];
    const details = await loadSimulatedAudiDreAccountDetails(
      year,
      month,
      department,
      field,
      influenceRule,
      excludedRevendas,
      excludedAccounts,
      brand,
    );
    const valuesByAccountId = new Map<string, number>();
    for (const detail of details) {
      const accountId = getBaseGerencialAccountId(detail.account);
      if (!/^\d+(?:\.\d+)*$/.test(accountId)) continue;
      valuesByAccountId.set(accountId, (valuesByAccountId.get(accountId) ?? 0) + detail.value);
    }

    for (const adjustment of group) {
      const baseValue = valuesByAccountId.get(adjustment.accountId);
      if (baseValue === undefined) continue;
      const dept = department === 'direta' ? next.direta : next[department];
      if (!dept) throw new Error('Departamento de Venda Direta indisponível na DRE.');
      const currentValue = Number(dept[field]) || 0;
      dept[field] = String(currentValue + baseValue * adjustment.percentage / 100);
    }
  }));

  const departments: (SimulatedAudiDreDepartment | 'direta')[] = brand === 'vw'
    ? [...ALL_SIMULATED_AUDI_DRE_DEPARTMENTS, 'direta']
    : ALL_SIMULATED_AUDI_DRE_DEPARTMENTS;
  const getDepartment = (department: SimulatedAudiDreDepartment | 'direta') => {
    const dept = department === 'direta' ? next.direta : next[department];
    if (!dept) throw new Error('Departamento de Venda Direta indisponível na DRE.');
    return dept;
  };
  const value = (department: SimulatedAudiDreDepartment | 'direta', field: keyof DreAudiDept) =>
    Number(getDepartment(department)[field]) || 0;
  for (const department of departments) {
    const dept = getDepartment(department);
    if (department !== 'adm') {
      dept.lucroPrejOperacionalBruto = String(
        value(department, 'receitaOperacionalLiquida') + value(department, 'custoOperacionalReceita'),
      );
    }
    dept.margemContribuicao = String(
      value(department, 'lucroPrejOperacionalBruto')
      + value(department, 'outrasReceitasOperacionais')
      + value(department, 'outrasDespesasOperacionais'),
    );
    dept.lucroPrejOperacionalLiquido = String(
      value(department, 'margemContribuicao')
      + value(department, 'despPessoal')
      + value(department, 'despServTerceiros')
      + value(department, 'despOcupacao')
      + value(department, 'despFuncionamento')
      + value(department, 'despVendas'),
    );
    dept.lucroPrejAntesImpostos = String(
      value(department, 'lucroPrejOperacionalLiquido')
      + value(department, 'amortizacoesDepreciacoes')
      + value(department, 'outrasReceitasFinanceiras')
      + value(department, 'despFinanceirasNaoOperacional')
      + value(department, 'despesasNaoOperacionais')
      + value(department, 'outrasRendasNaoOperacionais'),
    );
    dept.lucroLiquidoExercicio = String(
      value(department, 'lucroPrejAntesImpostos')
      + value(department, 'provisoesIrpjCs')
      + value(department, 'participacoes'),
    );
  }

  return next;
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
  options: { forceRefresh?: boolean } = {},
): Promise<Record<'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm', number>> {
  return computeSimulatedFinanceByDreDepartment(year, month, selectedAccounts, excludedRevendas, excludedAccounts, options, 'audi');
}

export function computeSimulatedFinanceByDreDepartment(
  year: number, month: number, selectedAccounts: string[] | undefined,
  excludedRevendas: readonly string[], excludedAccounts: readonly string[], options: { forceRefresh?: boolean }, brand: 'audi',
): Promise<Record<SimulatedAudiDreDepartment, number>>;
export function computeSimulatedFinanceByDreDepartment(
  year: number, month: number, selectedAccounts: string[] | undefined,
  excludedRevendas: readonly string[], excludedAccounts: readonly string[], options: { forceRefresh?: boolean }, brand: 'vw',
): Promise<Record<SimulatedAudiDreDepartment | 'direta', number>>;
export async function computeSimulatedFinanceByDreDepartment(
  year: number,
  month: number,
  selectedAccounts: string[] | undefined,
  excludedRevendas: readonly string[],
  excludedAccounts: readonly string[],
  options: { forceRefresh?: boolean },
  brand: 'audi' | 'vw',
): Promise<Record<SimulatedAudiDreDepartment, number> | Record<SimulatedAudiDreDepartment | 'direta', number>> {
  const filters = {
    selectedAccounts: selectedAccounts === undefined
      ? null
      : [...new Set(selectedAccounts)].sort((a, b) => a.localeCompare(b)),
    excludedRevendas: [...new Set(excludedRevendas)].sort((a, b) => a.localeCompare(b)),
    excludedAccounts: [...new Set(excludedAccounts)].sort((a, b) => a.localeCompare(b)),
  };
  const filterSignature = JSON.stringify(filters);
  const cachePrefix = brand === 'vw' ? 'ebitda:simulacao_vw:finance-cache:v1' : SIMULATED_FINANCE_CACHE_PREFIX;
  const cacheKey =
    `${cachePrefix}:${year}:M${String(month).padStart(2, '0')}:${hashSignature(filterSignature)}`;

  if (!options.forceRefresh) {
    const cached = await kvGet<unknown>(cacheKey, { throwOnError: true });
    if (cached !== null) {
      if (!isSimulatedAudiFinanceCache(cached) || (
        brand === 'vw' && (!('direta' in cached.values) || !Number.isFinite(cached.values.direta))
      )) {
        throw new Error(`O cache das despesas financeiras simuladas para ${year}/${String(month).padStart(2, '0')} está inválido.`);
      }
      if (cached.filterSignature === filterSignature) return cached.values;
    }
  }

  const result: Record<SimulatedAudiDreDepartment | 'direta', number> = {
    novos: 0, direta: 0, usados: 0, pecas: 0, oficina: 0, funilaria: 0, adm: 0,
  };
  const excludedRevendaSet = new Set(excludedRevendas);
  const departments = await Promise.all(
    (brand === 'vw' ? SIMULATED_VW_FINANCE_DEPARTMENTS : SIMULATED_FINANCE_DEPARTMENTS).map(async item => ({
      ...item,
      data: await processDepartamentoData(
        brand,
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

  const values = brand === 'vw' ? result : {
    novos: result.novos, usados: result.usados, pecas: result.pecas,
    oficina: result.oficina, funilaria: result.funilaria, adm: result.adm,
  };
  const cache: SimulatedAudiFinanceCache = {
    version: 1,
    filterSignature,
    values,
    generatedAt: new Date().toISOString(),
  };
  if (!await kvSet(cacheKey, cache)) {
    throw new Error(`Não foi possível salvar o cache financeiro simulado para ${year}/${String(month).padStart(2, '0')}.`);
  }
  return values;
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
