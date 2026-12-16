import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type { EstoquePecasMarca } from './EstoquePecasDashboard';
import type { CompraEstoqueItem } from './estoquePecasStorage';
import { analisarGiroCompra, resumirComprasPorFornecedor, type CompraVendaResult } from './estoqueCompraVenda';

const HEADER_COLOR = 'FF1F3864';
const LIGHT_FILL = 'FFF1F5F9';
const BORDER_COLOR = 'FFE2E8F0';
const CURRENCY_FORMAT = 'R$ #,##0.00;[Red]-R$ #,##0.00';
const QUANTITY_FORMAT = '#,##0.###';
const DATE_FORMAT = 'dd/mm/yyyy';

interface ExportParams {
  marca: EstoquePecasMarca;
  month: string;
  periodStart: string;
  periodEnd: string;
  result: CompraVendaResult;
  movements: CompraEstoqueItem[];
  limiteGiroPercentual: number;
}

function border(): Partial<ExcelJS.Borders> {
  const side = { style: 'thin' as const, color: { argb: BORDER_COLOR } };
  return { top: side, bottom: side, left: side, right: side };
}

function styleTitle(ws: ExcelJS.Worksheet, title: string, columns: number) {
  ws.mergeCells(1, 1, 1, columns);
  const cell = ws.getCell(1, 1);
  cell.value = title;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_COLOR } };
  cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 12 };
  cell.alignment = { vertical: 'middle' };
  ws.getRow(1).height = 25;

  ws.mergeCells(2, 1, 2, columns);
  ws.getCell(2, 1).value = 'Valores de custo; vendas calculadas pela variação do estoque no período.';
  ws.getCell(2, 1).font = { italic: true, color: { argb: 'FF64748B' }, size: 9 };
}

function styleHeader(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_COLOR } };
    cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = border();
  });
}

function styleDataRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.border = border();
    cell.alignment = { ...cell.alignment, vertical: 'middle' };
  });
}

function styleTotal(row: ExcelJS.Row) {
  row.font = { bold: true };
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_FILL } };
    cell.border = border();
  });
}

function setNumericFormats(row: ExcelJS.Row, currencyColumns: number[], quantityColumns: number[]) {
  for (const column of currencyColumns) {
    row.getCell(column).numFmt = CURRENCY_FORMAT;
    row.getCell(column).alignment = { horizontal: 'right' };
  }
  for (const column of quantityColumns) {
    row.getCell(column).numFmt = QUANTITY_FORMAT;
    row.getCell(column).alignment = { horizontal: 'right' };
  }
}

function addTotals(ws: ExcelJS.Worksheet, currencyColumns: number[], quantityColumns: number[]): ExcelJS.Row {
  const columns = [...currencyColumns, ...quantityColumns];
  const totals = new Map(columns.map(column => [column, 0]));
  for (let rowNumber = 5; rowNumber <= ws.rowCount; rowNumber += 1) {
    const row = ws.getRow(rowNumber);
    for (const column of columns) {
      const value = row.getCell(column).value;
      if (typeof value === 'number') totals.set(column, (totals.get(column) ?? 0) + value);
    }
  }
  const totalRow = ws.addRow(['Total']);
  for (const [column, value] of totals) totalRow.getCell(column).value = value;
  setNumericFormats(totalRow, currencyColumns, quantityColumns);
  styleTotal(totalRow);
  return totalRow;
}

function dateValue(value: string | undefined): Date | string {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function status(item: CompraVendaResult['itens'][number]): string {
  if (item.quantidadeDivergente < 0 || item.valorDivergente < 0) return 'Verificar diferença';
  if (item.quantidadeVendida > 0) return 'Teve saída líquida';
  if (item.quantidadeComprada > 0) return 'Comprado no período';
  return 'Sem saída estimada';
}

function setFilterAndFreeze(ws: ExcelJS.Worksheet, lastRow: number, lastColumn: number) {
  const endColumn = ws.getColumn(lastColumn).letter;
  ws.autoFilter = { from: 'A4', to: `${endColumn}${lastRow}` };
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 4, topLeftCell: 'C5' }];
}

async function download(workbook: ExcelJS.Workbook, fileName: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }), fileName);
}

