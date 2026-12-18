import { kvClearPattern, kvGet, kvSet, kvKeys } from '@/lib/kvClient';

export interface BaseGerencialRow {
  conta: string;
  isMain: boolean;
  saldoAnterior: number;
  valDebito: number;
  valCredito: number;
  saldoPeriodo: number;
  saldoAtual: number;
}

export interface BaseGerencialTotalRow {
  saldoAnterior: number;
  valDebito: number;
  valCredito: number;
  saldoPeriodo: number;
  saldoAtual: number;
}

export interface BaseGerencialMesData {
  rows: BaseGerencialRow[];
  totalRow: BaseGerencialTotalRow | null;
  importedAt: string;
  fileName: string;
}

export type BaseGerencialDreAdjustmentStatus = 'active' | 'replaced' | 'deleted';

export interface BaseGerencialDreAdjustment {
  id: string;
  marca: Marca;
  departamento: DeptoClassificacao;
  year: number;
  month: number;
  amount: number;
  reason: string;
  status: BaseGerencialDreAdjustmentStatus;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
  replacesId?: string;
}

const KEY_PREFIX = 'basege';
const SIMULATION_KEY_PREFIX = 'basegesim';

export type BaseGerencialStorageScope = 'base' | 'simulacao';

export function getBaseGerencialStoragePrefix(scope: BaseGerencialStorageScope = 'base'): string {
  return scope === 'simulacao' ? SIMULATION_KEY_PREFIX : KEY_PREFIX;
}

function scopedKey(scope: BaseGerencialStorageScope, suffix: string): string {
  return `${getBaseGerencialStoragePrefix(scope)}:${suffix}`;
}

export async function initializeBaseGerencialSimulation(): Promise<void> {
  const initializedKey = scopedKey('simulacao', 'config-initialized');
  if (await kvGet<boolean>(initializedKey, { throwOnError: true })) return;

  const suffixes = [
    'classificacoes_conta',
    'revendas',
    'regras_departamentos',
    'contas_tipo_item',
    'regras_dre',
  ];
  const configs = await Promise.all(
    suffixes.map(suffix => kvGet<unknown>(scopedKey('base', suffix), { throwOnError: true })),
  );

  for (let index = 0; index < suffixes.length; index += 1) {
    const config = configs[index];
    if (config === null) continue;
    const saved = await kvSet(scopedKey('simulacao', suffixes[index]), config);
    if (!saved) throw new Error(`Não foi possível copiar a configuração "${suffixes[index]}" para a Simulação.`);
  }

  if (!await kvSet(initializedKey, true)) {
    throw new Error('Não foi possível concluir a cópia inicial das configurações da Simulação.');
  }
}

export async function loadPinheirosContasFixas(scope: BaseGerencialStorageScope = 'base'): Promise<string[]> {
  const contas = await kvGet<string[]>(scopedKey(scope, 'pinheiros:contas-fixas'), { throwOnError: true });
  if (contas === null) return [];
  if (!Array.isArray(contas) || contas.some(conta => typeof conta !== 'string' || !/^\d+$/.test(conta))) {
    throw new Error('Seleção de despesas fixas de Pinheiros inválida.');
  }
  return contas;
}

export async function savePinheirosContasFixas(
  contas: string[],
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  if (!await kvSet(scopedKey(scope, 'pinheiros:contas-fixas'), [...new Set(contas)])) {
    throw new Error('Não foi possível salvar as despesas fixas de Pinheiros.');
  }
}

export interface BaseGerencialDreCache {
  version: 3;
  values: Record<string, number[]>;
  generatedAt: string;
}

const dreCacheKey = (marca: Marca, year: number, departamento: string, scope: BaseGerencialStorageScope) =>
  scopedKey(scope, `dre-cache:${marca}:${year}:${departamento}`);

export async function getBaseGerencialDreCache(
  marca: Marca,
  year: number,
  departamento: string,
  scope: BaseGerencialStorageScope = 'base',
): Promise<BaseGerencialDreCache | null> {
  return kvGet<BaseGerencialDreCache>(dreCacheKey(marca, year, departamento, scope));
}

export async function setBaseGerencialDreCache(
  marca: Marca,
  year: number,
  departamento: string,
  values: Record<string, number[]>,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(dreCacheKey(marca, year, departamento, scope), {
    version: 3,
    values,
    generatedAt: new Date().toISOString(),
  } satisfies BaseGerencialDreCache);
}

