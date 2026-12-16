import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Copy, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getDespachanteClientCodeSelections,
  getDespachanteDepartmentSelections,
  getDespachanteDepartments,
  getDespachanteReceivingEntries,
  getDespachanteReceiptRowActions,
  getDespachanteVendorSelections,
  getDespachanteVendors,
  getDespachanteServices,
  findDespachanteTaxRate,
  getDespachanteTaxRates,
  getDespachanteWeek,
  saveDespachanteReceivingEntries,
  saveDespachanteClientCodeSelections,
  saveDespachanteDepartmentSelections,
  saveDespachanteReceiptRowActions,
  saveDespachanteVendorSelections,
  type DespachanteCategory,
  type DespachanteClientCodeSelections,
  type DespachanteDepartmentOption,
  type DespachanteDepartmentSelections,
  type DespachanteReceiptRowActions,
  type DespachanteReceiptAddedRow,
  type DespachanteMarca,
  type DespachanteReceivingEntries,
  type DespachanteReceivingSelection,
  type DespachanteServiceOption,
  type DespachanteTaxRate,
  type DespachanteVendorSelections,
  type DespachanteVendorOption,
  type DespachanteWeekData,
} from './storage';
import { formatBRL, MARCA_LABEL, normalize } from './shared';
import { MonthlyExpenseReportActions } from './MonthlyExpenseReportActions';
import { loadVendasResultadoRows, type VendasResultadoRow } from '../vendasResultadoStorage';
import {
  applyDespachanteReceivingSelection,
  getDespachanteReceiptRowKeys,
  mapControleRecebimentoRow,
  recalculateControleRecebimentoRow,
  type ControleRecebimentoRow,
} from './recebimento';

interface Props {
  category: DespachanteCategory;
  year: number;
  month: number;
  week: number;
  marca: DespachanteMarca;
}

type Column = {
  key: keyof ControleRecebimentoRow | 'spacer' | 'actions' | 'departamento';
  label: string;
  currency?: boolean;
  highlighted?: boolean;
};

const COLUMN_GROUPS: Array<{ label: string; columns: Column[] }> = [
  {
    label: 'Descrição',
    columns: [
      { key: 'codigoCliente', label: 'Código Cliente' },
      { key: 'cliente', label: 'Cliente' },
      { key: 'vendedor', label: 'Vendedor' },
      { key: 'placa', label: 'Placa' },
      { key: 'chassi', label: 'Chassi' },
      { key: 'ficha', label: 'Ficha' },
      { key: 'municipioAtual', label: 'Município Atual' },
    ],
  },
  {
    label: 'Valores a Pagar',
    columns: [
      { key: 'placaEspecial', label: 'Placa Especial R$', currency: true },
      { key: 'ipvaPagar', label: 'IPVA R$', currency: true },
      { key: 'dpvat', label: 'DPVAT R$', currency: true },
      { key: 'taxas', label: 'Taxas R$', currency: true },
      { key: 'honorarios', label: 'Honorários R$', currency: true },
      { key: 'totalPagar', label: 'Total R$', currency: true },
    ],
  },
  {
    label: 'Valores Recebidos',
    columns: [
      { key: 'servicoDespachante', label: 'Serviço Despachante', currency: true },
      { key: 'ipvaRecebido', label: 'IPVA', currency: true },
      { key: 'outrosRecebidos', label: 'Outros', currency: true },
      { key: 'totalRecebido', label: 'Total', currency: true },
    ],
  },
  {
    label: '',
    columns: [{ key: 'spacer', label: '' }],
  },
  {
    label: 'Resumo',
    columns: [
      { key: 'valorCaixa', label: 'Valor em Caixa', currency: true },
      { key: 'valoresIpva', label: 'Valores IPVA', currency: true },
      { key: 'valorEvoraDespachante', label: 'Valores Evora Despachante', currency: true },
      { key: 'spacer', label: '' },
      { key: 'codigoClienteResumo', label: 'Código Cliente', highlighted: true },
      { key: 'nfPrestacaoServico', label: 'NF Prestação de Serviço', currency: true, highlighted: true },
    ],
  },
  {
    label: 'Ações',
    columns: [{ key: 'actions', label: 'Ações' }],
  },
];

const DEPARTMENT_COLUMN: Column = { key: 'departamento', label: 'Departamento' };

const CALCULATED_COLUMN_KEYS = new Set<keyof ControleRecebimentoRow>([
  'codigoClienteResumo',
  'totalPagar',
  'totalRecebido',
  'valorCaixa',
  'valoresIpva',
  'valorEvoraDespachante',
  'nfPrestacaoServico',
]);

function isEditableColumn(column: Column): column is Column & { key: keyof ControleRecebimentoRow } {
  return column.key !== 'spacer'
    && column.key !== 'actions'
    && column.key !== 'departamento'
    && !CALCULATED_COLUMN_KEYS.has(column.key);
}

const EDITABLE_COLUMNS = COLUMN_GROUPS.flatMap(group => group.columns).filter(isEditableColumn);

function getColumnGroups(category: DespachanteCategory) {
  if (category !== 'usados') return COLUMN_GROUPS;

  const labels: Partial<Record<Column['key'], string>> = {
    placaEspecial: 'Taxas R$',
    ipvaPagar: 'Regulariz. Motor (REG.MOTOR) R$',
    dpvat: 'Lacração R$',
    taxas: 'Multas (Dupla/ MULTAS) R$',
    ipvaRecebido: 'Multas',
    valoresIpva: 'Valores Multa',
  };

  return COLUMN_GROUPS.map(group => ({
    ...group,
    columns: group.columns.map(column => ({
      ...column,
      label: labels[column.key] ?? column.label,
    })),
  }));
}

function isUsedPayableColumn(key: Column['key']): boolean {
  return key === 'placaEspecial'
    || key === 'ipvaPagar'
    || key === 'dpvat'
    || key === 'taxas'
    || key === 'honorarios'
    || key === 'totalPagar';
}

function columnWidthClass(key: Column['key'], category: DespachanteCategory): string {
  if (key === 'actions') return 'w-[150px] min-w-[150px]';
  if (key === 'departamento') return 'w-[160px] min-w-[160px]';
  if (category === 'usados' && isUsedPayableColumn(key)) {
    return 'w-[136px] min-w-[136px] max-w-[136px]';
  }
  if (key === 'servicoDespachante') return 'w-[288px] min-w-[288px] max-w-[288px]';
  if (
    key === 'ipvaRecebido'
    || key === 'outrosRecebidos'
    || key === 'totalRecebido'
    || key === 'valorCaixa'
    || key === 'valoresIpva'
    || key === 'valorEvoraDespachante'
  ) {
    return 'w-[120px] min-w-[120px] max-w-[120px]';
  }
  return '';
}

function cellValue(row: ControleRecebimentoRow, column: Column): string {
  if (column.key === 'spacer' || column.key === 'actions' || column.key === 'departamento') return '';
  const value = row[column.key];
  if (value === null || value === '') return '';
  if (column.currency && typeof value === 'number') return formatBRL(value);
  return String(value);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => {
    const replacements: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return replacements[character] ?? character;
  });
}

function columnTotal(rows: ControleRecebimentoRow[], column: Column): number | null {
  if (!column.currency || column.key === 'spacer' || column.key === 'actions' || column.key === 'departamento') return null;
  return rows.reduce((total, row) => {
    const value = row[column.key];
    return total + (typeof value === 'number' && Number.isFinite(value) ? value : 0);
  }, 0);
}

function uniqueSellerNames(names: string[]): string[] {
  const unique = new Map<string, string>();
  names.forEach(name => {
    const trimmed = name.trim();
    const key = normalize(trimmed);
    if (key && !unique.has(key)) unique.set(key, trimmed);
  });
  return [...unique.values()].sort((left, right) => left.localeCompare(right, 'pt-BR'));
}

function uniqueClientCodes(codes: Array<string | number | undefined>): string[] {
  const unique = new Set<string>();
  codes.forEach(value => {
    const code = String(value ?? '').trim();
    if (code) unique.add(code);
  });
  return [...unique].sort((left, right) => left.localeCompare(right, 'pt-BR', { numeric: true }));
}

function resolveSellerName(options: string[], seller: string): string {
  return options.find(option => normalize(option) === normalize(seller)) ?? seller;
}

function isSoranaClient(client: string): boolean {
  return normalize(client).includes('sorana');
}

interface ServiceSummaryDepartmentRow {
  departmentId: string | null;
  departmentName: string;
  quantity: number;
  honorarios: number;
  cortesia: number;
  total: number;
}

