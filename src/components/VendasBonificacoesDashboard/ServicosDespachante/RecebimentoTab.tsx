import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDespachanteClientCodeSelections,
  getDespachanteVendorSelections,
  getDespachanteVendors,
  getDespachanteReceivingEntries,
  getDespachanteServices,
  getDespachanteWeek,
  saveDespachanteReceivingEntries,
  saveDespachanteClientCodeSelections,
  saveDespachanteVendorSelections,
  type DespachanteCategory,
  type DespachanteClientCodeSelections,
  type DespachanteMarca,
  type DespachanteReceivingEntries,
  type DespachanteReceivingSelection,
  type DespachanteServiceOption,
  type DespachanteVendorSelections,
  type DespachanteVendorOption,
  type DespachanteWeekData,
} from './storage';
import { formatBRL, MARCA_LABEL, normalize } from './shared';
import { loadVendasResultadoRows, type VendasResultadoRow } from '../vendasResultadoStorage';
import {
  applyDespachanteReceivingSelection,
  getDespachanteReceiptRowKeys,
  mapControleRecebimentoRow,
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
  key: keyof ControleRecebimentoRow | 'spacer';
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
];

const COLUMN_COUNT = COLUMN_GROUPS.reduce((total, group) => total + group.columns.length, 0);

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
  if (column.key === 'spacer') return '';
  const value = row[column.key];
  if (value === null || value === '') return '';
  if (column.currency && typeof value === 'number') return formatBRL(value);
  return String(value);
}

