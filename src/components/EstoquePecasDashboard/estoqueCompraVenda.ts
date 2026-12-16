import type { CompraEstoqueItem, EstoquePecasMarcaId, ImportedTable } from './estoquePecasStorage';

export interface ParsedCompraReport {
  items: CompraEstoqueItem[];
  detectedBrands: EstoquePecasMarcaId[];
  missingCostCount: number;
}

export interface CompraVendaItem {
  codigo: string;
  descricao: string;
  linhasNF: number;
  ultimaEntrada: string | null;
  detalhesCompras: CompraEstoqueItem[];
  detalhesTransferencias: CompraEstoqueItem[];
  estoqueAnterior: number;
  valorEstoqueAnterior: number;
  quantidadeComprada: number;
  valorComprado: number;
  quantidadeTransferida: number;
  valorTransferido: number;
  estoqueAtual: number;
  valorEstoqueAtual: number;
  quantidadeVendida: number;
  valorVendido: number;
  quantidadeDivergente: number;
  valorDivergente: number;
}

export interface CompraVendaResult {
  itens: CompraVendaItem[];
  quantidadeVendida: number;
  valorVendido: number;
  quantidadeComprada: number;
  valorComprado: number;
  quantidadeTransferida: number;
  valorTransferido: number;
  quantidadeDivergente: number;
  valorDivergente: number;
}

export function resumirComprasPorFornecedor(movimentos: CompraEstoqueItem[]) {
  const fornecedores = new Map<string | null, { fornecedor: string; quantidade: number; valorCusto: number }>();
  for (const movimento of movimentos) {
    const nome = movimento.fornecedor?.trim().replace(/\s+/g, ' ');
    const chave = nome ? nome.toLocaleLowerCase('pt-BR') : null;
    const resumo = fornecedores.get(chave) ?? {
      fornecedor: nome || 'Fornecedor não informado',
      quantidade: 0,
      valorCusto: 0,
    };
    resumo.quantidade += movimento.quantidade;
    resumo.valorCusto += movimento.valorCusto;
    fornecedores.set(chave, resumo);
  }
  const itens = [...fornecedores.values()].sort((a, b) =>
    b.valorCusto - a.valorCusto || a.fornecedor.localeCompare(b.fornecedor, 'pt-BR'),
  );
  const total = itens.reduce((soma, item) => ({
    quantidade: soma.quantidade + item.quantidade,
    valorCusto: soma.valorCusto + item.valorCusto,
  }), { quantidade: 0, valorCusto: 0 });
  return { itens, total };
}

export const LIMITE_PADRAO_GIRO_BAIXO = 20;

export type SituacaoGiroCompra =
  | 'Sem saída estimada'
  | 'Giro baixo'
  | 'Com giro'
  | 'Verificar diferença';

export interface AnaliseGiroCompra {
  quantidadeDisponivel: number;
  taxaGiro: number;
  situacao: SituacaoGiroCompra;
}

export function analisarGiroCompra(
  item: Pick<
    CompraVendaItem,
    | 'estoqueAnterior'
    | 'quantidadeComprada'
    | 'quantidadeTransferida'
    | 'quantidadeVendida'
    | 'quantidadeDivergente'
    | 'valorDivergente'
  >,
  limitePercentual: number = LIMITE_PADRAO_GIRO_BAIXO,
): AnaliseGiroCompra {
  const quantidadeDisponivel = item.estoqueAnterior + item.quantidadeComprada + item.quantidadeTransferida;
  const taxaGiro = quantidadeDisponivel > 0 ? item.quantidadeVendida / quantidadeDisponivel : 0;
  const temDiferenca = item.quantidadeDivergente < 0 || item.valorDivergente < 0;

  const situacao: SituacaoGiroCompra = temDiferenca
    ? 'Verificar diferença'
    : item.quantidadeVendida === 0
      ? 'Sem saída estimada'
      : taxaGiro * 100 <= limitePercentual
        ? 'Giro baixo'
        : 'Com giro';

  return { quantidadeDisponivel, taxaGiro, situacao };
}

function normalizeHeader(value: string): string {
  return value
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

function findColumn(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const candidate of candidates) {
    const index = normalized.indexOf(normalizeHeader(candidate));
    if (index >= 0) return index;
  }
  return -1;
}

