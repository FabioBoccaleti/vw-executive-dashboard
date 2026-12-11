import { normalize } from './shared';
import type { DespachanteReceivingSelection } from './storage';

export interface ControleRecebimentoRow {
  codigoCliente: string;
  cliente: string;
  vendedor: string;
  placa: string;
  chassi: string;
  ficha: string;
  municipioAtual: string;
  placaEspecial: number | null;
  ipvaPagar: number | null;
  dpvat: number | null;
  taxas: number | null;
  honorarios: number | null;
  totalPagar: number | null;
  servicoDespachante: number | string | null;
  ipvaRecebido: number | null;
  outrosRecebidos: number | null;
  totalRecebido: number | null;
  valorCaixa: number | null;
  valoresIpva: number | null;
  valorEvoraDespachante: number | null;
  codigoClienteResumo: string;
  nfPrestacaoServico: number | null;
}

type ImportedRow = Record<string, string | number>;
const ROW_ID_FIELDS = ['processo', 'ficha', 'chassi', 'placa'];

function findField(row: ImportedRow, aliases: string[]): string | number | undefined {
  const normalizedAliases = new Set(aliases.map(normalize));
  const match = Object.entries(row).find(([header]) => normalizedAliases.has(normalize(header)));
  return match?.[1];
}

function textField(row: ImportedRow, aliases: string[]): string {
  const value = findField(row, aliases);
  return value === undefined ? '' : String(value);
}

function numericField(row: ImportedRow, aliases: string[]): number | null {
  const value = findField(row, aliases);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function getDespachanteReceiptRowKeys(rows: ImportedRow[]): string[] {
  const occurrences = new Map<string, number>();
  return rows.map((row, index) => {
    const identity = ROW_ID_FIELDS
      .map(field => {
        const value = findField(row, [field]);
        return value === undefined || String(value).trim() === '' ? '' : `${field}:${normalize(value)}`;
      })
      .filter(Boolean)
      .join('|');
    const baseKey = identity || `row:${index}`;
    const occurrence = occurrences.get(baseKey) ?? 0;
    occurrences.set(baseKey, occurrence + 1);
    return occurrence === 0 ? baseKey : `${baseKey}|${occurrence}`;
  });
}

export function mapControleRecebimentoRow(row: ImportedRow): ControleRecebimentoRow {
  const placaEspecial = numericField(row, ['placa especial', 'placa especial r$']);
  const ipvaPagar = numericField(row, ['ipva', 'ipva r$']);
  const dpvat = numericField(row, ['dpvat', 'dpvat r$']);
  const taxas = numericField(row, ['taxas', 'taxas r$']);
  const honorarios = numericField(row, ['honorarios/e-crv', 'honorarios', 'honorarios r$']);
  const payableValues = [placaEspecial, ipvaPagar, dpvat, taxas, honorarios];

  return {
    codigoCliente: '',
    cliente: textField(row, ['cliente', 'nome']),
    vendedor: textField(row, ['vendedor']),
    placa: textField(row, ['placa']),
    chassi: textField(row, ['chassi']),
    ficha: textField(row, ['ficha']),
    municipioAtual: textField(row, ['municipio atual', 'atual municipio', 'municipio']),
    placaEspecial,
    ipvaPagar,
    dpvat,
    taxas,
    honorarios,
    totalPagar: payableValues.every(value => value === null)
      ? null
      : payableValues.reduce<number>((total, value) => total + (value ?? 0), 0),
    servicoDespachante: null,
    ipvaRecebido: null,
    outrosRecebidos: null,
    totalRecebido: null,
    valorCaixa: null,
    valoresIpva: null,
    valorEvoraDespachante: null,
    codigoClienteResumo: '',
    nfPrestacaoServico: null,
  };
}

export function applyDespachanteReceivingSelection(
  row: ControleRecebimentoRow,
  selection: DespachanteReceivingSelection | undefined,
): ControleRecebimentoRow {
  const manualAmount = selection?.type === 'amount' ? selection.amount : null;
  const hasManualAmount = manualAmount !== null;
  const isServiceSelected = selection?.type === 'service';
  const ipvaRecebido = isServiceSelected ? 0 : hasManualAmount ? row.ipvaPagar : null;
  const payableOtherValues = [row.placaEspecial, row.dpvat];
  const outrosRecebidos = isServiceSelected
    ? 0
    : hasManualAmount && payableOtherValues.some(value => value !== null)
      ? payableOtherValues.reduce<number>((total, value) => total + (value ?? 0), 0)
      : null;
  const receivedValues = [manualAmount, ipvaRecebido, outrosRecebidos]
    .filter((value): value is number => value !== null);
  const totalRecebido = receivedValues.length > 0
    ? receivedValues.reduce((total, value) => total + value, 0)
    : null;
  const servicoDespachante = isServiceSelected ? selection.serviceName : manualAmount;
  const valoresIpva = ipvaRecebido;
  const isNumericServiceAmount = typeof servicoDespachante === 'number'
    && Number.isFinite(servicoDespachante);
  const valorEvoraDespachante = (isNumericServiceAmount ? row.totalPagar ?? 0 : 0)
    - (valoresIpva ?? 0)
    - (isNumericServiceAmount ? row.honorarios ?? 0 : 0);
  const nfPrestacaoServico = (totalRecebido ?? 0)
    - (valoresIpva ?? 0)
    - valorEvoraDespachante;

  return {
    ...row,
    servicoDespachante,
    ipvaRecebido,
    outrosRecebidos,
    totalRecebido,
    valorCaixa: totalRecebido,
    valoresIpva,
    valorEvoraDespachante,
    nfPrestacaoServico,
  };
}