export async function exportCompraVendaExcel({
  marca,
  month,
  periodStart,
  periodEnd,
  result,
  movements,
  limiteGiroPercentual,
}: ExportParams) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sorana Executive Dashboard';
  workbook.created = new Date();

  buildStockComparisonSheet(
    workbook,
    'Comprado x Estoque',
    `Comprado x Estoque — ${periodStart} a ${periodEnd}`,
    result.itens,
  );
  buildCurrentStockSheet(workbook, result, periodStart, periodEnd);
  buildPurchaseTurnoverSheet(
    workbook,
    result.itens,
    periodStart,
    periodEnd,
    limiteGiroPercentual,
  );
  buildSupplierSummarySheet(workbook, movements, periodStart, periodEnd);
  buildStockComparisonSheet(
    workbook,
    'Diferenças',
    `Itens com diferença — ${periodStart} a ${periodEnd}`,
    result.itens.filter((item) => status(item) === 'Verificar diferença'),
  );
  buildMovementSheet(
    workbook,
    'Compras NFs',
    `Notas fiscais de compras — ${periodStart} a ${periodEnd}`,
    movements.filter((movement) => movement.tipoMovimento !== 'transferencia'),
  );
  buildMovementSheet(
    workbook,
    'Transferências',
    `Notas fiscais de transferências — ${periodStart} a ${periodEnd}`,
    movements.filter((movement) => movement.tipoMovimento === 'transferencia'),
  );

  const safeBrand = marca.name.replace(/[^\w-]+/g, '_');
  await download(workbook, `Estoque_x_Compras_${safeBrand}_${month}.xlsx`);
}

function buildSupplierSummarySheet(
  workbook: ExcelJS.Workbook,
  movements: CompraEstoqueItem[],
  periodStart: string,
  periodEnd: string,
) {
  const { itens, total } = resumirComprasPorFornecedor(movements);
  const ws = workbook.addWorksheet('Resumo por Fornecedor', { properties: { tabColor: { argb: HEADER_COLOR } } });
  ws.columns = [{ width: 45 }, { width: 22 }, { width: 22 }, { width: 20 }];
  styleTitle(ws, `Resumo por Fornecedor — ${periodStart} a ${periodEnd}`, 4);
  ws.getCell(2, 1).value = 'Compras e transferências líquidas a custo; saídas são descontadas. Movimentos sem data são incluídos.';
  ws.getCell(2, 1).alignment = { vertical: 'middle', wrapText: true };
  ws.getRow(2).height = 30;
  ws.addRow([]);
  styleHeader(ws.addRow(['Fornecedor', 'Quantidade líquida', 'Custo líquido', 'Participação']));

  for (const item of itens) {
    const row = ws.addRow([
      item.fornecedor,
      item.quantidade,
      item.valorCusto,
      total.valorCusto !== 0 ? item.valorCusto / total.valorCusto : null,
    ]);
    setNumericFormats(row, [3], [2]);
    row.getCell(4).numFmt = '0.0%';
    styleDataRow(row);
  }
  const lastDataRow = ws.rowCount;
  const totalRow = ws.addRow(['Total', total.quantidade, total.valorCusto, total.valorCusto !== 0 ? 1 : null]);
  setNumericFormats(totalRow, [3], [2]);
  totalRow.getCell(4).numFmt = '0.0%';
  styleTotal(totalRow);
  if (lastDataRow >= 5) ws.autoFilter = { from: 'A4', to: `D${lastDataRow}` };
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, topLeftCell: 'B5' }];
}

function buildStockComparisonSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  items: CompraVendaResult['itens'],
) {
  const ws = workbook.addWorksheet(sheetName, { properties: { tabColor: { argb: HEADER_COLOR } } });
  ws.columns = [
    { width: 20 }, { width: 38 }, { width: 12 }, { width: 14 },
    { width: 15 }, { width: 17 }, { width: 14 }, { width: 15 },
    { width: 16 }, { width: 17 }, { width: 15 }, { width: 17 },
    { width: 15 }, { width: 17 }, { width: 15 }, { width: 17 }, { width: 25 },
  ];

  styleTitle(ws, title, 17);
  ws.addRow([]);
  const header = ws.addRow([
    'Código', 'Descrição', 'Linhas NF', 'Última entrada',
    'Estoque anterior (qtde)', 'Valor anterior',
    'Comprado (qtde)', 'Custo da compra',
    'Transferido (qtde)', 'Custo transferências',
    'Saídas estimadas (qtde)', 'Custo das saídas',
    'Estoque atual (qtde)', 'Valor em estoque',
    'Divergência (qtde)', 'Divergência (valor)', 'Situação',
  ]);
  styleHeader(header);

  for (const item of items) {
    const row = ws.addRow([
      item.codigo,
      item.descricao,
      item.linhasNF,
      dateValue(item.ultimaEntrada ?? undefined),
      item.estoqueAnterior,
      item.valorEstoqueAnterior,
      item.quantidadeComprada,
      item.valorComprado,
      item.quantidadeTransferida,
      item.valorTransferido,
      item.quantidadeVendida,
      item.valorVendido,
      item.estoqueAtual,
      item.valorEstoqueAtual,
      item.quantidadeDivergente,
      item.valorDivergente,
      status(item),
    ]);
    setNumericFormats(row, [6, 8, 10, 12, 14, 16], [3, 5, 7, 9, 11, 13, 15]);
    row.getCell(4).numFmt = DATE_FORMAT;
    styleDataRow(row);
  }

  const lastRow = ws.rowCount;
  if (lastRow >= 5) setFilterAndFreeze(ws, lastRow, 17);
  addTotals(ws, [6, 8, 10, 12, 14, 16], [3, 5, 7, 9, 11, 13, 15]);
}

function buildCurrentStockSheet(
  workbook: ExcelJS.Workbook,
  result: CompraVendaResult,
  periodStart: string,
  periodEnd: string,
) {
  const ws = workbook.addWorksheet('Estoque atual', { properties: { tabColor: { argb: HEADER_COLOR } } });
  ws.columns = [
    { width: 20 }, { width: 38 }, { width: 16 }, { width: 17 },
    { width: 15 }, { width: 17 }, { width: 15 }, { width: 17 },
    { width: 15 }, { width: 17 }, { width: 15 }, { width: 17 },
    { width: 15 }, { width: 17 }, { width: 15 }, { width: 17 },
  ];
  styleTitle(ws, `Posição de estoque — movimentação de ${periodStart} a ${periodEnd}`, 16);
  ws.addRow([]);
  const header = ws.addRow([
    'Código', 'Descrição',
    'Estoque anterior (qtde)', 'Valor estoque anterior',
    'Comprado (qtde)', 'Custo das compras',
    'Transferido (qtde)', 'Custo transferências',
    'Saídas estimadas (qtde)', 'Custo das saídas',
    'Estoque atual (qtde)', 'Valor em estoque',
    'Divergência (qtde)', 'Divergência (valor)',
    'Linhas NF', 'Última entrada',
  ]);
  styleHeader(header);

  for (const item of result.itens) {
    const row = ws.addRow([
      item.codigo,
      item.descricao,
      item.estoqueAnterior,
      item.valorEstoqueAnterior,
      item.quantidadeComprada,
      item.valorComprado,
      item.quantidadeTransferida,
      item.valorTransferido,
      item.quantidadeVendida,
      item.valorVendido,
      item.estoqueAtual,
      item.valorEstoqueAtual,
      item.quantidadeDivergente,
      item.valorDivergente,
      item.linhasNF,
      dateValue(item.ultimaEntrada ?? undefined),
    ]);
    setNumericFormats(row, [4, 6, 8, 10, 12, 14], [3, 5, 7, 9, 11, 13, 15]);
    row.getCell(16).numFmt = DATE_FORMAT;
    styleDataRow(row);
  }

  const lastRow = ws.rowCount;
  if (lastRow >= 5) setFilterAndFreeze(ws, lastRow, 16);
  addTotals(ws, [4, 6, 8, 10, 12, 14], [3, 5, 7, 9, 11, 13, 15]);
}