function requiredColumn(headers: string[], candidates: string[], label: string): number {
  const index = findColumn(headers, candidates);
  if (index < 0) throw new Error(`O relatório não contém a coluna ${label}.`);
  return index;
}

function parsePtNumber(raw: string | undefined): number {
  const value = raw?.trim() ?? '';
  if (!value) return 0;
  const normalized = value.replace(/\./g, '').replace(',', '.');
  const number = Number(normalized);
  if (!Number.isFinite(number)) throw new Error(`Valor numérico inválido no relatório: "${value}".`);
  return number;
}

function monthFromDate(raw: string): string {
  const match = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) throw new Error(`Data de entrada inválida no relatório: "${raw}".`);
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error(`Data de entrada inválida no relatório: "${raw}".`);
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

function isoDateFromReportDate(raw: string): string {
  const [day, month, year] = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/)?.slice(1) ?? [];
  if (!day || !month || !year) throw new Error(`Data de entrada inválida no relatório: "${raw}".`);
  return `${year}-${month}-${day}`;
}

function detectBrand(transactionName: string): EstoquePecasMarcaId | null {
  const name = normalizeHeader(transactionName);
  if (name.includes('AUDI')) return 'audi';
  if (name.includes('VOLKSWAGEN') || name.includes('VW')) return 'vw';
  return null;
}

export function parseCompraReport(content: string, month: string): ParsedCompraReport {
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) throw new Error('O arquivo não contém os cabeçalhos do relatório de compras.');

  const splitLine = (line: string) => line.split(';').map((cell) => cell.trim());
  const documentHeaders = splitLine(lines[0]);
  const rawItemHeaders = splitLine(lines[1]);
  const itemHeaders = rawItemHeaders[0] === '' ? rawItemHeaders.slice(1) : rawItemHeaders;
  while (documentHeaders.length > 0 && !documentHeaders[documentHeaders.length - 1]) documentHeaders.pop();
  while (itemHeaders.length > 0 && !itemHeaders[itemHeaders.length - 1]) itemHeaders.pop();

  const dateIndex = requiredColumn(documentHeaders, ['DTA_ENTRADA_SAIDA'], 'DTA_ENTRADA_SAIDA');
  const transactionNameIndex = requiredColumn(documentHeaders, ['NOME_TIPO_TRANSACAO'], 'NOME_TIPO_TRANSACAO');
  const transactionCodeIndex = requiredColumn(documentHeaders, ['TIPO_TRANSACAO'], 'TIPO_TRANSACAO');
  const invoiceIndex = findColumn(documentHeaders, ['NUMERO_NOTA_FISCAL']);
  const supplierIndex = findColumn(documentHeaders, ['NOME_CLIENTE']);
  const itemTypeIndex = requiredColumn(itemHeaders, ['TIPO'], 'TIPO');
  const codeIndex = requiredColumn(itemHeaders, ['CODIGO'], 'CODIGO');
  const descriptionIndex = requiredColumn(itemHeaders, ['DESCRICAO'], 'DESCRICAO');
  const quantityIndex = requiredColumn(itemHeaders, ['QTDE'], 'QTDE');
  const costIndex = requiredColumn(itemHeaders, ['CUSTO_MEDIO'], 'CUSTO_MEDIO');
  const directionIndex = requiredColumn(itemHeaders, ['TIPO_E_S'], 'TIPO_E_S');
  const unitValueIndex = findColumn(itemHeaders, ['VAL_UNITARIO']);
  const merchandiseValueIndex = findColumn(itemHeaders, ['VAL_TOTAL']);

  const detectedBrands = new Set<EstoquePecasMarcaId>();
  const items: CompraEstoqueItem[] = [];
  let currentDocument: string[] | null = null;
  let missingCostCount = 0;

  for (const line of lines.slice(2)) {
    const fields = splitLine(line);
    if (/^\d+$/.test(fields[0] ?? '')) {
      currentDocument = fields;
      continue;
    }

    if (!currentDocument || fields[0] !== '' || !fields[itemTypeIndex + 1]) continue;

    const itemFields = fields.slice(1);
    if (itemFields[itemTypeIndex] !== 'P') continue;

    const transactionName = currentDocument[transactionNameIndex] ?? '';
    const normalizedName = normalizeHeader(transactionName);
    const transactionCode = (currentDocument[transactionCodeIndex] ?? '').toUpperCase();
    const isTransfer = transactionCode === 'P18'
      || normalizedName.includes('TRANSFER')
      || normalizedName.includes('TRPECASENTRE');
    const isPurchase = !isTransfer && normalizedName.includes('COMPRA');
    if (!isPurchase && !isTransfer) continue;

    if (isPurchase) {
      const brand = detectBrand(transactionName);
      if (brand) detectedBrands.add(brand);
    }

    if (monthFromDate(currentDocument[dateIndex] ?? '') !== month) continue;

    const codigo = itemFields[codeIndex] ?? '';
    if (!codigo) throw new Error('O relatório contém um item de compra sem código.');

    const direction = (itemFields[directionIndex] ?? '').toUpperCase();
    if (direction !== 'E' && direction !== 'S') {
      throw new Error(`Tipo de entrada/saída inválido para o item ${codigo}: "${direction}".`);
    }

    const quantity = parsePtNumber(itemFields[quantityIndex]);
    const sign = direction === 'E' ? 1 : -1;
    const rawCost = itemFields[costIndex] ?? '';
    if (!rawCost.trim()) missingCostCount += 1;
    const lineCost = parsePtNumber(rawCost);
    const rawUnitValue = unitValueIndex < 0 ? '' : itemFields[unitValueIndex] ?? '';
    const rawMerchandiseValue = merchandiseValueIndex < 0 ? '' : itemFields[merchandiseValueIndex] ?? '';

    items.push({
      codigo,
      descricao: itemFields[descriptionIndex] ?? '',
      quantidade: sign * quantity,
      valorCusto: sign * lineCost,
      tipoMovimento: isTransfer ? 'transferencia' : 'compra',
      dataEntrada: isoDateFromReportDate(currentDocument[dateIndex] ?? ''),
      numeroNota: invoiceIndex < 0 ? '' : currentDocument[invoiceIndex] ?? '',
      fornecedor: supplierIndex < 0 ? '' : currentDocument[supplierIndex] ?? '',
      valorUnitario: sign * parsePtNumber(rawUnitValue),
      valorMercadoria: sign * parsePtNumber(rawMerchandiseValue),
      nomeTransacao: transactionName,
    });
  }

  if (detectedBrands.size > 1) {
    throw new Error('O relatório contém compras de mais de uma marca. Importe um arquivo por marca.');
  }
  if (items.length === 0) {
    throw new Error(`Nenhuma compra de peças encontrada para ${month}. Confira o mês selecionado e o relatório.`);
  }

  return { items, detectedBrands: [...detectedBrands], missingCostCount };
}

