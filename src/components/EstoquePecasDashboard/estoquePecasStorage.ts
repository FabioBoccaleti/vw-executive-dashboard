import { kvGet, kvSet, kvKeys, kvDelete } from '@/lib/kvClient';

export type EstoquePecasMarcaId = 'audi' | 'vw';

/** Dados de uma tabela importada (inventário ou movimentação), por marca e mês. */
export interface ImportedTable {
  marca: EstoquePecasMarcaId;
  /** Mês de referência no formato 'YYYY-MM' */
  month: string;
  /** Data da posição do estoque no formato 'YYYY-MM-DD', quando conhecida */
  positionDate?: string;
  /** Nome do arquivo importado */
  fileName: string;
  /** Timestamp da importação */
  importedAt: number;
  /** Cabeçalho (nomes das colunas) */
  headers: string[];
  /** Linhas de dados (cada linha é um array de células na ordem dos headers) */
  rows: string[][];
}

export interface CompraEstoqueItem {
  codigo: string;
  descricao: string;
  quantidade: number;
  valorCusto: number;
  tipoMovimento?: 'compra' | 'transferencia';
  dataEntrada?: string;
  numeroNota?: string;
  fornecedor?: string;
  valorUnitario?: number;
  valorMercadoria?: number;
  nomeTransacao?: string;
}

export interface CompraEstoqueImport {
  marca: EstoquePecasMarcaId;
  month: string;
  fileName: string;
  importedAt: number;
  items: CompraEstoqueItem[];
  missingCostCount: number;
  costCalculationVersion?: number;
  detailsVersion?: number;
}

/** Alias para a importação de inventário. */
export type InventarioImport = ImportedTable;
/** Alias para a importação de movimentação de itens. */
export type MovimentacaoImport = ImportedTable;

const INVENTARIO_PREFIX = 'estoque_pecas:inventario:';
const MOVIMENTACAO_PREFIX = 'estoque_pecas:movimentacao:';
const COMPRAS_PREFIX = 'estoque_pecas:compras:';

function inventarioKey(marca: EstoquePecasMarcaId, month: string): string {
  return `${INVENTARIO_PREFIX}${marca}:${month}`;
}

function movimentacaoKey(marca: EstoquePecasMarcaId, month: string): string {
  return `${MOVIMENTACAO_PREFIX}${marca}:${month}`;
}

function comprasKey(marca: EstoquePecasMarcaId, month: string): string {
  return `${COMPRAS_PREFIX}${marca}:${month}`;
}

function configKey(marca: EstoquePecasMarcaId, month: string): string {
  return `estoque_pecas:config:${marca}:${month}`;
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function inferStockPositionDate(fileName: string, month: string): string | null {
  const match = fileName.match(/(?:^|[^\d])(\d{1,2})[.-](\d{1,2})(?:[.-](\d{2,4}))?(?!\d)/);
  if (!match) return null;

  const day = Number(match[1]);
  const monthNumber = Number(match[2]);
  const yearText = match[3];
  const year = yearText
    ? Number(yearText.length === 2 ? `20${yearText}` : yearText)
    : Number(month.slice(0, 4));
  const date = new Date(year, monthNumber - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== monthNumber - 1 ||
    date.getDate() !== day ||
    `${year}-${String(monthNumber).padStart(2, '0')}` !== month
  ) return null;

  return formatLocalDate(date);
}

export function defaultStockPositionDate(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  if (!year || !monthNumber) return '';
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() + 1 === monthNumber) return formatLocalDate(now);
  return formatLocalDate(new Date(year, monthNumber, 0));
}

export function getStockPositionDate(inventory: ImportedTable): string {
  return inventory.positionDate
    || inferStockPositionDate(inventory.fileName, inventory.month)
    || defaultStockPositionDate(inventory.month);
}

/** Dias para considerar "parado", salvo por marca e mês. */
export async function getThresholdSalvo(marca: EstoquePecasMarcaId, month: string): Promise<number | null> {
  const cfg = await kvGet<{ threshold: number }>(configKey(marca, month));
  return cfg && Number.isFinite(cfg.threshold) ? cfg.threshold : null;
}

export async function saveThreshold(marca: EstoquePecasMarcaId, month: string, threshold: number): Promise<boolean> {
  return kvSet(configKey(marca, month), { threshold });
}

export async function saveInventario(data: InventarioImport): Promise<boolean> {
  return kvSet(inventarioKey(data.marca, data.month), data);
}

