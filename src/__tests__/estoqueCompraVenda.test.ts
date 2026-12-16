import { describe, expect, it } from 'vitest';
import {
  inferStockPositionDate,
  normalizeCompraImport,
  type ImportedTable,
} from '@/components/EstoquePecasDashboard/estoquePecasStorage';
import {
  analisarGiroCompra,
  buildCompraVenda,
  parseCompraReport,
  resumirComprasPorFornecedor,
} from '@/components/EstoquePecasDashboard/estoqueCompraVenda';

describe('Movimentação de compra e venda de peças', () => {
  it('resume fornecedores com compras e transferências líquidas, incluindo fornecedor não informado', () => {
    const base = { codigo: 'P1', descricao: 'Peça', quantidade: 2, valorCusto: 100 };
    const resumo = resumirComprasPorFornecedor([
      { ...base, fornecedor: ' Fornecedor   A ' },
      { ...base, fornecedor: 'fornecedor a', quantidade: -1, valorCusto: -30 },
      { ...base, fornecedor: 'Outra loja', tipoMovimento: 'transferencia', quantidade: -3, valorCusto: -40 },
      { ...base, fornecedor: '', quantidade: 1, valorCusto: 10 },
    ]);

    expect(resumo.itens).toEqual([
      { fornecedor: 'Fornecedor A', quantidade: 1, valorCusto: 70 },
      { fornecedor: 'Fornecedor não informado', quantidade: 1, valorCusto: 10 },
      { fornecedor: 'Outra loja', quantidade: -3, valorCusto: -40 },
    ]);
    expect(resumo.total).toEqual({ quantidade: -1, valorCusto: 40 });
    expect(resumirComprasPorFornecedor([])).toEqual({ itens: [], total: { quantidade: 0, valorCusto: 0 } });
  });

  it('uses the stock entry date, not the invoice date, to select monthly purchases', () => {
    const report = [
      'EMPRESA;DTA_ENTRADA_SAIDA;DTA_DOCUMENTO;TIPO_TRANSACAO;NOME_TIPO_TRANSACAO;NUMERO_NOTA_FISCAL;NOME_CLIENTE',
      ';TIPO;CODIGO;DESCRICAO;QTDE;CUSTO_MEDIO;TIPO_E_S;VAL_UNITARIO;VAL_TOTAL',
      '1;01/12/2026;30/11/2026;A01;COMPRA PECAS/ACES/LUBRIF-AUDI;510;Fornecedor A',
      ';P;A-1;Peça A;4;90,00;E;100,00;400,00',
      '1;30/11/2026;30/11/2026;A01;COMPRA PECAS/ACES/LUBRIF-AUDI;509;Fornecedor B',
      ';P;B-2;Peça B;2;25,00;E;30,00;60,00',
      '1;02/12/2026;02/12/2026;P18;TR. PECAS ENTRE AUDI - VW;600;VW',
      ';P;C-3;Peça C;3;15,00;E;20,00;60,00',
      '1;02/12/2026;02/12/2026;A07;DEVOLUCAO VENDA DE PECAS-AUDI;700;Cliente A',
      ';P;D-4;Peça D;1;10,00;E;10,00;10,00',
    ].join('\n');

    const parsed = parseCompraReport(report, '2026-12');

    expect(parsed.detectedBrands).toEqual(['audi']);
    expect(parsed.items).toMatchObject([
      {
        codigo: 'A-1',
        descricao: 'Peça A',
        quantidade: 4,
        valorCusto: 90,
        tipoMovimento: 'compra',
        dataEntrada: '2026-12-01',
        numeroNota: '510',
        fornecedor: 'Fornecedor A',
        valorUnitario: 100,
        valorMercadoria: 400,
      },
      {
        codigo: 'C-3',
        descricao: 'Peça C',
        quantidade: 3,
        valorCusto: 15,
        tipoMovimento: 'transferencia',
        numeroNota: '600',
      },
    ]);
  });

  it('infers a stock position date from the inventory filename', () => {
    expect(inferStockPositionDate('Estoque peças revenda 6 15.12.txt', '2026-12')).toBe('2026-12-15');
    expect(inferStockPositionDate('Estoque peças revenda 6 15.12.txt', '2026-11')).toBeNull();
  });

  it('corrects previously saved costs once without changing new imports', () => {
    const savedImport = {
      marca: 'audi' as const,
      month: '2026-12',
      fileName: 'purchase.txt',
      importedAt: 0,
      missingCostCount: 0,
      items: [
        { codigo: 'A-1', descricao: 'Peça A', quantidade: 4, valorCusto: 360, tipoMovimento: 'compra' as const },
        { codigo: 'B-2', descricao: 'Peça B', quantidade: -3, valorCusto: -45, tipoMovimento: 'transferencia' as const },
      ],
    };

    const corrected = normalizeCompraImport(savedImport);

    expect(corrected.items.map((item) => item.valorCusto)).toEqual([90, -15]);
    expect(normalizeCompraImport(corrected)).toBe(corrected);
  });

  it('calculates sales and reports stock increases as divergences', () => {
    const previousInventory: ImportedTable = {
      marca: 'audi',
      month: '2026-11',
      fileName: 'previous.txt',
      importedAt: 0,
      headers: ['CÓDIGO EDITADO ÍTEM', 'DESCRIÇÃO DA PEÇA', 'QUANTIDADE', 'VL.TOTAL'],
      rows: [
        ['A-1', 'Peça A', '10', '1.000,00'],
        ['B-2', 'Peça B', '2', '50,00'],
      ],
    };
    const currentInventory: ImportedTable = {
      ...previousInventory,
      month: '2026-12',
      fileName: 'current.txt',
      rows: [
        ['A1', 'Peça A', '8', '800,00'],
        ['B-2', 'Peça B', '5', '100,00'],
        ['D-4', 'Peça D', '4', '40,00'],
      ],
    };

    const result = buildCompraVenda(previousInventory, currentInventory, [
      { codigo: 'A1', descricao: 'Peça A', quantidade: 4, valorCusto: 90, dataEntrada: '2026-12-01' },
      { codigo: 'C-3', descricao: 'Peça C', quantidade: 1, valorCusto: 25, dataEntrada: '2026-12-02' },
      { codigo: 'D-4', descricao: 'Peça D', quantidade: 4, valorCusto: 40, tipoMovimento: 'transferencia', dataEntrada: '2026-12-02' },
      { codigo: 'E-5', descricao: 'Peça E', quantidade: 3, valorCusto: 30, dataEntrada: '2026-12-16' },
    ], { startDate: '2026-12-01', endDate: '2026-12-15' });

    expect(result.itens.find((item) => item.descricao === 'Peça A')).toMatchObject({
      quantidadeVendida: 6,
      valorVendido: 290,
      quantidadeDivergente: 0,
    });
    expect(result.itens.find((item) => item.codigo === 'B-2')).toMatchObject({
      quantidadeVendida: 0,
      quantidadeDivergente: -3,
      valorDivergente: -50,
    });
    expect(result.itens.find((item) => item.codigo === 'D-4')).toMatchObject({
      quantidadeTransferida: 4,
      quantidadeVendida: 0,
      valorVendido: 0,
    });
    expect(result.quantidadeVendida).toBe(7);
    expect(result.valorVendido).toBe(315);
    expect(result.quantidadeTransferida).toBe(4);
    expect(result.valorTransferido).toBe(40);
  });

  it('classifies no movement and low stock turnover using available quantity', () => {
    const item = {
      estoqueAnterior: 0,
      quantidadeComprada: 5,
      quantidadeTransferida: 0,
      quantidadeVendida: 0,
      quantidadeDivergente: 0,
      valorDivergente: 0,
    };

    expect(analisarGiroCompra({ ...item, estoqueAnterior: 1 }, 20)).toMatchObject({
      quantidadeDisponivel: 6,
      taxaGiro: 0,
      situacao: 'Sem saída estimada',
    });
    expect(analisarGiroCompra(item, 20)).toMatchObject({
      quantidadeDisponivel: 5,
      taxaGiro: 0,
      situacao: 'Sem saída estimada',
    });
    expect(analisarGiroCompra({ ...item, quantidadeVendida: 1 }, 20)).toMatchObject({
      quantidadeDisponivel: 5,
      taxaGiro: 0.2,
      situacao: 'Giro baixo',
    });
    expect(analisarGiroCompra({ ...item, quantidadeVendida: 1 }, 10).situacao).toBe('Com giro');
    expect(analisarGiroCompra({ ...item, quantidadeDivergente: -1 }, 20).situacao)
      .toBe('Verificar diferença');
  });
});
