import { kvDelete, kvGet, kvKeys, kvSet } from '@/lib/kvClient';
import type { ControleRecebimentoRow } from './recebimento';

export type DespachanteCategory = 'novos' | 'usados';
export type DespachanteMarca = 'vw' | 'audi';

/** Dados de uma aba (marca) do arquivo semanal já tratados. */
export interface DespachanteMarcaData {
  marca: DespachanteMarca;
  sheetName: string;
  titulo: string;
  /** Data de vencimento extraída do título (dd/mm/aaaa), quando disponível. */
  vencimento: string | null;
  /** Rótulos das colunas na ordem original (já sem colunas vazias/trailing). */
  headers: string[];
  /** Subconjunto de `headers` que corresponde a valores monetários. */
  numericHeaders: string[];
  /** Linhas de dados; colunas de texto como string e monetárias como número. */
  rows: Array<Record<string, string | number>>;
}

/** Conteúdo importado de uma semana (um arquivo com as abas VW e Audi). */
export interface DespachanteWeekData {
  category: DespachanteCategory;
  year: number;
  /** Mês 1-12. */
  month: number;
  /** Semana do mês 1-5. */
  week: number;
  fileName: string;
  importedAt: string;
  marcas: DespachanteMarcaData[];
}

export interface DespachanteServiceOption {
  id: string;
  name: string;
  category: DespachanteCategory;
  departmentId?: string;
}

export interface DespachanteVendorOption {
  id: string;
  name: string;
  brands: DespachanteMarca[];
}

export interface DespachanteDepartmentOption {
  id: string;
  name: string;
  brands: DespachanteMarca[];
}

export interface DespachanteTaxRate {
  id: string;
  rate: number;
  startMonth: number;
  startYear: number;
  endMonth: number;
  endYear: number;
}

type StoredDespachanteServiceOption = Omit<DespachanteServiceOption, 'category'> & {
  category?: DespachanteCategory;
};

export type DespachanteReceivingSelection =
  | { type: 'amount'; amount: number | null }
  | { type: 'service'; serviceId: string; serviceName: string }
  | { type: 'none' };

export type DespachanteReceivingEntries = Record<string, DespachanteReceivingSelection>;
export type DespachanteVendorSelections = Record<string, string>;
export type DespachanteDepartmentSelections = Record<string, string>;
export type DespachanteClientCodeSelections = Record<string, string>;
export interface DespachanteReceiptAddedRow {
  id: string;
  afterRowKey: string;
  values: Partial<ControleRecebimentoRow>;
}
export interface DespachanteReceiptRowActions {
  hiddenRows: Record<string, true>;
  rowEdits: Record<string, Partial<ControleRecebimentoRow>>;
  addedRows: DespachanteReceiptAddedRow[];
}

const mm = (month: number) => String(month).padStart(2, '0');

const keyFor = (category: DespachanteCategory, year: number, month: number, week: number) =>
  `despachante:${category}:${year}:M${mm(month)}:S${week}`;

const DESPACHANTE_SERVICES_KEY = 'despachante:servicos';
const DESPACHANTE_VENDORS_KEY = 'despachante:vendedores:cadastro';
const DESPACHANTE_DEPARTMENTS_KEY = 'despachante:departamentos:cadastro';
const DESPACHANTE_TAX_RATES_KEY = 'despachante:aliquotas-imposto';

export function getDespachanteTaxRatePeriodIndex(year: number, month: number): number {
  return year * 12 + month - 1;
}

export function findDespachanteTaxRate(
  rates: DespachanteTaxRate[],
  year: number,
  month: number,
): DespachanteTaxRate | undefined {
  const period = getDespachanteTaxRatePeriodIndex(year, month);
  return rates.find(rate =>
    period >= getDespachanteTaxRatePeriodIndex(rate.startYear, rate.startMonth)
    && period <= getDespachanteTaxRatePeriodIndex(rate.endYear, rate.endMonth),
  );
}

export async function getDespachanteTaxRates(): Promise<DespachanteTaxRate[]> {
  return (await kvGet<DespachanteTaxRate[]>(DESPACHANTE_TAX_RATES_KEY, { throwOnError: true })) ?? [];
}

