import { normalize } from './shared';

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
  servicoDespachante: number | null;
  ipvaRecebido: number | null;
  outrosRecebidos: number | null;
  totalRecebido: number | null;
  valorCaixa: number | null;
  valoresIpva: number | null;
  valorEvoraDespachante: number | null;
  codigoClienteResumo: string;
  nfPrestacaoServico: string;
}

type ImportedRow = Record<string, string | number>;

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
    nfPrestacaoServico: '',
  };
}