export function normalizeItemCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

interface InventoryTotals {
  codigo: string;
  descricao: string;
  quantidade: number;
  valor: number;
}

interface MovementTotals {
  codigo: string;
  descricao: string;
  quantidade: number;
  valorCusto: number;
  detalhes: CompraEstoqueItem[];
}

function inventoryByCode(inventory: ImportedTable): Map<string, InventoryTotals> {
  const codeIndex = requiredColumn(
    inventory.headers,
    ['CODIGO EDITADO ITEM', 'CODIGO'],
    'CÓDIGO EDITADO ÍTEM',
  );
  const descriptionIndex = findColumn(inventory.headers, ['DESCRICAO DA PECA', 'DESCRICAO']);
  const quantityIndex = requiredColumn(inventory.headers, ['QUANTIDADE'], 'QUANTIDADE');
  const valueIndex = requiredColumn(inventory.headers, ['VL.TOTAL', 'VALOR TOTAL'], 'VL.TOTAL');
  const result = new Map<string, InventoryTotals>();

  for (const row of inventory.rows) {
    const codigo = (row[codeIndex] ?? '').trim();
    const key = normalizeItemCode(codigo);
    if (!key) continue;
    const item = result.get(key) ?? {
      codigo,
      descricao: descriptionIndex < 0 ? '' : (row[descriptionIndex] ?? '').trim(),
      quantidade: 0,
      valor: 0,
    };
    item.quantidade += parsePtNumber(row[quantityIndex]);
    item.valor += parsePtNumber(row[valueIndex]);
    if (!item.descricao && descriptionIndex >= 0) item.descricao = (row[descriptionIndex] ?? '').trim();
    result.set(key, item);
  }
  return result;
}