export async function saveDespachanteTaxRates(rates: DespachanteTaxRate[]): Promise<void> {
  const saved = await kvSet(DESPACHANTE_TAX_RATES_KEY, rates);
  if (!saved) throw new Error('Não foi possível salvar as alíquotas de imposto.');
}

const receivingKeyFor = (
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
) => `despachante:recebimento:${category}:${year}:M${mm(month)}:S${week}:${marca}`;

const vendorSelectionsKeyFor = (
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
) => `despachante:vendedores:${category}:${year}:M${mm(month)}:S${week}:${marca}`;

const clientCodeSelectionsKeyFor = (
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
) => `despachante:codigos-cliente:${category}:${year}:M${mm(month)}:S${week}:${marca}`;

const departmentSelectionsKeyFor = (
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
) => `despachante:departamentos-selecionados:${category}:${year}:M${mm(month)}:S${week}:${marca}`;

const receiptRowActionsKeyFor = (
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
) => `despachante:acoes-linhas:${category}:${year}:M${mm(month)}:S${week}:${marca}`;

async function clearDespachanteWeekCustomizations(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
): Promise<void> {
  const brands: DespachanteMarca[] = ['vw', 'audi'];
  const customizationKeys = brands.flatMap(marca => [
    receivingKeyFor(category, year, month, week, marca),
    vendorSelectionsKeyFor(category, year, month, week, marca),
    clientCodeSelectionsKeyFor(category, year, month, week, marca),
    departmentSelectionsKeyFor(category, year, month, week, marca),
    receiptRowActionsKeyFor(category, year, month, week, marca),
  ]);
  const deletedCustomizations = await Promise.all(customizationKeys.map(key => kvDelete(key)));
  if (deletedCustomizations.some(deleted => !deleted)) {
    throw new Error(`Não foi possível remover as personalizações da Semana ${week}.`);
  }
}

export async function getDespachanteServices(): Promise<DespachanteServiceOption[]> {
  const stored = await kvGet<StoredDespachanteServiceOption[]>(DESPACHANTE_SERVICES_KEY, { throwOnError: true });
  return (stored ?? []).map(service => ({
    ...service,
    category: service.category === 'usados' ? 'usados' : 'novos',
  }));
}

export async function saveDespachanteServices(services: DespachanteServiceOption[]): Promise<void> {
  const saved = await kvSet(DESPACHANTE_SERVICES_KEY, services);
  if (!saved) throw new Error('Não foi possível salvar o cadastro de serviços.');
}

export async function getDespachanteVendors(): Promise<DespachanteVendorOption[]> {
  return (await kvGet<DespachanteVendorOption[]>(DESPACHANTE_VENDORS_KEY, { throwOnError: true })) ?? [];
}

export async function saveDespachanteVendors(vendors: DespachanteVendorOption[]): Promise<void> {
  const saved = await kvSet(DESPACHANTE_VENDORS_KEY, vendors);
  if (!saved) throw new Error('Não foi possível salvar o cadastro de vendedores.');
}

export async function getDespachanteDepartments(): Promise<DespachanteDepartmentOption[]> {
  return (await kvGet<DespachanteDepartmentOption[]>(DESPACHANTE_DEPARTMENTS_KEY, { throwOnError: true })) ?? [];
}

export async function saveDespachanteDepartments(departments: DespachanteDepartmentOption[]): Promise<void> {
  const saved = await kvSet(DESPACHANTE_DEPARTMENTS_KEY, departments);
  if (!saved) throw new Error('Não foi possível salvar o cadastro de departamentos.');
}

export async function getDespachanteReceivingEntries(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
): Promise<DespachanteReceivingEntries> {
  return (await kvGet<DespachanteReceivingEntries>(
    receivingKeyFor(category, year, month, week, marca),
    { throwOnError: true },
  )) ?? {};
}

export async function saveDespachanteReceivingEntries(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
  entries: DespachanteReceivingEntries,
): Promise<void> {
  const saved = await kvSet(receivingKeyFor(category, year, month, week, marca), entries);
  if (!saved) throw new Error('Não foi possível salvar os valores de recebimento.');
}

export async function getDespachanteVendorSelections(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
): Promise<DespachanteVendorSelections> {
  return (await kvGet<DespachanteVendorSelections>(
    vendorSelectionsKeyFor(category, year, month, week, marca),
    { throwOnError: true },
  )) ?? {};
}