export async function getInventario(
  marca: EstoquePecasMarcaId,
  month: string,
): Promise<InventarioImport | null> {
  return kvGet<InventarioImport>(inventarioKey(marca, month));
}

export async function deleteInventario(marca: EstoquePecasMarcaId, month: string): Promise<boolean> {
  return kvDelete(inventarioKey(marca, month));
}

export async function saveMovimentacao(data: MovimentacaoImport): Promise<boolean> {
  return kvSet(movimentacaoKey(data.marca, data.month), data);
}

export async function getMovimentacao(
  marca: EstoquePecasMarcaId,
  month: string,
): Promise<MovimentacaoImport | null> {
  return kvGet<MovimentacaoImport>(movimentacaoKey(marca, month));
}

export async function deleteMovimentacao(marca: EstoquePecasMarcaId, month: string): Promise<boolean> {
  return kvDelete(movimentacaoKey(marca, month));
}

export async function saveCompras(data: CompraEstoqueImport): Promise<boolean> {
  return kvSet(comprasKey(data.marca, data.month), {
    ...data,
    costCalculationVersion: 2,
    detailsVersion: 1,
  });
}

export function normalizeCompraImport(data: CompraEstoqueImport): CompraEstoqueImport {
  if (data.costCalculationVersion !== undefined && data.costCalculationVersion >= 2) return data;

  return {
    ...data,
    costCalculationVersion: 2,
    items: data.items.map((item) => ({
      ...item,
      valorCusto: item.quantidade === 0
        ? item.valorCusto
        : item.valorCusto / Math.abs(item.quantidade),
    })),
  };
}

export async function getCompras(
  marca: EstoquePecasMarcaId,
  month: string,
): Promise<CompraEstoqueImport | null> {
  const saved = await kvGet<CompraEstoqueImport>(comprasKey(marca, month));
  return saved ? normalizeCompraImport(saved) : null;
}

export async function deleteCompras(marca: EstoquePecasMarcaId, month: string): Promise<boolean> {
  return kvDelete(comprasKey(marca, month));
}

/** Extrai o mês ('YYYY-MM') do fim de uma chave de storage. */
function monthFromKey(key: string): string | null {
  const m = key.match(/(\d{4}-\d{2})$/);
  return m ? m[1] : null;
}

/** Lista os meses ('YYYY-MM') disponíveis por tipo de arquivo, para a marca. */
export async function getAvailableMonths(
  marca: EstoquePecasMarcaId,
): Promise<{ inventario: string[]; movimentacao: string[] }> {
  const [invKeys, movKeys] = await Promise.all([
    kvKeys(`${INVENTARIO_PREFIX}${marca}:*`),
    kvKeys(`${MOVIMENTACAO_PREFIX}${marca}:*`),
  ]);
  const inventario = invKeys.map(monthFromKey).filter((m): m is string => !!m);
  const movimentacao = movKeys.map(monthFromKey).filter((m): m is string => !!m);
  return { inventario, movimentacao };
}

/** Mês mais recente que possui AMBOS os arquivos importados (ou null se não houver). */
export async function getLatestMonthWithBoth(
  marca: EstoquePecasMarcaId,
): Promise<string | null> {
  const { inventario, movimentacao } = await getAvailableMonths(marca);
  const movSet = new Set(movimentacao);
  const both = inventario.filter((m) => movSet.has(m));
  if (both.length === 0) return null;
  both.sort(); // 'YYYY-MM' ordena lexicograficamente
  return both[both.length - 1];
}

/**
 * Decodifica o conteúdo de um arquivo tratando acentuação.
 * Tenta UTF-8 e, se encontrar caractere de substituição (arquivo ANSI),
 * refaz a decodificação como Windows-1252 (latin1 comum em exportações TXT).
 */
export function decodeFileBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1252').decode(bytes);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

/**
 * Faz o parse de um TXT delimitado por ';'.
 * A primeira linha é o cabeçalho. Espaços nas bordas das células são removidos.
 * Colunas vazias geradas por ';' no fim da linha são descartadas.
 */
export function parseInventarioTxt(content: string): { headers: string[]; rows: string[][] } {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  const splitLine = (line: string): string[] => line.split(';').map((c) => c.trim());

  let headers = splitLine(lines[0]);
  while (headers.length > 0 && headers[headers.length - 1] === '') headers.pop();

  const rows = lines.slice(1).map((line) => {
    const cells = splitLine(line);
    const row = headers.map((_, i) => cells[i] ?? '');
    return row;
  });

  return { headers, rows };
}