function buildPurchaseTurnoverSheet(
  workbook: ExcelJS.Workbook,
  items: CompraVendaResult['itens'],
  periodStart: string,
  periodEnd: string,
  limitePercentual: number,
) {
  const ws = workbook.addWorksheet('Giro das Compras', { properties: { tabColor: { argb: HEADER_COLOR } } });
  ws.columns = [
    { width: 20 }, { width: 38 }, { width: 17 }, { width: 14 },
    { width: 17 }, { width: 18 }, { width: 16 }, { width: 17 },
    { width: 13 }, { width: 15 }, { width: 17 }, { width: 25 },
  ];
  styleTitle(ws, `Giro das Compras — ${periodStart} a ${periodEnd}`, 12);
  ws.getCell(2, 1).value = `Giro = saídas estimadas ÷ disponível; giro baixo: até ${limitePercentual}%. Indicador calculado por saldos, não por lote.`;
  ws.getRow(2).height = 30;
  ws.getCell(2, 1).alignment = { vertical: 'middle', wrapText: true };
  ws.addRow([]);
  const header = ws.addRow([
    'Código', 'Descrição', 'Estoque anterior (qtde)', 'Comprado (qtde)',
    'Custo das compras', 'Transferido líquido (qtde)', 'Disponível (qtde)',
    'Saídas estimadas (qtde)', 'Giro (%)', 'Estoque atual (qtde)',
    'Valor em estoque', 'Situação',
  ]);
  styleHeader(header);

  for (const item of items.filter((entry) => entry.quantidadeComprada > 0)) {
    const giro = analisarGiroCompra(item, limitePercentual);
    const row = ws.addRow([
      item.codigo,
      item.descricao,
      item.estoqueAnterior,
      item.quantidadeComprada,
      item.valorComprado,
      item.quantidadeTransferida,
      giro.quantidadeDisponivel,
      item.quantidadeVendida,
      giro.taxaGiro,
      item.estoqueAtual,
      item.valorEstoqueAtual,
      giro.situacao,
    ]);
    setNumericFormats(row, [5, 11], [3, 4, 6, 7, 8, 10]);
    row.getCell(9).numFmt = '0.0%';
    row.getCell(9).alignment = { horizontal: 'right' };
    styleDataRow(row);
  }

  const lastRow = ws.rowCount;
  if (lastRow >= 5) setFilterAndFreeze(ws, lastRow, 12);
  const totalRow = addTotals(ws, [5, 11], [3, 4, 6, 7, 8, 10]);
  const available = totalRow.getCell(7).value;
  const exits = totalRow.getCell(8).value;
  totalRow.getCell(9).value = typeof available === 'number' && available > 0 && typeof exits === 'number'
    ? exits / available
    : 0;
  totalRow.getCell(9).numFmt = '0.0%';
  totalRow.getCell(9).alignment = { horizontal: 'right' };
  styleTotal(totalRow);
}

function buildMovementSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  movements: CompraEstoqueItem[],
) {
  const ws = workbook.addWorksheet(sheetName, { properties: { tabColor: { argb: HEADER_COLOR } } });
  ws.columns = [
    { width: 14 }, { width: 14 }, { width: 40 }, { width: 18 }, { width: 38 },
    { width: 32 }, { width: 14 }, { width: 17 }, { width: 18 }, { width: 18 }, { width: 22 },
  ];
  styleTitle(ws, title, 11);
  ws.addRow([]);
  const header = ws.addRow([
    'Entrada', 'NF', 'Fornecedor', 'Movimento', 'Código', 'Operação',
    'Descrição', 'Quantidade', 'Valor unit. NF', 'Valor mercadoria', 'Custo da compra',
  ]);
  styleHeader(header);

  for (const movement of movements) {
    const row = ws.addRow([
      dateValue(movement.dataEntrada),
      movement.numeroNota ?? '',
      movement.fornecedor ?? '',
      movement.tipoMovimento === 'transferencia' ? 'Transferência' : 'Compra',
      movement.codigo,
      movement.nomeTransacao ?? '',
      movement.descricao,
      movement.quantidade,
      movement.valorUnitario ?? 0,
      movement.valorMercadoria ?? 0,
      movement.valorCusto,
    ]);
    row.getCell(1).numFmt = DATE_FORMAT;
    setNumericFormats(row, [9, 10, 11], [8]);
    styleDataRow(row);
  }

  const lastRow = ws.rowCount;
  if (lastRow >= 5) setFilterAndFreeze(ws, lastRow, 11);
  addTotals(ws, [10, 11], [8]);
}