interface ServiceSummaryRow {
  serviceId: string;
  serviceName: string;
  departments: ServiceSummaryDepartmentRow[];
  quantity: number;
  honorarios: number;
  cortesia: number;
  total: number;
}

function summarizeSelectedServices(
  rows: ControleRecebimentoRow[],
  rowKeys: string[],
  entries: DespachanteReceivingEntries,
  departmentSelections: DespachanteDepartmentSelections,
  departments: DespachanteDepartmentOption[],
  marca: DespachanteMarca,
): ServiceSummaryRow[] {
  const summaries = new Map<string, ServiceSummaryRow>();
  rows.forEach((row, index) => {
    const rowKey = rowKeys[index];
    const selection = entries[rowKey];
    if (selection?.type !== 'service') return;

    const summary = summaries.get(selection.serviceId) ?? {
      serviceId: selection.serviceId,
      serviceName: selection.serviceName,
      departments: [],
      quantity: 0,
      honorarios: 0,
      cortesia: 0,
      total: 0,
    };
    const department = departments.find(option =>
      option.id === departmentSelections[rowKey] && option.brands.includes(marca),
    );
    const departmentId = department?.id ?? null;
    let departmentSummary = summary.departments.find(option => option.departmentId === departmentId);
    if (!departmentSummary) {
      departmentSummary = {
        departmentId,
        departmentName: department?.name ?? 'Sem departamento',
        quantity: 0,
        honorarios: 0,
        cortesia: 0,
        total: 0,
      };
      summary.departments.push(departmentSummary);
    }
    const honorarios = row.honorarios ?? 0;
    const cortesia = (row.totalPagar ?? 0) - honorarios;
    departmentSummary.quantity += 1;
    departmentSummary.honorarios += honorarios;
    departmentSummary.cortesia += cortesia;
    departmentSummary.total = departmentSummary.honorarios + departmentSummary.cortesia;
    summary.quantity += 1;
    summary.honorarios += honorarios;
    summary.cortesia += cortesia;
    summary.total = summary.honorarios + summary.cortesia;
    summaries.set(selection.serviceId, summary);
  });
  return [...summaries.values()];
}

