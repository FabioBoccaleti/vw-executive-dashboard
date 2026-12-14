import * as XLSX from 'xlsx';
import type {
  DespachanteCategory,
  DespachanteMarca,
  DespachanteMarcaData,
  DespachanteWeekData,
} from './storage';
import { TEXT_LABELS, normalize, parseMoney } from './shared';

interface Vencimento {
  day: number;
  month: number;
  year: number;
  formatted: string;
}

interface ParsedTable {
  titulo: string;
  vencimento: Vencimento;
  headers: string[];
  numericHeaders: string[];
  rows: Array<Record<string, string | number>>;
}

function detectMarca(sheetName: string): DespachanteMarca {
  return normalize(sheetName).includes('audi') ? 'audi' : 'vw';
}

function extractVencimento(title: string): Vencimento | null {
  const match = title.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1 || date.getUTCFullYear() !== year) {
    return null;
  }

  return { day, month, year, formatted: `${match[1]}/${match[2]}/${match[3]}` };
}

function isHeaderRow(row: unknown[]): boolean {
  const labels = row.map(normalize);
  return labels.includes('processo') && labels.includes('valortotal');
}

function parseTable(
  raw: unknown[][],
  headerRowIdx: number,
  endRowIdx: number,
): Omit<ParsedTable, 'titulo' | 'vencimento'> {
  const columns = raw[headerRowIdx]
    .map((cell, idx) => ({ idx, label: String(cell ?? '').trim() }))
    .filter(column => column.label !== '')
    .map(column => ({ ...column, numeric: !TEXT_LABELS.has(normalize(column.label)) }));

  const headers = columns.map(column => column.label);
  const numericHeaders = columns.filter(column => column.numeric).map(column => column.label);
  const lojaColumn = columns.find(column => normalize(column.label) === 'loja');
  const rows: Array<Record<string, string | number>> = [];

  for (let i = headerRowIdx + 1; i < endRowIdx; i += 1) {
    const row = raw[i] ?? [];
    const n0 = normalize(row[0]);
    const n1 = normalize(row[1]);
    if (isHeaderRow(row) || n0 === 'processo' || n1 === 'loja') continue;
    if (n0 === 'total' || n0.startsWith('relatorio')) continue;
    const loja = lojaColumn ? String(row[lojaColumn.idx] ?? '').trim() : '';
    if (!loja) continue;

    const record: Record<string, string | number> = {};
    columns.forEach(column => {
      record[column.label] = column.numeric
        ? parseMoney(row[column.idx])
        : String(row[column.idx] ?? '').trim();
    });
    rows.push(record);
  }

  return { headers, numericHeaders, rows };
}

/**
 * Lê as tabelas do Excel (uma aba por marca), selecionando as que correspondem
 * ao mês e à semana escolhidos pela data de vencimento no título.
 */
export function parseDespachanteWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  category: DespachanteCategory,
  year: number,
  month: number,
  week: number,
): DespachanteWeekData {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const marcas: DespachanteMarcaData[] = [];
  let hasDatedTables = false;
  let hasSelectedTable = false;

  for (const sheetName of workbook.SheetNames) {
    const raw = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: '',
      raw: false,
    }) as unknown[][];
    if (raw.length === 0) continue;

    const titleRows = raw
      .map((row, index) => ({
        index,
        title: String(row.find(cell => String(cell ?? '').trim()) ?? '').trim(),
      }))
      .filter(item => /venc/i.test(item.title));
    const datedTitleRows = titleRows.map(item => ({
      ...item,
      vencimento: extractVencimento(item.title),
    }));

    if (titleRows.length > 0) {
      hasDatedTables = true;
      if (datedTitleRows.some(item => !item.vencimento)) {
        throw new Error(`Não foi possível identificar a data de vencimento na aba "${sheetName}".`);
      }

      const selectedTables: ParsedTable[] = [];
      for (let index = 0; index < datedTitleRows.length; index += 1) {
        const tableTitle = datedTitleRows[index];
        const vencimento = tableTitle.vencimento!;
        const tableWeek = Math.ceil(vencimento.day / 7);
        if (vencimento.year !== year || vencimento.month !== month || tableWeek !== week) continue;

        const nextTitleIndex = datedTitleRows[index + 1]?.index ?? raw.length;
        const headerRowIdx = raw.findIndex((row, rowIndex) =>
          rowIndex > tableTitle.index && rowIndex < nextTitleIndex && isHeaderRow(row),
        );
        if (headerRowIdx < 0) {
          throw new Error(`A tabela "${tableTitle.title}" não contém o cabeçalho esperado.`);
        }

        selectedTables.push({
          titulo: tableTitle.title,
          vencimento,
          ...parseTable(raw, headerRowIdx, nextTitleIndex),
        });
      }

      if (selectedTables.length > 0) {
        hasSelectedTable = true;
        const headers = [...new Set(selectedTables.flatMap(table => table.headers))];
        const numericHeaders = [...new Set(selectedTables.flatMap(table => table.numericHeaders))];
        marcas.push({
          marca: detectMarca(sheetName),
          sheetName: sheetName.trim(),
          titulo: selectedTables[0].titulo,
          vencimento: [...new Set(selectedTables.map(table => table.vencimento.formatted))].join(', '),
          headers,
          numericHeaders,
          rows: selectedTables.flatMap(table => table.rows),
        });
      }
      continue;
    }

    const headerRowIdx = raw.findIndex(isHeaderRow);
    if (headerRowIdx < 0) continue;
    const title = String(raw[0]?.find(cell => String(cell ?? '').trim()) ?? '').trim();
    const parsedTable = parseTable(raw, headerRowIdx, raw.length);
    marcas.push({
      marca: detectMarca(sheetName),
      sheetName: sheetName.trim(),
      titulo: title,
      vencimento: null,
      ...parsedTable,
    });
  }

  if (hasDatedTables && !hasSelectedTable) {
    throw new Error(`O arquivo não contém tabelas com vencimento na Semana ${week} de ${String(month).padStart(2, '0')}/${year}.`);
  }

  if (marcas.length === 0) {
    throw new Error('Não foi possível identificar abas válidas (esperado cabeçalho com PROCESSO e VALOR TOTAL).');
  }

  return {
    category,
    year,
    month,
    week,
    fileName,
    importedAt: new Date().toISOString(),
    marcas,
  };
}
