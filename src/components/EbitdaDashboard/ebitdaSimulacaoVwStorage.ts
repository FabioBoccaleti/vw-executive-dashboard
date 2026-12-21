import { kvGet, kvSet } from '@/lib/kvClient';
import {
  processConsolidadoData,
  processDepartamentoDataRaw,
} from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import type { DreVwRow } from '@/components/ResumoDREDashboard/dreVwStorage';
import {
  computeSimulatedFinanceByDreDepartment,
  initializeSimulatedAudiAccountNatures,
  loadSimulatedDreRows,
  loadSimulatedAudiRevendas,
  type SimulatedAudiAccountNature,
  type SimulatedAudiFinanceDepartment,
} from './ebitdaSimulacaoAudiStorage';
import { DEFAULT_INFLUENCIA_RULE, ZEROABLE_LINES, type InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const INFLUENCE_KEY = 'ebitda:simulacao_vw:influencia_df';
const INFLUENCE_INITIALIZED_KEY = 'ebitda:simulacao_vw:config_initialized';
const VW_INFLUENCE_KEY = 'ebitda:vw:influencia_df';
const EXCLUDED_ACCOUNTS_KEY = 'ebitda:simulacao_vw:excluded_accounts';
const EXCLUDED_REVENDAS_KEY = 'ebitda:simulacao_vw:excluded_revendas';
const ACCOUNT_NATURES_KEY = 'ebitda:simulacao_vw:account_natures:v1';

export async function initializeInfluenciaVwSimulation(): Promise<void> {
  if (await kvGet<boolean>(INFLUENCE_INITIALIZED_KEY, { throwOnError: true })) return;
  const saved = await kvGet<InfluenciaDFRule>(VW_INFLUENCE_KEY, { throwOnError: true });
  if (saved !== null && !await kvSet(INFLUENCE_KEY, saved)) {
    throw new Error('Não foi possível copiar a regra do Ebitda VW para a simulação.');
  }
  if (!await kvSet(INFLUENCE_INITIALIZED_KEY, true)) {
    throw new Error('Não foi possível concluir a preparação da regra do Ebitda Simulado VW.');
  }
}

export async function loadSimulatedVwInfluenceRule(): Promise<InfluenciaDFRule> {
  const saved = await kvGet<InfluenciaDFRule>(INFLUENCE_KEY, { throwOnError: true });
  if (!saved) return { ...DEFAULT_INFLUENCIA_RULE };
  const zeroableFields = new Set(ZEROABLE_LINES.map(line => line.field));
  return {
    targetField: saved.targetField ?? '',
    sign: saved.sign === 1 ? 1 : -1,
    zeroedLines: (saved.zeroedLines ?? []).filter(field => zeroableFields.has(field)),
    selectedContas: Array.isArray(saved.selectedContas) ? saved.selectedContas : undefined,
  };
}

export async function saveSimulatedVwInfluenceRule(rule: InfluenciaDFRule): Promise<void> {
  if (!await kvSet(INFLUENCE_KEY, rule)) {
    throw new Error('Não foi possível salvar a regra do Ebitda Simulado VW.');
  }
}

async function loadStringList(key: string, validate: (value: string) => boolean): Promise<string[]> {
  const saved = await kvGet<unknown>(key, { throwOnError: true });
  if (saved === null) return [];
  if (!Array.isArray(saved) || saved.some(value => typeof value !== 'string' || !validate(value))) {
    throw new Error('O cadastro de exclusões da Simulação VW está inválido.');
  }
  return [...new Set(saved)];
}

async function saveStringList(key: string, values: readonly string[], validate: (value: string) => boolean): Promise<void> {
  if (values.some(value => typeof value !== 'string' || !validate(value))) {
    throw new Error('Não é possível salvar uma exclusão inválida na Simulação VW.');
  }
  if (!await kvSet(key, [...new Set(values)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))) {
    throw new Error('Não foi possível salvar as exclusões da Simulação VW.');
  }
}

const isAccount = (value: string) => value.trim().length > 0;
const isRevenda = (value: string) => /^\d+$/.test(value);

export const loadSimulatedVwExcludedAccounts = () => loadStringList(EXCLUDED_ACCOUNTS_KEY, isAccount);
export const saveSimulatedVwExcludedAccounts = (accounts: readonly string[]) => saveStringList(EXCLUDED_ACCOUNTS_KEY, accounts, isAccount);
export const loadSimulatedVwExcludedRevendas = () => loadStringList(EXCLUDED_REVENDAS_KEY, isRevenda);
export const saveSimulatedVwExcludedRevendas = (revendas: readonly string[]) => saveStringList(EXCLUDED_REVENDAS_KEY, revendas, isRevenda);
export const loadSimulatedVwRevendas = (options: { forceRefresh?: boolean } = {}) => loadSimulatedAudiRevendas(options, 'vw');

export async function loadSimulatedVwAccountNatures(): Promise<Record<string, SimulatedAudiAccountNature>> {
  const saved = await kvGet<unknown>(ACCOUNT_NATURES_KEY, { throwOnError: true });
  if (saved === null) return {};
  if (typeof saved !== 'object' || Array.isArray(saved) || Object.entries(saved).some(([account, nature]) =>
    !/^\d+(?:\.\d+)*$/.test(account) || (nature !== 'fixa' && nature !== 'variavel')
  )) {
    throw new Error('As classificações de custos da Simulação VW estão inválidas.');
  }
  return saved as Record<string, SimulatedAudiAccountNature>;
}

export async function saveSimulatedVwAccountNatures(natures: Readonly<Record<string, SimulatedAudiAccountNature>>): Promise<void> {
  const entries = Object.entries(natures);
  if (entries.some(([account, nature]) =>
    !/^\d+(?:\.\d+)*$/.test(account) || (nature !== 'fixa' && nature !== 'variavel')
  )) {
    throw new Error('Não é possível salvar uma classificação de custo inválida.');
  }
  if (!await kvSet(ACCOUNT_NATURES_KEY, Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b))))) {
    throw new Error('Não foi possível salvar as classificações da Simulação VW.');
  }
}