export function buildCompraVenda(
  estoqueAnterior: ImportedTable,
  estoqueAtual: ImportedTable,
  compras: CompraEstoqueItem[],
  period?: { startDate: string; endDate: string },
): CompraVendaResult {
  const anterior = inventoryByCode(estoqueAnterior);
  const atual = inventoryByCode(estoqueAtual);
  const comprasPorCodigo = new Map<string, MovementTotals>();
  const transferenciasPorCodigo = new Map<string, MovementTotals>();

  for (const compra of compras) {
    const key = normalizeItemCode(compra.codigo);
    if (!key) continue;
    if (period && compra.dataEntrada) {
      if (compra.dataEntrada < period.startDate || compra.dataEntrada > period.endDate) continue;
    }
    const movimentos = compra.tipoMovimento === 'transferencia' ? transferenciasPorCodigo : comprasPorCodigo;
    const item = movimentos.get(key) ?? {
      codigo: compra.codigo,
      descricao: compra.descricao,
      quantidade: 0,
      valorCusto: 0,
      detalhes: [],
    };
    item.quantidade += compra.quantidade;
    item.valorCusto += compra.valorCusto;
    item.detalhes.push(compra);
    if (!item.descricao) item.descricao = compra.descricao;
    movimentos.set(key, item);
  }

  const codes = new Set([
    ...anterior.keys(),
    ...atual.keys(),
    ...comprasPorCodigo.keys(),
    ...transferenciasPorCodigo.keys(),
  ]);
  const itens = [...codes].map((key): CompraVendaItem => {
    const antes = anterior.get(key);
    const agora = atual.get(key);
    const compra = comprasPorCodigo.get(key);
    const transferencia = transferenciasPorCodigo.get(key);
    const quantidadeVendidaBruta = (antes?.quantidade ?? 0)
      + (compra?.quantidade ?? 0)
      + (transferencia?.quantidade ?? 0)
      - (agora?.quantidade ?? 0);
    const valorVendidoBruto = (antes?.valor ?? 0)
      + (compra?.valorCusto ?? 0)
      + (transferencia?.valorCusto ?? 0)
      - (agora?.valor ?? 0);

    return {
      codigo: agora?.codigo ?? antes?.codigo ?? compra?.codigo ?? '',
      descricao: agora?.descricao || antes?.descricao || compra?.descricao || '',
      linhasNF: compra?.detalhes.length ?? 0,
      ultimaEntrada: compra?.detalhes.reduce<string | null>(
        (latest, item) => item.dataEntrada && (!latest || item.dataEntrada > latest) ? item.dataEntrada : latest,
        null,
      ) ?? null,
      detalhesCompras: compra?.detalhes ?? [],
      detalhesTransferencias: transferencia?.detalhes ?? [],
      estoqueAnterior: antes?.quantidade ?? 0,
      valorEstoqueAnterior: antes?.valor ?? 0,
      quantidadeComprada: compra?.quantidade ?? 0,
      valorComprado: compra?.valorCusto ?? 0,
      quantidadeTransferida: transferencia?.quantidade ?? 0,
      valorTransferido: transferencia?.valorCusto ?? 0,
      estoqueAtual: agora?.quantidade ?? 0,
      valorEstoqueAtual: agora?.valor ?? 0,
      quantidadeVendida: Math.max(0, quantidadeVendidaBruta),
      valorVendido: Math.max(0, valorVendidoBruto),
      quantidadeDivergente: Math.min(0, quantidadeVendidaBruta),
      valorDivergente: Math.min(0, valorVendidoBruto),
    };
  }).sort((a, b) => b.valorComprado - a.valorComprado || a.codigo.localeCompare(b.codigo));

  return {
    itens,
    quantidadeVendida: itens.reduce((total, item) => total + item.quantidadeVendida, 0),
    valorVendido: itens.reduce((total, item) => total + item.valorVendido, 0),
    quantidadeComprada: itens.reduce((total, item) => total + item.quantidadeComprada, 0),
    valorComprado: itens.reduce((total, item) => total + item.valorComprado, 0),
    quantidadeTransferida: itens.reduce((total, item) => total + item.quantidadeTransferida, 0),
    valorTransferido: itens.reduce((total, item) => total + item.valorTransferido, 0),
    quantidadeDivergente: itens.reduce((total, item) => total + item.quantidadeDivergente, 0),
    valorDivergente: itens.reduce((total, item) => total + item.valorDivergente, 0),
  };
}