export async function invalidateBaseGerencialDreCache(scope: BaseGerencialStorageScope = 'base'): Promise<void> {
  await kvClearPattern(scopedKey(scope, 'dre-cache:*'));
}

export async function loadBaseGerencialDreAdjustments(
  scope: BaseGerencialStorageScope = 'base',
): Promise<BaseGerencialDreAdjustment[]> {
  return (await kvGet<BaseGerencialDreAdjustment[]>(scopedKey(scope, 'dre-adjustments'))) ?? [];
}

export async function saveBaseGerencialDreAdjustments(
  adjustments: BaseGerencialDreAdjustment[],
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'dre-adjustments'), adjustments);
  await invalidateBaseGerencialDreCache(scope);
}

export function getActiveBaseGerencialDreAdjustments(
  adjustments: BaseGerencialDreAdjustment[],
  marca: Marca,
  departamento: DeptoClassificacao,
  year: number,
  month: number,
): BaseGerencialDreAdjustment[] {
  return adjustments.filter(adjustment =>
    adjustment.marca === marca &&
    adjustment.departamento === departamento &&
    adjustment.year === year &&
    adjustment.month === month &&
    adjustment.status === 'active'
  );
}

function makeKey(year: number, mes: number, scope: BaseGerencialStorageScope): string {
  return `${getBaseGerencialStoragePrefix(scope)}:${year}:M${String(mes).padStart(2, '0')}`;
}

export async function getBaseGerencialMes(
  year: number,
  mes: number,
  scope: BaseGerencialStorageScope = 'base',
): Promise<BaseGerencialMesData | null> {
  return kvGet<BaseGerencialMesData>(makeKey(year, mes, scope));
}

export async function setBaseGerencialMes(
  year: number,
  mes: number,
  data: BaseGerencialMesData,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(makeKey(year, mes, scope), data);
  await invalidateBaseGerencialDreCache(scope);
}

export async function deleteBaseGerencialMes(
  year: number,
  mes: number,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(makeKey(year, mes, scope), null);
  await invalidateBaseGerencialDreCache(scope);
}

export async function getAllImportedMesesData(
  scope: BaseGerencialStorageScope = 'base',
): Promise<BaseGerencialMesData[]> {
  const prefix = getBaseGerencialStoragePrefix(scope);
  const keys = await kvKeys(`${prefix}:*`);
  const dataKeys = keys.filter(k => new RegExp(`^${prefix}:\\d{4}:M(0[1-9]|1[0-2])$`).test(k));
  const results = await Promise.all(dataKeys.map(k => kvGet<BaseGerencialMesData>(k)));
  return results.filter((d): d is BaseGerencialMesData => d !== null);
}

// ─── Classificação de Revendas (Marca) ───────────────────────────────────────

export type Marca = 'audi' | 'vw';

export const MARCA_LABELS: Record<Marca, string> = {
  audi: 'Audi',
  vw: 'VW',
};

export async function loadClassificacaoRevendas(
  scope: BaseGerencialStorageScope = 'base',
): Promise<Record<string, Marca>> {
  return (await kvGet<Record<string, Marca>>(scopedKey(scope, 'revendas'))) ?? {};
}

export async function saveClassificacaoRevendas(
  data: Record<string, Marca>,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'revendas'), data);
  await invalidateBaseGerencialDreCache(scope);
}

// ─── Regras de Departamentos ─────────────────────────────────────────────────

export type DeptoClassificacao =
  | 'veiculos_novos'
  | 'venda_direta'
  | 'veiculos_usados'
  | 'pecas'
  | 'oficina'
  | 'funilaria'
  | 'administracao'
  | 'diretoria';

export const DEPTO_CLASSIFICACAO_LABELS: Record<DeptoClassificacao, string> = {
  veiculos_novos:  'Veículos Novos',
  venda_direta:    'Venda Direta',
  veiculos_usados: 'Veículos Usados',
  pecas:           'Peças',
  oficina:         'Oficina',
  funilaria:       'Funilaria',
  administracao:   'Administração',
  diretoria:       'Diretoria',
};

export const DEPTO_CLASSIFICACOES_ORDENADAS: DeptoClassificacao[] = [
  'veiculos_novos', 'venda_direta', 'veiculos_usados', 'pecas',
  'oficina', 'funilaria', 'administracao', 'diretoria',
];

// Para contas que começam com 3 ou 4, a classificação pode depender do Tipo Item
export interface RegraDepto {
  // Classificação padrão (usada para contas que NÃO começam com 3 ou 4)
  default?: DeptoClassificacao;
  // Classificações específicas por Tipo Item (P/S/V) - apenas para contas 3 e 4
  byTipoItem?: {
    P?: DeptoClassificacao;
    S?: DeptoClassificacao;
    V?: DeptoClassificacao;
  };
}