function formatAmountInput(value: number): string {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function parseAmountInput(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const numeric = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(/\./g, '');
  const amount = Number(numeric);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
}

function parseEditedCurrency(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;
  const amount = Number(normalized.replace(/[^\d.-]/g, ''));
  return Number.isFinite(amount) ? amount : undefined;
}

function getEditedRowPreview(
  row: ControleRecebimentoRow,
  draft: Partial<Record<keyof ControleRecebimentoRow, string>>,
  category: DespachanteCategory,
): ControleRecebimentoRow | null {
  const updated = { ...row };
  for (const column of EDITABLE_COLUMNS) {
    if (category === 'novos' && column.key === 'outrosRecebidos') continue;
    const rawValue = draft[column.key] ?? '';
    if (column.currency) {
      const amount = parseEditedCurrency(rawValue);
      if (amount === undefined && column.key !== 'servicoDespachante') return null;
      Object.assign(updated, {
        [column.key]: amount === undefined ? rawValue : amount,
      });
    } else {
      Object.assign(updated, { [column.key]: rawValue });
    }
  }
  if (category === 'novos') updated.outrosRecebidos = 0;
  return recalculateControleRecebimentoRow(updated);
}

function emptyReceiptRow(category: DespachanteCategory): ControleRecebimentoRow {
  return {
    codigoCliente: '',
    cliente: '',
    vendedor: '',
    placa: '',
    chassi: '',
    ficha: '',
    municipioAtual: '',
    placaEspecial: null,
    ipvaPagar: null,
    dpvat: null,
    taxas: null,
    honorarios: null,
    totalPagar: null,
    servicoDespachante: null,
    ipvaRecebido: null,
    outrosRecebidos: category === 'novos' ? 0 : null,
    totalRecebido: null,
    valorCaixa: null,
    valoresIpva: null,
    valorEvoraDespachante: null,
    codigoClienteResumo: '',
    nfPrestacaoServico: null,
  };
}

function addedRowKey(id: string): string {
  return `added:${id}`;
}

interface ServiceValueCellProps {
  label: string;
  selection: DespachanteReceivingSelection | undefined;
  services: DespachanteServiceOption[];
  amountDraft: string | undefined;
  onSelectionChange: (value: string) => void;
  onAmountDraftChange: (value: string) => void;
  onAmountCommit: (value: string) => void;
}

function defaultServiceDepartment(
  service: DespachanteServiceOption,
  departments: DespachanteDepartmentOption[],
  marca: DespachanteMarca,
  isSorana: boolean,
): string | undefined {
  if (service.departmentId) {
    return departments.find(department =>
      department.id === service.departmentId && department.brands.includes(marca),
    )?.id;
  }
  if (service.category === 'usados' && isSorana && normalize(service.name) === 'estoque') {
    return departments.find(department =>
      normalize(department.name) === 'usados' && department.brands.includes(marca),
    )?.id;
  }
  return undefined;
}

function ServiceValueCell({
  label,
  selection,
  services,
  amountDraft,
  onSelectionChange,
  onAmountDraftChange,
  onAmountCommit,
}: ServiceValueCellProps) {
  const selectionValue = selection?.type === 'service' ? `service:${selection.serviceId}` : '';
  const hasManualValue = (selection?.type === 'amount' && selection.amount !== null)
    || Boolean(amountDraft?.trim());
  const hasSelectedService = selection?.type === 'service';
  const selectedServiceIsInactive = selection?.type === 'service'
    && !services.some(service => service.id === selection.serviceId);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <input
        aria-label={`Valor do Serviço Despachante para ${label}`}
        inputMode="decimal"
        disabled={hasSelectedService}
        value={amountDraft ?? (selection?.type === 'amount' && selection.amount !== null
          ? formatAmountInput(selection.amount)
          : '')}
        onChange={event => onAmountDraftChange(event.target.value)}
        onBlur={event => {
          if (selection?.type === 'service' && amountDraft === undefined && !event.currentTarget.value.trim()) return;
          if (!event.currentTarget.value.trim() && selection === undefined && amountDraft === undefined) return;
          onAmountCommit(event.currentTarget.value);
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        placeholder="1.700,00"
        title={hasSelectedService ? 'Remova o serviço selecionado para digitar um valor.' : undefined}
        className="w-28 min-w-28 flex-none rounded border border-slate-300 px-2 py-1 text-right text-xs tabular-nums focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
      />
      <select
        aria-label={`Tipo de Serviço Despachante para ${label}`}
        value={selectionValue}
        disabled={hasManualValue}
        onChange={event => onSelectionChange(event.target.value)}
        title={hasManualValue ? 'Limpe o valor digitado para selecionar um serviço.' : undefined}
        className="w-36 min-w-36 flex-none rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
      >
        <option value="">Selecionar serviço</option>
        {selectedServiceIsInactive && selection?.type === 'service' && (
          <option value={selectionValue}>{selection.serviceName} (fora do cadastro)</option>
        )}
        {services.length > 0 ? (
          services.map(service => (
            <option key={service.id} value={`service:${service.id}`}>{service.name}</option>
          ))
        ) : (
          <option disabled>Nenhum serviço cadastrado</option>
        )}
      </select>
    </div>
  );
}

export function RecebimentoTab({ category, year, month, week, marca }: Props) {
  const [data, setData] = useState<DespachanteWeekData | null>(null);
  const [services, setServices] = useState<DespachanteServiceOption[]>([]);
  const [departments, setDepartments] = useState<DespachanteDepartmentOption[]>([]);
  const [departmentSelections, setDepartmentSelections] = useState<DespachanteDepartmentSelections>({});
  const [registeredVendors, setRegisteredVendors] = useState<DespachanteVendorOption[]>([]);
  const [taxRates, setTaxRates] = useState<DespachanteTaxRate[]>([]);
  const [entries, setEntries] = useState<DespachanteReceivingEntries>({});
  const [vendorSelections, setVendorSelections] = useState<DespachanteVendorSelections>({});
  const [clientCodeSelections, setClientCodeSelections] = useState<DespachanteClientCodeSelections>({});
  const [rowActionData, setRowActionData] = useState<DespachanteReceiptRowActions>({
    hiddenRows: {},
    rowEdits: {},
    addedRows: [],
  });
  const [salesRows, setSalesRows] = useState<VendasResultadoRow[]>([]);
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [pendingDelete, setPendingDelete] = useState<{ rowKey: string; label: string } | null>(null);
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<Record<keyof ControleRecebimentoRow, string>>>({});
  const [savingRowEdit, setSavingRowEdit] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const vendorSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const clientCodeSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const departmentSelectionSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const rowActionSaveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setDepartments([]);
    setDepartmentSelections({});
    setRegisteredVendors([]);
    setTaxRates([]);
    setEntries({});
    setVendorSelections({});
    setClientCodeSelections({});
    setRowActionData({ hiddenRows: {}, rowEdits: {}, addedRows: [] });
    setEditingRowKey(null);
    setEditDraft({});
    setSalesRows([]);
    setAmountDrafts({});
    const savedVendorSelections = getDespachanteVendorSelections(category, year, month, week, marca);
    const savedClientCodeSelections = getDespachanteClientCodeSelections(category, year, month, week, marca);
    const savedDepartmentSelections = getDespachanteDepartmentSelections(category, year, month, week, marca);
    const salesRowsForCategory: Promise<VendasResultadoRow[]> = marca === 'vw'
      ? loadVendasResultadoRows(category, { throwOnError: true })
      : Promise.resolve([]);
    Promise.all([
      getDespachanteWeek(category, year, month, week),
      getDespachanteServices(),
      getDespachanteDepartments(),
      getDespachanteTaxRates(),
      getDespachanteVendors(),
      getDespachanteReceivingEntries(category, year, month, week, marca),
      savedVendorSelections,
      savedClientCodeSelections,
      savedDepartmentSelections,
      getDespachanteReceiptRowActions(category, year, month, week, marca),
      salesRowsForCategory,
    ])
      .then(([weekData, serviceOptions, registeredDepartments, savedTaxRates, registeredSellerOptions, savedEntries, savedVendors, savedClientCodes, savedDepartments, savedRowActions, centralSalesRows]) => {
        if (!cancelled) {
        let updatedEntries = savedEntries;
        let updatedDepartmentSelections = savedDepartments;
        const stockService = category === 'usados'
          ? serviceOptions.find(service => service.category === category && normalize(service.name) === 'estoque')
          : undefined;
        const brandData = weekData?.marcas.find(item => item.marca === marca);
        if (stockService && brandData) {
          getDespachanteReceiptRowKeys(brandData.rows).forEach((rowKey, index) => {
            const rowEdit = savedRowActions.rowEdits[rowKey];
            const importedClient = mapControleRecebimentoRow(brandData.rows[index], category).cliente;
            const client = typeof rowEdit?.cliente === 'string' ? rowEdit.cliente : importedClient;
            if (!isSoranaClient(client)) return;
            let selectedAutomatically = false;
            if (updatedEntries[rowKey] === undefined && !(rowEdit && 'servicoDespachante' in rowEdit)) {
              if (updatedEntries === savedEntries) updatedEntries = { ...savedEntries };
              updatedEntries[rowKey] = {
                type: 'service',
                serviceId: stockService.id,
                serviceName: stockService.name,
              };
              selectedAutomatically = true;
            }
            const selection = updatedEntries[rowKey];
            const defaultDepartment = defaultServiceDepartment(stockService, registeredDepartments, marca, true);
            if (
              defaultDepartment
              && selection?.type === 'service'
              && selection.serviceId === stockService.id
              && !Object.prototype.hasOwnProperty.call(updatedDepartmentSelections, rowKey)
              && (selectedAutomatically || !stockService.departmentId)
            ) {
              if (updatedDepartmentSelections === savedDepartments) {
                updatedDepartmentSelections = { ...savedDepartments };
              }
              updatedDepartmentSelections[rowKey] = defaultDepartment;
            }
          });
        }
          setData(weekData);
          setServices(serviceOptions);
          setDepartments(registeredDepartments);
          setTaxRates(savedTaxRates);
          setRegisteredVendors(registeredSellerOptions);
          setEntries(updatedEntries);
          if (updatedEntries !== savedEntries) persistEntries(updatedEntries);
          setDepartmentSelections(updatedDepartmentSelections);
          if (updatedDepartmentSelections !== savedDepartments) {
            persistDepartmentSelectionData(updatedDepartmentSelections);
          }
          setVendorSelections(savedVendors);
          setClientCodeSelections(savedClientCodes);
          setRowActionData(savedRowActions);
          setSalesRows(centralSalesRows);
        }
      })
      .catch(loadError => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os dados de recebimento.');
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [category, year, month, week, marca]);

  function queueEntriesSave(updated: DespachanteReceivingEntries): Promise<void> {
    const queuedSave = saveQueue.current.then(() =>
      saveDespachanteReceivingEntries(category, year, month, week, marca, updated),
    );
    saveQueue.current = queuedSave.catch(() => undefined);
    return queuedSave;
  }

  function persistEntries(updated: DespachanteReceivingEntries) {
    void queueEntriesSave(updated).catch(saveError => {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar os valores de recebimento.');
    });
  }

  function updateSelection(rowKey: string, selection?: DespachanteReceivingSelection) {
    const updated = { ...entries };
    if (selection) updated[rowKey] = selection;
    else delete updated[rowKey];
    setEntries(updated);
    persistEntries(updated);
  }

  function persistVendorSelectionData(updated: DespachanteVendorSelections) {
    const queuedSave = vendorSaveQueue.current.then(() =>
      saveDespachanteVendorSelections(category, year, month, week, marca, updated),
    );
    vendorSaveQueue.current = queuedSave.catch(saveError => {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o vendedor selecionado.');
    });
  }

  function persistClientCodeSelectionData(updated: DespachanteClientCodeSelections) {
    const queuedSave = clientCodeSaveQueue.current.then(() =>
      saveDespachanteClientCodeSelections(category, year, month, week, marca, updated),
    );
    clientCodeSaveQueue.current = queuedSave.catch(saveError => {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o código do cliente.');
    });
  }

  function persistDepartmentSelectionData(updated: DespachanteDepartmentSelections) {
    const queuedSave = departmentSelectionSaveQueue.current.then(() =>
      saveDespachanteDepartmentSelections(category, year, month, week, marca, updated),
    );
    departmentSelectionSaveQueue.current = queuedSave.catch(saveError => {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o departamento selecionado.');
    });
  }

  function persistRowActionData(updated: DespachanteReceiptRowActions): Promise<void> {
    const queuedSave = rowActionSaveQueue.current.then(() =>
      saveDespachanteReceiptRowActions(category, year, month, week, marca, updated),
    );
    rowActionSaveQueue.current = queuedSave.catch(() => undefined);
    return queuedSave;
  }

  function updateClientCodeSelection(rowKey: string, code?: string) {
    const updated = { ...clientCodeSelections };
    if (code) updated[rowKey] = code;
    else delete updated[rowKey];
    setClientCodeSelections(updated);
    persistClientCodeSelectionData(updated);
  }

  function updateDepartmentSelection(rowKey: string, departmentId?: string, preserveEmpty = false) {
    const updated = { ...departmentSelections };
    if (departmentId) updated[rowKey] = departmentId;
    else if (preserveEmpty) updated[rowKey] = '';
    else delete updated[rowKey];
    setDepartmentSelections(updated);
    persistDepartmentSelectionData(updated);
  }

  function updateVendorSelection(rowKey: string, seller: string) {
    const updated = { ...vendorSelections };
    if (seller) updated[rowKey] = seller;
    else delete updated[rowKey];
    setVendorSelections(updated);
    persistVendorSelectionData(updated);
    if (marca === 'vw') updateClientCodeSelection(rowKey);
    const rowOverride = rowActionData.rowEdits[rowKey];
    if (rowOverride && ('vendedor' in rowOverride || 'codigoCliente' in rowOverride)) {
      const rowEdits = { ...rowActionData.rowEdits };
      const nextOverride = { ...rowOverride };
      delete nextOverride.vendedor;
      delete nextOverride.codigoCliente;
      if (Object.keys(nextOverride).length > 0) rowEdits[rowKey] = nextOverride;
      else delete rowEdits[rowKey];
      const updatedActions = { ...rowActionData, rowEdits };
      setRowActionData(updatedActions);
      persistRowActionData(updatedActions).catch(saveError => {
        toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar as alterações da linha.');
      });
    }
  }

  function clearAmountDraft(rowKey: string) {
    setAmountDrafts(current => {
      const next = { ...current };
      delete next[rowKey];
      return next;
    });
  }

  function startRowEdit(rowKey: string, row: ControleRecebimentoRow) {
    const draft: Partial<Record<keyof ControleRecebimentoRow, string>> = {};
    EDITABLE_COLUMNS.forEach(column => {
      const value = row[column.key];
      draft[column.key] = column.currency && typeof value === 'number'
        ? formatAmountInput(value)
        : String(value ?? '');
    });
    setEditingRowKey(rowKey);
    setEditDraft(draft);
  }

  async function confirmHideRow() {
    if (!pendingDelete) return;
    const updatedActions: DespachanteReceiptRowActions = {
      ...rowActionData,
      hiddenRows: { ...rowActionData.hiddenRows, [pendingDelete.rowKey]: true },
    };
    try {
      await persistRowActionData(updatedActions);
      setRowActionData(updatedActions);
      setPendingDelete(null);
      toast.success('Linha ocultada do Controle de Recebimento.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível excluir a linha.');
    }
  }

  function cancelRowEdit() {
    setEditingRowKey(null);
    setEditDraft({});
  }

  async function saveRowEdit(rowKey: string) {
    const rowEdit: Partial<ControleRecebimentoRow> = {};
    for (const column of EDITABLE_COLUMNS) {
      if (
        column.key === 'servicoDespachante'
        || (category === 'novos' && column.key === 'outrosRecebidos')
      ) continue;
      const rawValue = editDraft[column.key] ?? '';
      if (column.currency) {
        const amount = parseEditedCurrency(rawValue);
        if (amount === undefined) {
          toast.error(`Informe um valor válido em "${column.label}".`);
          return;
        }
        Object.assign(rowEdit, { [column.key]: amount });
      } else {
        Object.assign(rowEdit, { [column.key]: rawValue });
      }
    }

    const rawService = (editDraft.servicoDespachante ?? '').trim();
    const existingSelection = entries[rowKey];
    const matchingService = services.find(service =>
      service.category === category && normalize(service.name) === normalize(rawService),
    );
    const serviceAmount = parseEditedCurrency(rawService);
    const isSorana = category === 'usados' && isSoranaClient(editDraft.cliente ?? '');
    let updatedServiceSelection: DespachanteReceivingSelection | undefined;
    let serviceOverride: string | undefined;

    if (!rawService) {
      updatedServiceSelection = isSorana ? { type: 'none' } : undefined;
    } else if (matchingService) {
      updatedServiceSelection = {
        type: 'service',
        serviceId: matchingService.id,
        serviceName: matchingService.name,
      };
    } else if (serviceAmount !== undefined && serviceAmount !== null) {
      updatedServiceSelection = { type: 'amount', amount: serviceAmount };
    } else if (
      existingSelection?.type === 'service'
      && normalize(existingSelection.serviceName) === normalize(rawService)
    ) {
      updatedServiceSelection = existingSelection;
    } else {
      serviceOverride = rawService;
    }

    if (serviceOverride !== undefined) rowEdit.servicoDespachante = serviceOverride;

    const updatedEntries = { ...entries };
    if (updatedServiceSelection) updatedEntries[rowKey] = updatedServiceSelection;
    else delete updatedEntries[rowKey];
    const updatedDepartmentSelections = { ...departmentSelections };
    if (
      updatedServiceSelection?.type !== 'service'
      || existingSelection?.type !== 'service'
      || updatedServiceSelection.serviceId !== existingSelection.serviceId
    ) {
      delete updatedDepartmentSelections[rowKey];
      if (updatedServiceSelection?.type === 'service' && matchingService) {
        const defaultDepartment = defaultServiceDepartment(matchingService, departments, marca, isSorana);
        if (defaultDepartment) updatedDepartmentSelections[rowKey] = defaultDepartment;
      }
    }

    const updatedActions: DespachanteReceiptRowActions = {
      ...rowActionData,
      rowEdits: { ...rowActionData.rowEdits, [rowKey]: rowEdit },
    };
    setSavingRowEdit(true);
    try {
      await Promise.all([
        persistRowActionData(updatedActions),
        queueEntriesSave(updatedEntries),
      ]);
      setRowActionData(updatedActions);
      setEntries(updatedEntries);
      setDepartmentSelections(updatedDepartmentSelections);
      persistDepartmentSelectionData(updatedDepartmentSelections);
      setEditingRowKey(null);
      setEditDraft({});
      toast.success('Linha salva.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar a linha.');
    } finally {
      setSavingRowEdit(false);
    }
  }

  async function addRowBelow(afterRowKey: string) {
    const newRow: DespachanteReceiptAddedRow = {
      id: crypto.randomUUID(),
      afterRowKey,
      values: {},
    };
    const updatedActions = {
      ...rowActionData,
      addedRows: [newRow, ...(rowActionData.addedRows ?? [])],
    };
    try {
      await persistRowActionData(updatedActions);
      setRowActionData(updatedActions);
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível adicionar a linha.');
    }
  }

  async function copyRowAbove(
    targetRowKey: string,
    sourceRowKey: string,
    sourceRow: ControleRecebimentoRow,
  ) {
    let sourceValues = sourceRow;
    let sourceSelection = entries[sourceRowKey];
    const sourceAmountDraft = amountDrafts[sourceRowKey];
    if (sourceAmountDraft !== undefined) {
      const amount = parseAmountInput(sourceAmountDraft);
      if (amount === undefined) {
        toast.error('Informe um valor válido, por exemplo 1.700,00.');
        return;
      }
      sourceValues = { ...sourceRow, servicoDespachante: amount };
      sourceSelection = { type: 'amount', amount };
    } else if (sourceSelection === undefined) {
      const sourceServiceValue = sourceRow.servicoDespachante;
      if (typeof sourceServiceValue === 'number' && Number.isFinite(sourceServiceValue)) {
        sourceSelection = { type: 'amount', amount: sourceServiceValue };
      } else if (typeof sourceServiceValue === 'string' && sourceServiceValue.trim()) {
        const amount = parseAmountInput(sourceServiceValue);
        const service = services.find(item =>
          item.category === category && normalize(item.name) === normalize(sourceServiceValue),
        );
        if (amount !== undefined && amount !== null) {
          sourceSelection = { type: 'amount', amount };
        } else if (service) {
          sourceSelection = {
            type: 'service',
            serviceId: service.id,
            serviceName: service.name,
          };
        }
      }
    }

    const targetId = targetRowKey.slice('added:'.length);
    const hasSourceSelection = sourceSelection !== undefined;
    const rowEdits = { ...rowActionData.rowEdits };
    const targetOverrides = { ...rowEdits[targetRowKey] };
    delete targetOverrides.vendedor;
    delete targetOverrides.codigoCliente;
    if (hasSourceSelection) {
      delete targetOverrides.servicoDespachante;
    } else if (
      sourceValues.servicoDespachante === null
      || sourceValues.servicoDespachante === undefined
      || sourceValues.servicoDespachante === ''
    ) {
      delete targetOverrides.servicoDespachante;
    } else {
      targetOverrides.servicoDespachante = sourceValues.servicoDespachante;
    }
    if (Object.keys(targetOverrides).length > 0) rowEdits[targetRowKey] = targetOverrides;
    else delete rowEdits[targetRowKey];

    const updatedActions: DespachanteReceiptRowActions = {
      ...rowActionData,
      rowEdits,
      addedRows: (rowActionData.addedRows ?? []).map(addedRow =>
        addedRow.id === targetId
          ? { ...addedRow, values: { ...sourceValues } }
          : addedRow,
      ),
    };
    try {
      await persistRowActionData(updatedActions);
      setRowActionData(updatedActions);

      const updatedEntries = { ...entries };
      if (sourceSelection) updatedEntries[targetRowKey] = sourceSelection;
      else delete updatedEntries[targetRowKey];
      setEntries(updatedEntries);
      persistEntries(updatedEntries);

      const updatedVendors = { ...vendorSelections };
      if (sourceValues.vendedor) updatedVendors[targetRowKey] = sourceValues.vendedor;
      else delete updatedVendors[targetRowKey];
      setVendorSelections(updatedVendors);
      persistVendorSelectionData(updatedVendors);

      const updatedClientCodes = { ...clientCodeSelections };
      if (sourceValues.codigoCliente) updatedClientCodes[targetRowKey] = sourceValues.codigoCliente;
      else delete updatedClientCodes[targetRowKey];
      setClientCodeSelections(updatedClientCodes);
      persistClientCodeSelectionData(updatedClientCodes);

      const updatedDepartmentSelections = { ...departmentSelections };
      const sourceDepartmentId = departmentSelections[sourceRowKey];
      const sourceDepartment = departments.find(department =>
        department.id === sourceDepartmentId && department.brands.includes(marca),
      );
      if (sourceSelection?.type === 'service' && sourceDepartment) {
        updatedDepartmentSelections[targetRowKey] = sourceDepartment.id;
      } else {
        delete updatedDepartmentSelections[targetRowKey];
      }
      setDepartmentSelections(updatedDepartmentSelections);
      persistDepartmentSelectionData(updatedDepartmentSelections);

      toast.success('Dados da linha superior copiados.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível copiar os dados da linha.');
    }
  }

  const marcaData = data?.marcas.find(item => item.marca === marca);

  if (loading) {
    return <div className="py-16 text-center text-slate-500">Carregando dados de recebimento...</div>;
  }

  if (error) {
    return <div role="alert" className="py-16 text-center text-red-600">{error}</div>;
  }

  if (!marcaData) {
    return (
      <div>
        <div className="mb-2 flex flex-wrap justify-end gap-2">
          <MonthlyExpenseReportActions
            category={category}
            year={year}
            month={month}
            week={week}
            marca={marca}
            currentEntries={entries}
            currentDepartmentSelections={departmentSelections}
            currentRowActions={rowActionData}
          />
        </div>
        <div className="py-16 text-center text-slate-500">
          <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />
          Nenhum dado importado para a Semana {week} ({MARCA_LABEL[marca]}).
        </div>
      </div>
    );
  }

  const titleCategory = category === 'novos' ? 'Novos' : 'Usados';
  const columnGroups = getColumnGroups(category);
  const rowKeys = getDespachanteReceiptRowKeys(marcaData.rows);
  const addedRows = rowActionData.addedRows ?? [];
  const addedRowsByParent = new Map<string, DespachanteReceiptAddedRow[]>();
  addedRows.forEach(addedRow => {
    const siblings = addedRowsByParent.get(addedRow.afterRowKey) ?? [];
    siblings.push(addedRow);
    addedRowsByParent.set(addedRow.afterRowKey, siblings);
  });
  const allRowsWithKeys: Array<{ row: ControleRecebimentoRow; rowKey: string; isAdded: boolean }> = [];
  const renderedAddedRows = new Set<string>();
  const appendAddedRows = (parentKey: string) => {
    (addedRowsByParent.get(parentKey) ?? []).forEach(addedRow => {
      if (renderedAddedRows.has(addedRow.id)) return;
      renderedAddedRows.add(addedRow.id);
      const rowKey = addedRowKey(addedRow.id);
      const baseRow = { ...emptyReceiptRow(category), ...addedRow.values };
      const rowEdit = rowActionData.rowEdits[rowKey];
      const hasRowContent = Object.keys(addedRow.values).length > 0
        || Object.keys(rowEdit ?? {}).length > 0
        || entries[rowKey] !== undefined;
      const composedRow = {
        ...(hasRowContent
          ? applyDespachanteReceivingSelection(baseRow, entries[rowKey], category)
          : baseRow),
        ...rowEdit,
        ...(category === 'novos' ? { outrosRecebidos: 0 } : {}),
      };
      allRowsWithKeys.push({
        row: hasRowContent ? recalculateControleRecebimentoRow(composedRow) : composedRow,
        rowKey,
        isAdded: true,
      });
      appendAddedRows(rowKey);
    });
  };
  marcaData.rows.forEach((sourceRow, index) => {
    const rowKey = rowKeys[index];
    allRowsWithKeys.push({
      row: recalculateControleRecebimentoRow({
        ...applyDespachanteReceivingSelection(
          mapControleRecebimentoRow(sourceRow, category),
          entries[rowKey],
          category,
        ),
        ...rowActionData.rowEdits[rowKey],
        ...(category === 'novos' ? { outrosRecebidos: 0 } : {}),
      }),
      rowKey,
      isAdded: false,
    });
    appendAddedRows(rowKey);
  });
  addedRows.forEach(addedRow => {
    if (renderedAddedRows.has(addedRow.id)) return;
    const rowKey = addedRowKey(addedRow.id);
    appendAddedRows(addedRow.afterRowKey);
    if (renderedAddedRows.has(addedRow.id)) return;
    renderedAddedRows.add(addedRow.id);
    const baseRow = { ...emptyReceiptRow(category), ...addedRow.values };
    const rowEdit = rowActionData.rowEdits[rowKey];
    const hasRowContent = Object.keys(addedRow.values).length > 0
      || Object.keys(rowEdit ?? {}).length > 0
      || entries[rowKey] !== undefined;
    const composedRow = {
      ...(hasRowContent
        ? applyDespachanteReceivingSelection(baseRow, entries[rowKey], category)
        : baseRow),
      ...rowEdit,
      ...(category === 'novos' ? { outrosRecebidos: 0 } : {}),
    };
    allRowsWithKeys.push({
      row: hasRowContent ? recalculateControleRecebimentoRow(composedRow) : composedRow,
      rowKey,
      isAdded: true,
    });
    appendAddedRows(rowKey);
  });
  const visibleRowsWithKeys = allRowsWithKeys.filter(item => !rowActionData.hiddenRows[item.rowKey]);
  const visibleRows = visibleRowsWithKeys.map(item => item.row);
  const visibleRowKeys = visibleRowsWithKeys.map(item => item.rowKey);
  const hasVisibleService = visibleRowsWithKeys.some(({ rowKey }) => entries[rowKey]?.type === 'service');
  const tableColumnGroups = hasVisibleService
    ? columnGroups.map(group => ({
      ...group,
      columns: group.columns.flatMap(column =>
        column.key === 'servicoDespachante' ? [column, DEPARTMENT_COLUMN] : [column],
      ),
    }))
    : columnGroups;
  const tableColumnCount = tableColumnGroups.reduce((total, group) => total + group.columns.length, 0);
  const brandDepartments = departments.filter(department => department.brands.includes(marca));
  const categoryServices = services.filter(service => service.category === category);
  const editingItem = editingRowKey === null
    ? undefined
    : visibleRowsWithKeys.find(item => item.rowKey === editingRowKey);
  const editPreview = editingItem ? getEditedRowPreview(editingItem.row, editDraft, category) : null;
  const editingLabel = editDraft.cliente?.trim()
    || editingItem?.row.cliente
    || editingItem?.row.placa
    || 'linha selecionada';
  const brandVendors = registeredVendors
    .filter(vendor => vendor.brands.includes(marca))
    .map(vendor => vendor.name);
  const vendorMatchesByChassis = new Map<string, VendasResultadoRow[]>();
  const centralVwVendors = marca === 'vw'
    ? salesRows.map(sale => typeof sale.vendedor === 'string' ? sale.vendedor : '')
    : [];
  const allBrandVendors = uniqueSellerNames([...centralVwVendors, ...brandVendors]);
  if (marca === 'vw') {
    salesRows.forEach(sale => {
      const chassis = normalize(sale.chassi);
      const seller = typeof sale.vendedor === 'string' ? sale.vendedor.trim() : '';
      if (!chassis || !seller) return;
      const matches = vendorMatchesByChassis.get(chassis) ?? [];
      matches.push(sale);
      vendorMatchesByChassis.set(chassis, matches);
    });
  }
  function getRowValuesForCopy(item: { row: ControleRecebimentoRow; rowKey: string }): ControleRecebimentoRow {
    const rowOverride = rowActionData.rowEdits[item.rowKey];
    const isSorana = category === 'usados' && isSoranaClient(item.row.cliente);
    const vendorMatches = marca === 'vw'
      ? vendorMatchesByChassis.get(normalize(item.row.chassi)) ?? []
      : [];
    const matchedVendors = uniqueSellerNames(
      vendorMatches.map(sale => typeof sale.vendedor === 'string' ? sale.vendedor : ''),
    );
    const savedVendor = vendorSelections[item.rowKey];
    const editedVendor = typeof rowOverride?.vendedor === 'string' ? rowOverride.vendedor : undefined;
    const importedVendor = marca === 'audi' ? item.row.vendedor.trim() : '';
    const uniqueVendor = vendorMatches.length === 1 && typeof vendorMatches[0].vendedor === 'string'
      ? vendorMatches[0].vendedor.trim()
      : '';
    const vendorOptions = marca === 'audi'
      ? uniqueSellerNames([...allBrandVendors, importedVendor, savedVendor ?? '', editedVendor ?? ''])
      : vendorMatches.length > 1
        ? uniqueSellerNames([...matchedVendors, savedVendor ?? '', editedVendor ?? ''])
        : uniqueSellerNames([...allBrandVendors, savedVendor ?? '', editedVendor ?? '']);
    const savedVendorOption = savedVendor
      ? vendorOptions.find(option => normalize(option) === normalize(savedVendor))
      : undefined;
    const selectedVendor = editedVendor !== undefined
      ? editedVendor
      : savedVendorOption ?? savedVendor
        ?? (isSorana ? '' : importedVendor ? resolveSellerName(vendorOptions, importedVendor) : uniqueVendor);
    const clientCodeOptions = marca === 'vw' && selectedVendor
      ? uniqueClientCodes(vendorMatches
          .filter(sale => normalize(sale.vendedor) === normalize(selectedVendor))
          .map(sale => sale.nomeCliente))
      : [];
    const savedClientCode = clientCodeSelections[item.rowKey] ?? '';
    const editedClientCode = typeof rowOverride?.codigoCliente === 'string'
      ? rowOverride.codigoCliente
      : undefined;
    const selectedClientCode = editedClientCode !== undefined
      ? editedClientCode
      : savedClientCode || (clientCodeOptions.length === 1
        ? clientCodeOptions[0]
        : clientCodeOptions.includes(savedClientCode) ? savedClientCode : '');
    return {
      ...item.row,
      vendedor: selectedVendor,
      codigoCliente: selectedClientCode,
      codigoClienteResumo: selectedClientCode,
    };
  }
  function handlePrintNotesReport() {
    const reportRows = visibleRowsWithKeys
      .map(item => getRowValuesForCopy(item))
      .filter(row => typeof row.nfPrestacaoServico === 'number' && row.nfPrestacaoServico > 0);
    const totalNf = reportRows.reduce((total, row) => total + (row.nfPrestacaoServico ?? 0), 0);
    const reportTitle = `Notas a Emitir — ${MARCA_LABEL[marca]} — ${titleCategory} — Semana ${week}`;
    const rowsHtml = reportRows.length > 0
      ? reportRows.map(row => `
          <tr>
            <td>${escapeHtml(row.cliente)}</td>
            <td>${escapeHtml(row.codigoCliente)}</td>
            <td class="amount">${escapeHtml(formatBRL(row.nfPrestacaoServico ?? 0))}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="3" class="empty">Nenhuma nota a emitir nesta semana.</td></tr>';
    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      toast.error('O navegador bloqueou o relatório. Permita pop-ups e tente novamente.');
      return;
    }

    reportWindow.document.write(`<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="UTF-8" />
          <title>${escapeHtml(reportTitle)}</title>
          <style>
            @page { size: A4 portrait; margin: 18mm; }
            body { color: #172033; font-family: Arial, sans-serif; margin: 0; }
            h1 { font-size: 20px; margin: 0 0 6px; }
            p { color: #475569; font-size: 12px; margin: 0 0 20px; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #cbd5e1; font-size: 12px; padding: 9px 10px; }
            th { background: #f1f5f9; text-align: left; }
            .amount { text-align: right; white-space: nowrap; }
            .empty { color: #64748b; text-align: center; }
            tfoot td { background: #f1f5f9; font-weight: 700; }
            @media print { * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
          </style>
        </head>
        <body>
          <h1>${escapeHtml(reportTitle)}</h1>
          <p>Competência: ${String(month).padStart(2, '0')}/${year}</p>
          <table>
            <thead>
              <tr><th>Nome do Cliente</th><th>Código do Cliente</th><th class="amount">NF Prestação de Serviço</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr><td colspan="2">Total NF Prestação de Serviço</td><td class="amount">${escapeHtml(formatBRL(totalNf))}</td></tr>
            </tfoot>
          </table>
        </body>
      </html>`);
    reportWindow.document.close();
    window.setTimeout(() => {
      if (!reportWindow.closed) reportWindow.print();
    }, 350);
  }

  const serviceSummaries = summarizeSelectedServices(
    visibleRows,
    visibleRowKeys,
    entries,
    departmentSelections,
    departments,
    marca,
  );
  const serviceSummaryTotals = serviceSummaries.reduce(
    (totals, summary) => ({
      quantity: totals.quantity + summary.quantity,
      honorarios: totals.honorarios + summary.honorarios,
      cortesia: totals.cortesia + summary.cortesia,
      total: totals.total + summary.total,
    }),
    { quantity: 0, honorarios: 0, cortesia: 0, total: 0 },
  );
  const applicableTaxRate = findDespachanteTaxRate(taxRates, year, month);
  const cashTotal = visibleRows.reduce((total, row) => total + (row.valorCaixa ?? 0), 0);
  const payableFeesTotal = visibleRows.reduce((total, row) => total + (row.honorarios ?? 0), 0);
  const payableTotal = visibleRows.reduce((total, row) => total + (row.totalPagar ?? 0), 0);
  const expensesTotal = payableFeesTotal + serviceSummaryTotals.cortesia;
  const operationTotal = cashTotal + expensesTotal;
  const evoraNetTotal = applicableTaxRate === undefined
    ? null
    : payableTotal - (payableFeesTotal * applicableTaxRate.rate / 100);
  const soranaRevenue = evoraNetTotal === null ? null : operationTotal - evoraNetTotal;
  const invoiceServiceTotal = visibleRows.reduce((total, row) => total + (row.nfPrestacaoServico ?? 0), 0);
  const hasRevenueDifference = soranaRevenue !== null
    && Math.round((soranaRevenue + Number.EPSILON) * 100)
      !== Math.round((invoiceServiceTotal + Number.EPSILON) * 100);

  return (
    <div>
      <div className="mb-2 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={handlePrintNotesReport}
          className="inline-flex items-center gap-2 rounded-md bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800"
        >
          <Printer className="h-4 w-4" />
          Relatório de Emissão de Notas
        </button>
        <MonthlyExpenseReportActions
          category={category}
          year={year}
          month={month}
          week={week}
          marca={marca}
          currentEntries={entries}
          currentDepartmentSelections={departmentSelections}
          currentRowActions={rowActionData}
        />
      </div>
      <div className="overflow-auto max-h-[calc(100dvh-220px)] rounded-lg border border-slate-200 bg-white shadow-sm">
        <table aria-label="Controle de recebimento" className="min-w-[2200px] w-full text-xs border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              <th colSpan={tableColumnCount} className="border-b border-violet-800 bg-violet-700 px-3 py-2 text-center text-sm font-bold text-white">
                Demonstrativo Despachante - Veículos {titleCategory} {MARCA_LABEL[marca]}
              </th>
            </tr>
            <tr>
              {tableColumnGroups.map((group, index) => (
                <th
                  key={`${group.label}-${index}`}
                  colSpan={group.columns.length}
                  className={`${group.label ? 'border border-slate-200 border-b-violet-200 bg-violet-50 text-violet-900' : 'border-0 bg-white'} px-3 py-1.5 text-center text-[10px] font-bold uppercase tracking-wide`}
                >
                  {group.label}
                </th>
              ))}
            </tr>
            <tr>
              {tableColumnGroups.flatMap(group => group.columns).map((column, index) => (
                <th
                  key={`${column.key}-${index}`}
                  className={`${columnWidthClass(column.key, category)} border border-slate-200 px-3 py-2 text-center font-semibold ${
                    column.key === 'valorEvoraDespachante' || (category === 'usados' && isUsedPayableColumn(column.key)) ? 'whitespace-normal' : 'whitespace-nowrap'
                  } ${
                    column.key === 'spacer' ? 'w-4 min-w-4 border-0 bg-white px-0' : column.highlighted ? 'bg-amber-100 text-amber-950' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRowsWithKeys.length === 0 && (
              <tr>
                <td colSpan={tableColumnCount} className="px-4 py-8 text-center text-slate-400">
                  Nenhum registro visível no Controle de Recebimento.
                </td>
              </tr>
            )}
            {visibleRowsWithKeys.map(({ row, rowKey, isAdded }, rowIndex) => {
              const selection = entries[rowKey];
              const label = row.cliente || row.placa || String(rowIndex + 1);
              const rowOverride = rowActionData.rowEdits[rowKey];
              const isSorana = category === 'usados' && isSoranaClient(row.cliente);
              const vendorMatches = marca === 'vw'
                ? vendorMatchesByChassis.get(normalize(row.chassi)) ?? []
                : [];
              const matchedVendors = uniqueSellerNames(
                vendorMatches.map(sale => typeof sale.vendedor === 'string' ? sale.vendedor : ''),
              );
              const savedVendor = vendorSelections[rowKey];
              const editedVendor = typeof rowOverride?.vendedor === 'string' ? rowOverride.vendedor : undefined;
              const importedVendor = marca === 'audi' ? row.vendedor.trim() : '';
              const uniqueVendor = vendorMatches.length === 1 && typeof vendorMatches[0].vendedor === 'string'
                ? vendorMatches[0].vendedor.trim()
                : '';
              const vendorOptions = marca === 'audi'
                ? uniqueSellerNames([...allBrandVendors, importedVendor, savedVendor ?? '', editedVendor ?? ''])
                : vendorMatches.length > 1
                  ? uniqueSellerNames([...matchedVendors, savedVendor ?? '', editedVendor ?? ''])
                  : uniqueSellerNames([...allBrandVendors, savedVendor ?? '', editedVendor ?? '']);
              const savedVendorOption = savedVendor
                ? vendorOptions.find(option => normalize(option) === normalize(savedVendor))
                : undefined;
              const selectedVendor = editedVendor !== undefined
                ? editedVendor
                : savedVendorOption ?? savedVendor
                  ?? (isSorana ? '' : importedVendor ? resolveSellerName(vendorOptions, importedVendor) : uniqueVendor);
              const visibleVendorOptions = vendorOptions;
              const clientCodeOptions = marca === 'vw' && selectedVendor
                ? uniqueClientCodes(vendorMatches
                    .filter(sale => normalize(sale.vendedor) === normalize(selectedVendor))
                    .map(sale => sale.nomeCliente))
                : [];
              const savedClientCode = clientCodeSelections[rowKey] ?? '';
              const editedClientCode = typeof rowOverride?.codigoCliente === 'string'
                ? rowOverride.codigoCliente
                : undefined;
              const selectedClientCode = editedClientCode !== undefined
                ? editedClientCode
                : savedClientCode || (clientCodeOptions.length === 1
                  ? clientCodeOptions[0]
                  : clientCodeOptions.includes(savedClientCode) ? savedClientCode : '');
              const needsVendorSelection = isSorana
                || marca === 'audi'
                || vendorMatches.length !== 1
                || Boolean(savedVendor)
                || editedVendor !== undefined;
              const isAmbiguousVendor = marca === 'vw' && vendorMatches.length > 1;
              const selectService = (value: string) => {
                clearAmountDraft(rowKey);
                if (!value) {
                  updateSelection(rowKey, isSorana ? { type: 'none' } : undefined);
                  updateDepartmentSelection(rowKey);
                } else {
                  const service = services.find(item => `service:${item.id}` === value);
                  if (service) {
                    updateSelection(rowKey, {
                      type: 'service',
                      serviceId: service.id,
                      serviceName: service.name,
                    });
                    if (
                      selection?.type !== 'service'
                      || selection.serviceId !== service.id
                    ) {
                      updateDepartmentSelection(
                        rowKey,
                        defaultServiceDepartment(service, departments, marca, isSorana),
                      );
                    }
                  }
                }
              };
              const commitAmount = (raw: string) => {
                const amount = parseAmountInput(raw);
                if (amount === undefined) {
                  toast.error('Informe um valor válido, por exemplo 1.700,00.');
                  return;
                }
                clearAmountDraft(rowKey);
                updateSelection(rowKey, { type: 'amount', amount });
                updateDepartmentSelection(rowKey);
              };

              return (
                <tr
                  key={rowKey}
                  title={isAmbiguousVendor ? 'Chassi encontrado em mais de uma venda. Confirme o vendedor.' : undefined}
                  className={isAmbiguousVendor
                    ? 'bg-amber-100 hover:bg-amber-200 focus-within:bg-amber-200 transition-colors'
                    : rowIndex % 2 === 0
                      ? 'bg-white hover:bg-violet-200 focus-within:bg-violet-200 transition-colors'
                      : 'bg-slate-50 hover:bg-violet-200 focus-within:bg-violet-200 transition-colors'}
                >
                  {tableColumnGroups.flatMap(group => group.columns).map((column, columnIndex) => (
                    <td
                      key={`${column.key}-${columnIndex}`}
                      className={`${columnWidthClass(column.key, category)} border border-slate-200 px-3 py-1.5 whitespace-nowrap ${
                        column.key === 'spacer' ? 'w-4 min-w-4 border-0 bg-white px-0' : column.highlighted ? 'bg-amber-50' : column.key === 'totalPagar' ? 'bg-violet-50 font-semibold text-violet-900' : 'bg-transparent'
                      } ${column.currency && column.key !== 'servicoDespachante' ? 'text-right tabular-nums' : 'text-left'}`}
                    >
                      {column.key === 'spacer' ? null
                      : column.key === 'actions' ? (
                        <div className="flex items-center gap-1">
                          {isAdded && rowIndex > 0 && (
                            <button
                              type="button"
                              aria-label={`Copiar dados da linha superior para ${label}`}
                              onClick={() => {
                                const source = visibleRowsWithKeys[rowIndex - 1];
                                void copyRowAbove(rowKey, source.rowKey, getRowValuesForCopy(source));
                              }}
                              className="inline-flex items-center gap-1 rounded border border-violet-200 px-2 py-1 text-[11px] text-violet-700 hover:bg-violet-50"
                            >
                              <Copy className="h-3 w-3" /> Copiar acima
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Adicionar linha abaixo de ${label}`}
                            onClick={() => void addRowBelow(rowKey)}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 px-2 py-1 text-[11px] text-emerald-700 hover:bg-emerald-50"
                          >
                            <Plus className="h-3 w-3" /> Adicionar abaixo
                          </button>
                          <button
                            type="button"
                            aria-label={`Editar linha de ${label}`}
                            onClick={() => startRowEdit(rowKey, {
                              ...row,
                              vendedor: selectedVendor,
                              codigoCliente: selectedClientCode,
                              codigoClienteResumo: selectedClientCode,
                            })}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3 w-3" /> Editar
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir linha de ${label}`}
                            onClick={() => setPendingDelete({ rowKey, label })}
                            className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" /> Excluir
                          </button>
                        </div>
                      ) : column.key === 'departamento' ? (
                        selection?.type === 'service' ? (
                          <select
                            aria-label={`Departamento de ${label}`}
                            value={departmentSelections[rowKey] ?? ''}
                            onChange={event => updateDepartmentSelection(rowKey, event.target.value, true)}
                            className="w-full min-w-0 max-w-[136px] rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                          >
                            <option value="">Selecionar departamento</option>
                            {brandDepartments.map(department => (
                              <option key={department.id} value={department.id}>{department.name}</option>
                            ))}
                          </select>
                        ) : null
                      ) : column.key === 'servicoDespachante'
                        && Object.prototype.hasOwnProperty.call(rowOverride ?? {}, 'servicoDespachante') ? (
                        cellValue(row, column)
                      ) : column.key === 'codigoCliente' && editedClientCode !== undefined ? (
                        selectedClientCode
                      ) : column.key === 'servicoDespachante' ? (
                        <ServiceValueCell
                          label={label}
                          selection={selection}
                          services={categoryServices}
                          amountDraft={amountDrafts[rowKey]}
                          onSelectionChange={selectService}
                          onAmountDraftChange={value => {
                            setAmountDrafts(current => ({ ...current, [rowKey]: value }));
                          }}
                          onAmountCommit={commitAmount}
                        />
                      ) : column.key === 'codigoCliente' ? (
                        marca !== 'vw' ? (
                          <input
                            aria-label={`Código Cliente de ${label}`}
                            inputMode="numeric"
                            value={savedClientCode}
                            onChange={event => updateClientCodeSelection(rowKey, event.target.value)}
                            className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                          />
                        ) : clientCodeOptions.length > 1 ? (
                          <select
                            aria-label={`Código Cliente de ${label}`}
                            value={selectedClientCode}
                            onChange={event => updateClientCodeSelection(rowKey, event.target.value)}
                            className="min-w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                          >
                            <option value="">Selecionar código</option>
                            {clientCodeOptions.map(code => <option key={code} value={code}>{code}</option>)}
                          </select>
                        ) : clientCodeOptions.length === 1 ? (
                          <span>{clientCodeOptions[0]}</span>
                        ) : (
                          <input
                            aria-label={`Código Cliente de ${label}`}
                            inputMode="numeric"
                            value={savedClientCode}
                            onChange={event => updateClientCodeSelection(rowKey, event.target.value)}
                            className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                          />
                        )
                      ) : column.key === 'codigoClienteResumo' ? (
                        marca === 'vw' ? selectedClientCode : savedClientCode
                      ) : column.key === 'vendedor' && marca === 'vw' ? (
                        needsVendorSelection ? (
                          <select
                            aria-label={`Vendedor de ${label}`}
                            value={selectedVendor}
                            onChange={event => updateVendorSelection(rowKey, event.target.value)}
                            className={`min-w-36 rounded border bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                              isAmbiguousVendor ? 'border-amber-500' : 'border-slate-300'
                            }`}
                          >
                            <option value="">Selecionar vendedor</option>
                            {visibleVendorOptions.length > 0 ? (
                              visibleVendorOptions.map(seller => <option key={seller} value={seller}>{seller}</option>)
                            ) : (
                              <option disabled>Nenhum vendedor disponível</option>
                            )}
                          </select>
                        ) : selectedVendor
                      ) : column.key === 'vendedor' && marca === 'audi' ? (
                        <select
                          aria-label={`Vendedor de ${label}`}
                          value={selectedVendor}
                          onChange={event => updateVendorSelection(rowKey, event.target.value)}
                          className="min-w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                        >
                          <option value="">Selecionar vendedor</option>
                          {visibleVendorOptions.length > 0 ? (
                            visibleVendorOptions.map(seller => <option key={seller} value={seller}>{seller}</option>)
                          ) : (
                            <option disabled>Nenhum vendedor cadastrado para Audi</option>
                          )}
                        </select>
                      ) : cellValue(row, column)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-violet-300 bg-violet-50 font-bold text-violet-900">
              {tableColumnGroups.flatMap(group => group.columns).map((column, index) => {
                const total = columnTotal(visibleRows, column);
                const keepBlank = category === 'usados' && column.key === 'outrosRecebidos';
                return (
                  <td
                    key={`${column.key}-${index}`}
                    className={`${columnWidthClass(column.key, category)} border border-slate-200 px-3 py-2 ${
                      column.key === 'spacer' ? 'w-4 min-w-4 border-0 bg-white px-0' : column.currency ? 'text-right tabular-nums' : 'text-left'
                    }`}
                  >
                    {keepBlank
                      ? ''
                      : total !== null
                        ? formatBRL(total)
                        : index === 0 ? 'Totais' : ''}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
      {serviceSummaries.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table aria-label="Resumo de serviços de despachante" className="w-full min-w-[760px] text-sm border-collapse">
            <thead>
              <tr className="bg-violet-50 text-violet-900">
                <th className="border border-slate-200 px-4 py-2 text-left font-semibold">Serviço de Despachante</th>
                <th className="border border-slate-200 px-4 py-2 text-left font-semibold">Departamento</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Quantidade</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Honorários</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Despesas</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {serviceSummaries.flatMap(summary => [
                ...summary.departments.map(department => (
                  <tr key={`${summary.serviceId}:${department.departmentId ?? 'unassigned'}`} className="text-slate-700">
                    <td className="border border-slate-200 px-4 py-2">{summary.serviceName}</td>
                    <td className="border border-slate-200 px-4 py-2">{department.departmentName}</td>
                    <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{department.quantity}</td>
                    <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(department.honorarios)}</td>
                    <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(department.cortesia)}</td>
                    <td className="border border-slate-200 px-4 py-2 text-right font-semibold tabular-nums">{formatBRL(department.total)}</td>
                  </tr>
                )),
                <tr key={`${summary.serviceId}:subtotal`} className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-700">
                  <td colSpan={2} className="border border-slate-200 px-4 py-2">Subtotal — {summary.serviceName}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{summary.quantity}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(summary.honorarios)}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(summary.cortesia)}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(summary.total)}</td>
                </tr>,
              ])}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-violet-300 bg-violet-50 font-bold text-violet-900">
                <td colSpan={2} className="border border-slate-200 px-4 py-2">Total Geral</td>
                <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{serviceSummaryTotals.quantity}</td>
                <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(serviceSummaryTotals.honorarios)}</td>
                <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(serviceSummaryTotals.cortesia)}</td>
                <td className="border border-slate-200 px-4 py-2 text-right">{formatBRL(serviceSummaryTotals.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table aria-label="Resumo de Pagamento" className="w-full min-w-[1100px] text-sm border-collapse">
          <thead>
            <tr className="bg-violet-50 text-violet-900">
              <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Valores em Caixa - Cliente</th>
              <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Despesas</th>
              <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Total da Operação</th>
              <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Vlr a Pagar Evora Liquido - Boleto Bancário</th>
              <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Receita Sorana</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-semibold text-slate-800">
              <td className="border border-slate-200 px-4 py-3 text-right tabular-nums">{formatBRL(cashTotal)}</td>
              <td className="border border-slate-200 px-4 py-3 text-right tabular-nums">{formatBRL(expensesTotal)}</td>
              <td className="border border-slate-200 px-4 py-3 text-right tabular-nums">{formatBRL(operationTotal)}</td>
              <td className="border border-slate-200 px-4 py-3 text-right tabular-nums">
                {applicableTaxRate === undefined
                  ? <span className="font-medium text-amber-700">Alíquota não cadastrada</span>
                  : (
                    <>
                      {formatBRL(payableTotal - (payableFeesTotal * applicableTaxRate.rate / 100))}
                      <span className="mt-1 block text-xs font-normal text-slate-500">
                        Alíquota aplicada: {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(applicableTaxRate.rate)}%
                      </span>
                    </>
                  )}
              </td>
              <td className="border border-slate-200 px-4 py-3 text-right tabular-nums">
                {soranaRevenue === null
                  ? <span className="font-medium text-amber-700">Alíquota não cadastrada</span>
                  : formatBRL(soranaRevenue)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {hasRevenueDifference && soranaRevenue !== null && (
        <p role="alert" className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Atenção: a Receita Sorana ({formatBRL(soranaRevenue)}) difere do total das NFs de prestação de serviço ({formatBRL(invoiceServiceTotal)}) em {formatBRL(Math.abs(soranaRevenue - invoiceServiceTotal))}. Confira os lançamentos e a alíquota cadastrada antes de concluir.
        </p>
      )}
      <Dialog
        open={editingRowKey !== null}
        onOpenChange={open => {
          if (!open && !savingRowEdit) cancelRowEdit();
        }}
      >
        {editingItem && (
          <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>Editar linha do Controle de Recebimento</DialogTitle>
              <DialogDescription>
                Altere os dados necessários. Os totais são somente leitura e recalculados automaticamente.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={event => {
                event.preventDefault();
                void saveRowEdit(editingItem.rowKey);
              }}
              className="space-y-5"
            >
              {columnGroups.map(group => {
                const fields = group.columns.filter(
                  (column): column is Column & { key: keyof ControleRecebimentoRow } =>
                    column.key !== 'spacer' && column.key !== 'actions',
                );
                if (fields.length === 0) return null;

                return (
                  <section key={group.label} className="space-y-3">
                    {group.label && <h3 className="border-b border-slate-200 pb-1 text-sm font-semibold text-slate-700">{group.label}</h3>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {fields.map(column => {
                        const editable = !CALCULATED_COLUMN_KEYS.has(column.key)
                          && !(category === 'novos' && column.key === 'outrosRecebidos');
                        const previewValue = editPreview ? editPreview[column.key] : null;
                        const fieldValue = editDraft[column.key] ?? '';

                        return (
                          <label
                            key={column.key}
                            className={`space-y-1 text-xs font-medium text-slate-600 ${
                              column.key === 'servicoDespachante' ? 'sm:col-span-2' : ''
                            }`}
                          >
                            <span>{column.label}</span>
                            {editable ? (
                              <input
                                aria-label={`Editar ${column.label} para ${editingLabel}`}
                                inputMode={column.currency ? 'decimal' : undefined}
                                value={fieldValue}
                                onChange={event => setEditDraft(current => ({
                                  ...current,
                                  [column.key]: event.target.value,
                                }))}
                                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                              />
                            ) : (
                              <input
                                aria-label={`Total calculado ${column.label} para ${editingLabel}`}
                                readOnly
                                value={previewValue === null
                                  ? '—'
                                  : column.currency && typeof previewValue === 'number'
                                    ? formatBRL(previewValue)
                                    : String(previewValue ?? '')}
                                className="w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700"
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              <DialogFooter>
                <button
                  type="button"
                  onClick={cancelRowEdit}
                  disabled={savingRowEdit}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRowEdit}
                  className="rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  {savingRowEdit ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="receipt-delete-confirm-title"
            className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl"
          >
            <h2 id="receipt-delete-confirm-title" className="text-sm font-semibold text-slate-800">
              Ocultar esta linha do Controle de Recebimento?
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {pendingDelete.label}. O arquivo semanal importado será preservado.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded border border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmHideRow()}
                className="rounded bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