export async function saveDespachanteVendorSelections(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
  selections: DespachanteVendorSelections,
): Promise<void> {
  const saved = await kvSet(vendorSelectionsKeyFor(category, year, month, week, marca), selections);
  if (!saved) throw new Error('Não foi possível salvar os vendedores selecionados.');
}

export async function getDespachanteClientCodeSelections(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
): Promise<DespachanteClientCodeSelections> {
  return (await kvGet<DespachanteClientCodeSelections>(
    clientCodeSelectionsKeyFor(category, year, month, week, marca),
    { throwOnError: true },
  )) ?? {};
}

export async function saveDespachanteClientCodeSelections(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
  selections: DespachanteClientCodeSelections,
): Promise<void> {
  const saved = await kvSet(clientCodeSelectionsKeyFor(category, year, month, week, marca), selections);
  if (!saved) throw new Error('Não foi possível salvar os códigos de cliente selecionados.');
}

export async function getDespachanteDepartmentSelections(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
): Promise<DespachanteDepartmentSelections> {
  return (await kvGet<DespachanteDepartmentSelections>(
    departmentSelectionsKeyFor(category, year, month, week, marca),
    { throwOnError: true },
  )) ?? {};
}

export async function saveDespachanteDepartmentSelections(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
  selections: DespachanteDepartmentSelections,
): Promise<void> {
  const saved = await kvSet(departmentSelectionsKeyFor(category, year, month, week, marca), selections);
  if (!saved) throw new Error('Não foi possível salvar os departamentos selecionados.');
}

export async function getDespachanteReceiptRowActions(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
): Promise<DespachanteReceiptRowActions> {
  const saved = await kvGet<DespachanteReceiptRowActions>(
    receiptRowActionsKeyFor(category, year, month, week, marca),
    { throwOnError: true },
  );
  return {
    hiddenRows: saved?.hiddenRows ?? {},
    rowEdits: saved?.rowEdits ?? {},
    addedRows: saved?.addedRows ?? [],
  };
}

export async function saveDespachanteReceiptRowActions(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
  marca: DespachanteMarca,
  actions: DespachanteReceiptRowActions,
): Promise<void> {
  const saved = await kvSet(receiptRowActionsKeyFor(category, year, month, week, marca), actions);
  if (!saved) throw new Error('Não foi possível salvar as alterações das linhas.');
}

export async function getDespachanteWeek(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
) {
  return kvGet<DespachanteWeekData>(keyFor(category, year, month, week));
}

export async function setDespachanteWeek(data: DespachanteWeekData) {
  const key = keyFor(data.category, data.year, data.month, data.week);
  const existing = await kvGet<DespachanteWeekData>(key, { throwOnError: true });
  if (existing) {
    throw new Error(`A Semana ${data.week} já possui dados importados. Remova os dados da semana antes de importar novamente.`);
  }
  await clearDespachanteWeekCustomizations(data.category, data.year, data.month, data.week);
  const saved = await kvSet(key, data);
  if (!saved) throw new Error(`Não foi possível salvar os dados da Semana ${data.week}.`);
}

export async function deleteDespachanteWeek(
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
) {
  await clearDespachanteWeekCustomizations(category, year, month, week);
  const deleted = await kvDelete(keyFor(category, year, month, week));
  if (!deleted) throw new Error(`Não foi possível remover os dados da Semana ${week}.`);
}

/** Semanas (1-5) já importadas para a categoria/mês, em ordem crescente. */
export async function listDespachanteWeeks(
  category: DespachanteCategory,
  year: number,
  month: number,
): Promise<number[]> {
  const keys = await kvKeys(`despachante:${category}:${year}:M${mm(month)}:S*`);
  return keys
    .map(key => {
      const match = key.match(/:S(\d+)$/);
      return match ? Number(match[1]) : null;
    })
    .filter((week): week is number => week !== null)
    .sort((left, right) => left - right);
}

/** Todas as semanas importadas da categoria/mês, ordenadas por semana. */
export async function getDespachanteMonth(
  category: DespachanteCategory,
  year: number,
  month: number,
): Promise<DespachanteWeekData[]> {
  const weeks = await listDespachanteWeeks(category, year, month);
  const result: DespachanteWeekData[] = [];
  for (const week of weeks) {
    const data = await getDespachanteWeek(category, year, month, week);
    if (data) result.push(data);
  }
  return result;
}