export async function loadRegrasDeptos(
  scope: BaseGerencialStorageScope = 'base',
): Promise<Record<string, RegraDepto>> {
  return (await kvGet<Record<string, RegraDepto>>(scopedKey(scope, 'regras_departamentos'))) ?? {};
}

export async function saveRegrasDeptos(
  data: Record<string, RegraDepto>,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'regras_departamentos'), data);
  await invalidateBaseGerencialDreCache(scope);
}

// ─── Classificação de Tipo de Conta ──────────────────────────────────────────

export type TipoContaClassificacao =
  | 'receita_vendas'
  | 'receitas_operacionais'
  | 'receitas_financeiras'
  | 'outras_receitas_financeiras'
  | 'receitas_nao_operacionais'
  | 'custos_operacionais'
  | 'despesas_pessoal'
  | 'despesas_servicos_terceiros'
  | 'despesas_ocupacao'
  | 'despesas_funcionamento'
  | 'despesas_vendas'
  | 'amortizacoes_depreciacoes'
  | 'despesas_financeiras'
  | 'outras_despesas_operacionais'
  | 'despesas_financeiras_nao_operacional'
  | 'despesas_nao_operacionais'
  | 'outras_rendas_nao_operacionais'
  | 'provisoes_irpj_cs'
  | 'participacoes';

export const TIPO_CONTA_LABELS: Record<TipoContaClassificacao, string> = {
  receita_vendas:                'Receita de Vendas',
  receitas_operacionais:         'Receitas Operacionais',
  receitas_financeiras:          'Receitas Financeiras',
  outras_receitas_financeiras:   'Outras Receitas Financeiras',
  receitas_nao_operacionais:     'Receitas não Operacionais',
  custos_operacionais:           'Custos Operacionais',
  despesas_pessoal:              'Despesas c/ Pessoal',
  despesas_servicos_terceiros:   'Despesas c/ Serviços de Terceiros',
  despesas_ocupacao:             'Despesas c/ Ocupação',
  despesas_funcionamento:        'Despesas de Funcionamento',
  despesas_vendas:               'Despesas c/ Vendas',
  amortizacoes_depreciacoes:     'Amortizações de Depreciações',
  despesas_financeiras:          'Despesas Financeiras',
  outras_despesas_operacionais:  'Outras Despesas Operacionais',
  despesas_financeiras_nao_operacional: 'Despesas Financeiras Não Operacional',
  despesas_nao_operacionais:     'Despesas Não Operacionais',
  outras_rendas_nao_operacionais: 'Outras Rendas Não Operacionais',
  provisoes_irpj_cs:             'Provisões IRPJ e C.S.',
  participacoes:                 'Participações',
};

export const TIPOS_CONTA_ORDENADOS: TipoContaClassificacao[] = [
  'receita_vendas',
  'receitas_operacionais',
  'receitas_financeiras',
  'outras_receitas_financeiras',
  'receitas_nao_operacionais',
  'custos_operacionais',
  'despesas_pessoal',
  'despesas_servicos_terceiros',
  'despesas_ocupacao',
  'despesas_funcionamento',
  'despesas_vendas',
  'amortizacoes_depreciacoes',
  'despesas_financeiras',
  'outras_despesas_operacionais',
  'despesas_financeiras_nao_operacional',
  'despesas_nao_operacionais',
  'outras_rendas_nao_operacionais',
  'provisoes_irpj_cs',
  'participacoes',
];

export async function loadClassificacoesConta(
  scope: BaseGerencialStorageScope = 'base',
  options?: { throwOnError?: boolean },
): Promise<Record<string, TipoContaClassificacao>> {
  return (await kvGet<Record<string, TipoContaClassificacao>>(scopedKey(scope, 'classificacoes_conta'), options)) ?? {};
}

export async function saveClassificacoesConta(
  data: Record<string, TipoContaClassificacao>,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'classificacoes_conta'), data);
  await invalidateBaseGerencialDreCache(scope);
}

// ─── Regras de alimentação da DRE ───────────────────────────────────────────