function columnTotal(rows: ControleRecebimentoRow[], column: Column): number | null {
  if (!column.currency || column.key === 'spacer') return null;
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

interface ServiceSummaryRow {
  serviceId: string;
  serviceName: string;
  honorarios: number;
  cortesia: number;
  total: number;
}

function summarizeSelectedServices(
  rows: ControleRecebimentoRow[],
  rowKeys: string[],
  entries: DespachanteReceivingEntries,
): ServiceSummaryRow[] {
  const summaries = new Map<string, ServiceSummaryRow>();
  rows.forEach((row, index) => {
    const selection = entries[rowKeys[index]];
    if (selection?.type !== 'service') return;

    const summary = summaries.get(selection.serviceId) ?? {
      serviceId: selection.serviceId,
      serviceName: selection.serviceName,
      honorarios: 0,
      cortesia: 0,
      total: 0,
    };
    const honorarios = row.honorarios ?? 0;
    const cortesia = (row.totalPagar ?? 0) - honorarios;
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

interface ServiceValueCellProps {
  label: string;
  selection: DespachanteReceivingSelection | undefined;
  services: DespachanteServiceOption[];
  amountDraft: string | undefined;
  onSelectionChange: (value: string) => void;
  onAmountDraftChange: (value: string) => void;
  onAmountCommit: (value: string) => void;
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
  const [registeredVendors, setRegisteredVendors] = useState<DespachanteVendorOption[]>([]);
  const [entries, setEntries] = useState<DespachanteReceivingEntries>({});
  const [vendorSelections, setVendorSelections] = useState<DespachanteVendorSelections>({});
  const [clientCodeSelections, setClientCodeSelections] = useState<DespachanteClientCodeSelections>({});
  const [salesRows, setSalesRows] = useState<VendasResultadoRow[]>([]);
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const vendorSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const clientCodeSaveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setRegisteredVendors([]);
    setEntries({});
    setVendorSelections({});
    setClientCodeSelections({});
    setSalesRows([]);
    setAmountDrafts({});
    const savedVendorSelections = getDespachanteVendorSelections(category, year, month, week, marca);
    const savedClientCodeSelections = getDespachanteClientCodeSelections(category, year, month, week, marca);
    const salesRowsForCategory: Promise<VendasResultadoRow[]> = marca === 'vw'
      ? loadVendasResultadoRows(category, { throwOnError: true })
      : Promise.resolve([]);
    Promise.all([
      getDespachanteWeek(category, year, month, week),
      getDespachanteServices(),
      getDespachanteVendors(),
      getDespachanteReceivingEntries(category, year, month, week, marca),
      savedVendorSelections,
      savedClientCodeSelections,
      salesRowsForCategory,
    ])
      .then(([weekData, serviceOptions, registeredSellerOptions, savedEntries, savedVendors, savedClientCodes, centralSalesRows]) => {
        if (!cancelled) {
          setData(weekData);
          setServices(serviceOptions);
          setRegisteredVendors(registeredSellerOptions);
          setEntries(savedEntries);
          setVendorSelections(savedVendors);
          setClientCodeSelections(savedClientCodes);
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

  function persistEntries(updated: DespachanteReceivingEntries) {
    const queuedSave = saveQueue.current.then(() =>
      saveDespachanteReceivingEntries(category, year, month, week, marca, updated),
    );
    saveQueue.current = queuedSave.catch(saveError => {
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

  function updateClientCodeSelection(rowKey: string, code?: string) {
    const updated = { ...clientCodeSelections };
    if (code) updated[rowKey] = code;
    else delete updated[rowKey];
    setClientCodeSelections(updated);
    persistClientCodeSelectionData(updated);
  }

  function updateVendorSelection(rowKey: string, seller: string) {
    const updated = { ...vendorSelections };
    if (seller) updated[rowKey] = seller;
    else delete updated[rowKey];
    setVendorSelections(updated);
    persistVendorSelectionData(updated);
    if (marca === 'vw') updateClientCodeSelection(rowKey);
  }

  function clearAmountDraft(rowKey: string) {
    setAmountDrafts(current => {
      const next = { ...current };
      delete next[rowKey];
      return next;
    });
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
      <div className="py-16 text-center text-slate-500">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />
        Nenhum dado importado para a Semana {week} ({MARCA_LABEL[marca]}).
      </div>
    );
  }

  const titleCategory = category === 'novos' ? 'Novos' : 'Usados';
  const columnGroups = getColumnGroups(category);
  const rowKeys = getDespachanteReceiptRowKeys(marcaData.rows);
  const rows = marcaData.rows.map((sourceRow, index) =>
    applyDespachanteReceivingSelection(
      mapControleRecebimentoRow(sourceRow, category),
      entries[rowKeys[index]],
      category,
    ),
  );
  const categoryServices = services.filter(service => service.category === category);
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
  const serviceSummaries = summarizeSelectedServices(rows, rowKeys, entries);
  const serviceSummaryTotals = serviceSummaries.reduce(
    (totals, summary) => ({
      honorarios: totals.honorarios + summary.honorarios,
      cortesia: totals.cortesia + summary.cortesia,
    }),
    { honorarios: 0, cortesia: 0 },
  );

  return (
    <div>
      <div className="overflow-auto max-h-[calc(100vh-360px)] rounded-lg border border-slate-200 bg-white shadow-sm">
        <table aria-label="Controle de recebimento" className="min-w-[2200px] w-full text-xs border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              <th colSpan={COLUMN_COUNT} className="border-b border-violet-800 bg-violet-700 px-3 py-2 text-center text-sm font-bold text-white">
                Demonstrativo Despachante - Veículos {titleCategory} {MARCA_LABEL[marca]}
              </th>
            </tr>
            <tr>
              {columnGroups.map((group, index) => (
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
              {columnGroups.flatMap(group => group.columns).map((column, index) => (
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
            {rows.map((row, rowIndex) => {
              const rowKey = rowKeys[rowIndex];
              const selection = entries[rowKey];
              const label = row.cliente || row.placa || String(rowIndex + 1);
              const vendorMatches = marca === 'vw'
                ? vendorMatchesByChassis.get(normalize(row.chassi)) ?? []
                : [];
              const matchedVendors = uniqueSellerNames(
                vendorMatches.map(sale => typeof sale.vendedor === 'string' ? sale.vendedor : ''),
              );
              const savedVendor = vendorSelections[rowKey];
              const importedVendor = marca === 'audi' ? row.vendedor.trim() : '';
              const uniqueVendor = vendorMatches.length === 1 && typeof vendorMatches[0].vendedor === 'string'
                ? vendorMatches[0].vendedor.trim()
                : '';
              const vendorOptions = marca === 'audi'
                ? uniqueSellerNames([...allBrandVendors, importedVendor])
                : vendorMatches.length > 1 ? matchedVendors : allBrandVendors;
              const savedVendorOption = savedVendor
                ? vendorOptions.find(option => normalize(option) === normalize(savedVendor))
                : undefined;
              const selectedVendor = savedVendorOption
                ?? (importedVendor ? resolveSellerName(vendorOptions, importedVendor) : uniqueVendor);
              const visibleVendorOptions = vendorOptions;
              const clientCodeOptions = marca === 'vw' && selectedVendor
                ? uniqueClientCodes(vendorMatches
                    .filter(sale => normalize(sale.vendedor) === normalize(selectedVendor))
                    .map(sale => sale.nomeCliente))
                : [];
              const savedClientCode = clientCodeSelections[rowKey] ?? '';
              const selectedClientCode = clientCodeOptions.length === 1
                ? clientCodeOptions[0]
                : clientCodeOptions.includes(savedClientCode)
                  ? savedClientCode
                  : clientCodeOptions.length === 0 ? savedClientCode : '';
              const needsVendorSelection = marca === 'audi'
                || vendorMatches.length !== 1
                || Boolean(savedVendor);
              const isAmbiguousVendor = marca === 'vw' && vendorMatches.length > 1;
              const selectService = (value: string) => {
                clearAmountDraft(rowKey);
                if (!value) {
                  updateSelection(rowKey);
                } else {
                  const service = services.find(item => `service:${item.id}` === value);
                  if (service) {
                    updateSelection(rowKey, {
                      type: 'service',
                      serviceId: service.id,
                      serviceName: service.name,
                    });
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
              };

              return (
                <tr
                  key={rowKey}
                  title={isAmbiguousVendor ? 'Chassi encontrado em mais de uma venda. Confirme o vendedor.' : undefined}
                  className={isAmbiguousVendor
                    ? 'bg-amber-100 hover:bg-amber-200'
                    : rowIndex % 2 === 0 ? 'bg-white hover:bg-violet-50/50' : 'bg-slate-50 hover:bg-violet-50/50'}
                >
                  {columnGroups.flatMap(group => group.columns).map((column, columnIndex) => (
                    <td
                      key={`${column.key}-${columnIndex}`}
                      className={`${columnWidthClass(column.key, category)} border border-slate-200 px-3 py-1.5 whitespace-nowrap ${
                        column.key === 'spacer' ? 'w-4 min-w-4 border-0 bg-white px-0' : column.highlighted ? 'bg-amber-50' : column.key === 'totalPagar' ? 'bg-violet-50 font-semibold text-violet-900' : 'bg-transparent'
                      } ${column.currency && column.key !== 'servicoDespachante' ? 'text-right tabular-nums' : 'text-left'}`}
                    >
                      {column.key === 'servicoDespachante' ? (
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
                        ) : savedVendor ?? uniqueVendor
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
              {columnGroups.flatMap(group => group.columns).map((column, index) => {
                const total = columnTotal(rows, column);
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
          <table aria-label="Resumo de serviços de despachante" className="w-full min-w-[560px] text-sm border-collapse">
            <thead>
              <tr className="bg-violet-50 text-violet-900">
                <th className="border border-slate-200 px-4 py-2 text-left font-semibold">Serviço de Despachante</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Honorários</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Cortesia</th>
                <th className="border border-slate-200 px-4 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {serviceSummaries.map(summary => (
                <tr key={summary.serviceId} className="text-slate-700">
                  <td className="border border-slate-200 px-4 py-2">{summary.serviceName}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(summary.honorarios)}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(summary.cortesia)}</td>
                  <td className="border border-slate-200 px-4 py-2 text-right font-semibold tabular-nums">{formatBRL(summary.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-violet-300 bg-violet-50 font-bold text-violet-900">
                <td className="border border-slate-200 px-4 py-2">Total Geral</td>
                <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(serviceSummaryTotals.honorarios)}</td>
                <td className="border border-slate-200 px-4 py-2 text-right tabular-nums">{formatBRL(serviceSummaryTotals.cortesia)}</td>
                <td className="border border-slate-200 px-4 py-2" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