export function initializeSimulatedVwAccountNatures(rule: InfluenciaDFRule | null) {
  return initializeSimulatedAudiAccountNatures(rule, {
    load: loadSimulatedVwAccountNatures,
    save: saveSimulatedVwAccountNatures,
  });
}

export async function loadSimulatedVwDreRows(
  year: number,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
  options: { refreshMonth?: number } = {},
): Promise<(DreVwRow | null)[]> {
  return loadSimulatedDreRows(year, excludedRevendas, excludedAccounts, options, 'vw');
}

export async function refreshSimulatedVwDreRows(
  year: number,
  month: number,
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
): Promise<(DreVwRow | null)[]> {
  return loadSimulatedVwDreRows(year, excludedRevendas, excludedAccounts, { refreshMonth: month });
}

export async function loadSimulatedVwFinanceDepartment(
  year: number,
  department: SimulatedAudiFinanceDepartment,
) {
  const data = department === 'consolidado'
    ? await processConsolidadoData('vw', year, 0, 'simulacao')
    : await processDepartamentoDataRaw('vw', department, year, 0, 'simulacao');
  return data.grupos.despesas_financeiras;
}

export async function computeSimulatedVwFinanceByDreDepartment(
  year: number,
  month: number,
  selectedAccounts?: string[],
  excludedRevendas: readonly string[] = [],
  excludedAccounts: readonly string[] = [],
  options: { forceRefresh?: boolean } = {},
): Promise<Record<'novos' | 'direta' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm', number>> {
  return computeSimulatedFinanceByDreDepartment(year, month, selectedAccounts, excludedRevendas, excludedAccounts, options, 'vw');
}