export type BaseGerencialDreLine =
  | 'receita_operacional_liquida'
  | 'custo_operacional_receita'
  | 'outras_receitas_operacionais'
  | 'outras_despesas_operacionais'
  | 'despesas_pessoal'
  | 'despesas_servicos_terceiros'
  | 'despesas_ocupacao'
  | 'despesas_funcionamento'
  | 'despesas_vendas'
  | 'amortizacoes_depreciacoes'
  | 'outras_receitas_financeiras'
  | 'despesas_financeiras_nao_operacional'
  | 'despesas_nao_operacionais'
  | 'outras_rendas_nao_operacionais'
  | 'provisoes_irpj_cs'
  | 'participacoes';

export type BaseGerencialDreRules = Partial<Record<BaseGerencialDreLine, TipoContaClassificacao[]>>;

export async function loadRegrasDre(
  scope: BaseGerencialStorageScope = 'base',
  options?: { throwOnError?: boolean },
): Promise<BaseGerencialDreRules> {
  return (await kvGet<BaseGerencialDreRules>(scopedKey(scope, 'regras_dre'), options)) ?? {};
}

export async function saveRegrasDre(
  data: BaseGerencialDreRules,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'regras_dre'), data);
  await invalidateBaseGerencialDreCache(scope);
}

// ─── Dados Operacionais por Período e Departamento ───────────────────────────

export interface DadosOperacionais {
  funcionarios?: number;
  volumeVendas?: number;
}

export function dadosOpKey(
  year: number,
  mes: number,
  marca: Marca,
  departamento: DeptoClassificacao | 'consolidado',
): string {
  return `${year}:M${String(mes).padStart(2, '0')}:${marca}:${departamento}`;
}

export async function loadAllDadosOperacionais(
  scope: BaseGerencialStorageScope = 'base',
): Promise<Record<string, DadosOperacionais>> {
  return (await kvGet<Record<string, DadosOperacionais>>(scopedKey(scope, 'dados_operacionais'))) ?? {};
}

export async function saveAllDadosOperacionais(
  data: Record<string, DadosOperacionais>,
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'dados_operacionais'), data);
  await invalidateBaseGerencialDreCache(scope);
}

// ─── Cenários de Análise de Eficiência ───────────────────────────────────────

export type NumeradorTipo =
  | { tipo: 'resultado' }
  | { tipo: 'resultado_sem_fin' }
  | { tipo: 'grupo'; grupo: TipoContaClassificacao }
  | { tipo: 'multi_grupo'; grupos: TipoContaClassificacao[] }
  | { tipo: 'conta'; conta: string }
  | { tipo: 'multi_conta'; contas: string[] };

export type DenominadorTipo =
  | { tipo: 'funcionarios' }
  | { tipo: 'volume_vendas' }
  | { tipo: 'resultado' }
  | { tipo: 'resultado_sem_fin' }
  | { tipo: 'grupo'; grupo: TipoContaClassificacao }
  | { tipo: 'multi_grupo'; grupos: TipoContaClassificacao[] }
  | { tipo: 'conta'; conta: string }
  | { tipo: 'multi_conta'; contas: string[] };

export interface BaseGerencialIndicadorConfig {
  id: string;
  nome: string;
  numerador: NumeradorTipo;
  denominador: DenominadorTipo;
  formato: 'reais' | 'percentual' | 'reais_por_unidade';
  meta?: number; // em reais ou em % (ex: 15 significa 15%)
  melhorQuando: 'maior' | 'menor';
}

export interface BaseGerencialCenario {
  id: string;
  nome: string;
  departamento: DeptoClassificacao | 'consolidado'; // sem marca: cenário se aplica a VW e Audi
  indicadores: BaseGerencialIndicadorConfig[];
  criadoEm: string;
}

export async function loadCenarios(
  scope: BaseGerencialStorageScope = 'base',
): Promise<BaseGerencialCenario[]> {
  return (await kvGet<BaseGerencialCenario[]>(scopedKey(scope, 'cenarios'))) ?? [];
}

export async function saveCenarios(
  cenarios: BaseGerencialCenario[],
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'cenarios'), cenarios);
}

// ─── Contas que usam Regra de Tipo Item (P/S/V) ──────────────────────────────

// Retorna null se nunca foi configurado (permite fallback para comportamento legado)
export async function loadContasTipoItem(
  scope: BaseGerencialStorageScope = 'base',
): Promise<string[] | null> {
  return kvGet<string[]>(scopedKey(scope, 'contas_tipo_item'));
}

export async function saveContasTipoItem(
  contas: string[],
  scope: BaseGerencialStorageScope = 'base',
): Promise<void> {
  await kvSet(scopedKey(scope, 'contas_tipo_item'), contas);
  await invalidateBaseGerencialDreCache(scope);
}
