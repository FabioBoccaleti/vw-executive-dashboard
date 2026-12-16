import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCompraVenda } from '@/components/EstoquePecasDashboard/estoqueCompraVenda';
import { exportCompraVendaExcel } from '@/components/EstoquePecasDashboard/estoqueCompraVendaExport';
import type { EstoquePecasMarca } from '@/components/EstoquePecasDashboard/EstoquePecasDashboard';
import type { CompraEstoqueItem, ImportedTable } from '@/components/EstoquePecasDashboard/estoquePecasStorage';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

const marca: EstoquePecasMarca = {
  id: 'audi',
  name: 'Audi',
  primary: '#bb0a30',
  primaryLight: '#fce8ec',
};

const estoqueAnterior: ImportedTable = {
  marca: 'audi',
  month: '2026-11',
  fileName: 'anterior.txt',
  importedAt: 0,
  headers: ['CÓDIGO EDITADO ÍTEM', 'DESCRIÇÃO DA PEÇA', 'QUANTIDADE', 'VL.TOTAL'],
  rows: [
    ['P1', 'Peça comprada', '10', '1000'],
    ['T1', 'Peça transferida', '10', '1000'],
    ['D1', 'Peça divergente', '3', '300'],
    ['P2', 'Peça com giro baixo', '0', '0'],
  ],
};

const estoqueAtual: ImportedTable = {
  ...estoqueAnterior,
  month: '2026-12',
  fileName: 'atual.txt',
  rows: [
    ['P1', 'Peça comprada', '12', '1200'],
    ['T1', 'Peça transferida', '11', '1100'],
    ['D1', 'Peça divergente', '4', '400'],
    ['P2', 'Peça com giro baixo', '4', '400'],
  ],
};

const movements: CompraEstoqueItem[] = [
  {
    codigo: 'P1',
    descricao: 'Peça comprada',
    quantidade: 2,
    valorCusto: 200,
    tipoMovimento: 'compra',
    dataEntrada: '2026-12-10',
    numeroNota: 'NF-C',
    fornecedor: 'Fornecedor',
    valorUnitario: 100,
    valorMercadoria: 200,
    nomeTransacao: 'COMPRA',
  },
  {
    codigo: 'P2',
    descricao: 'Peça com giro baixo',
    quantidade: 5,
    valorCusto: 500,
    tipoMovimento: 'compra',
    dataEntrada: '2026-12-12',
    numeroNota: 'NF-P2',
    fornecedor: 'Fornecedor',
    valorUnitario: 100,
    valorMercadoria: 500,
    nomeTransacao: 'COMPRA',
  },
  {
    codigo: 'T1',
    descricao: 'Peça transferida',
    quantidade: 1,
    valorCusto: 100,
    tipoMovimento: 'transferencia',
    dataEntrada: '2026-12-11',
    numeroNota: 'NF-T',
    fornecedor: 'Outra loja',
    valorUnitario: 100,
    valorMercadoria: 100,
    nomeTransacao: 'TRANSFERÊNCIA',
  },
];

async function downloadedWorkbook() {
  expect(saveAs).toHaveBeenCalledOnce();
  const [blob] = vi.mocked(saveAs).mock.calls[0];
  if (!(blob instanceof Blob)) throw new Error('Esperado um arquivo Excel');
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error('Arquivo inválido'));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

describe('Excel de movimentação do estoque de peças', () => {
  it('separa notas de compras e transferências e lista somente itens com diferença', async () => {
    const result = buildCompraVenda(estoqueAnterior, estoqueAtual, movements, {
      startDate: '2026-12-01',
      endDate: '2026-12-15',
    });

    await exportCompraVendaExcel({
      marca,
      month: '2026-12',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-15',
      result,
      movements,
      limiteGiroPercentual: 20,
    });

    const workbook = await downloadedWorkbook();
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Comprado x Estoque',
      'Estoque atual',
      'Giro das Compras',
      'Resumo por Fornecedor',
      'Diferenças',
      'Compras NFs',
      'Transferências',
    ]);

    const giro = workbook.getWorksheet('Giro das Compras')!;
    expect(giro.getCell('A5').value).toBe('P2');
    expect(giro.getCell('D5').value).toBe(5);
    expect(giro.getCell('G5').value).toBe(5);
    expect(giro.getCell('H5').value).toBe(1);
    expect(giro.getCell('I5').value).toBe(0.2);
    expect(giro.getCell('I5').numFmt).toBe('0.0%');
    expect(giro.getCell('L5').value).toBe('Giro baixo');
    expect(giro.getCell('A6').value).toBe('P1');
    expect(giro.getCell('L6').value).toBe('Sem saída estimada');
    expect(giro.autoFilter).toBe('A4:L6');

    const fornecedores = workbook.getWorksheet('Resumo por Fornecedor')!;
    expect(fornecedores.getCell('A5').value).toBe('Fornecedor');
    expect(fornecedores.getCell('B5').value).toBe(7);
    expect(fornecedores.getCell('C5').value).toBe(700);
    expect(fornecedores.getCell('D5').value).toBe(0.875);
    expect(fornecedores.getCell('D5').numFmt).toBe('0.0%');
    expect(fornecedores.getCell('A6').value).toBe('Outra loja');
    expect(fornecedores.getCell('C6').value).toBe(100);
    expect(fornecedores.getCell('A7').value).toBe('Total');
    expect(fornecedores.getCell('C7').value).toBe(800);
    expect(fornecedores.autoFilter).toBe('A4:D6');

    const compras = workbook.getWorksheet('Compras NFs')!;
    expect(compras.getCell('B5').value).toBe('NF-C');
    expect(compras.getCell('E5').value).toBe('P1');
    expect(compras.getCell('B6').value).toBe('NF-P2');
    expect(compras.rowCount).toBe(6);

    const transferencias = workbook.getWorksheet('Transferências')!;
    expect(transferencias.getCell('B5').value).toBe('NF-T');
    expect(transferencias.getCell('D5').value).toBe('Transferência');
    expect(transferencias.getCell('E5').value).toBe('T1');
    expect(transferencias.rowCount).toBe(5);

    const diferencas = workbook.getWorksheet('Diferenças')!;
    expect(diferencas.rowCount).toBe(5);
    expect(diferencas.getCell('A5').value).toBe('D1');
    expect(diferencas.getCell('O5').value).toBe(-1);
    expect(diferencas.getCell('P5').value).toBe(-100);
    expect(diferencas.getCell('Q5').value).toBe('Verificar diferença');
  });

  it('deixa a participação vazia quando o custo líquido total é zero', async () => {
    const cancelados = [
      { ...movements[0], fornecedor: 'Compra', valorCusto: 100 },
      { ...movements[2], fornecedor: 'Transferência', valorCusto: -100 },
    ];
    await exportCompraVendaExcel({
      marca,
      month: '2026-12',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-15',
      result: buildCompraVenda(estoqueAnterior, estoqueAtual, cancelados),
      movements: cancelados,
      limiteGiroPercentual: 20,
    });

    const resumo = (await downloadedWorkbook()).getWorksheet('Resumo por Fornecedor')!;
    expect(resumo.getCell('C7').value).toBe(0);
    expect(resumo.getCell('D5').value).toBeNull();
    expect(resumo.getCell('D6').value).toBeNull();
    expect(resumo.getCell('D7').value).toBeNull();
  });
});
