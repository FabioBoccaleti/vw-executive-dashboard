import { describe, expect, it } from 'vitest';
import type { ImportedTable } from '@/components/EstoquePecasDashboard/estoquePecasStorage';
import { buildCompraVenda, parseCompraReport } from '@/components/EstoquePecasDashboard/estoqueCompraVenda';

describe('Movimentação de compra e venda de peças', () => {
  it('uses the stock entry date, not the invoice date, to select monthly purchases', () => {
    const report = [
      'EMPRESA;DTA_ENTRADA_SAIDA;DTA_DOCUMENTO;TIPO_TRANSACAO;NOME_TIPO_TRANSACAO',
      ';TIPO;CODIGO;DESCRICAO;QTDE;CUSTO_MEDIO;TIPO_E_S',
      '1;01/12/2026;30/11/2026;A01;COMPRA PECAS/ACES/LUBRIF-AUDI',
      ';P;A-1;Peça A;4;90,00;E',
      '1;30/11/2026;30/11/2026;A01;COMPRA PECAS/ACES/LUBRIF-AUDI',
      ';P;B-2;Peça B;2;25,00;E',
      '1;02/12/2026;02/12/2026;P18;TR. PECAS ENTRE AUDI - VW',
      ';P;C-3;Peça C;3;15,00;E',
      '1;02/12/2026;02/12/2026;A07;DEVOLUCAO VENDA DE PECAS-AUDI',
      ';P;D-4;Peça D;1;10,00;E',
    ].join('\n');

    const parsed = parseCompraReport(report, '2026-12');

    expect(parsed.detectedBrands).toEqual(['audi']);
    expect(parsed.items).toEqual([
      { codigo: 'A-1', descricao: 'Peça A', quantidade: 4, valorCusto: 360, tipoMovimento: 'compra' },
      { codigo: 'C-3', descricao: 'Peça C', quantidade: 3, valorCusto: 45, tipoMovimento: 'transferencia' },
    ]);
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
      { codigo: 'A1', descricao: 'Peça A', quantidade: 4, valorCusto: 360 },
      { codigo: 'C-3', descricao: 'Peça C', quantidade: 1, valorCusto: 25 },
      { codigo: 'D-4', descricao: 'Peça D', quantidade: 4, valorCusto: 40, tipoMovimento: 'transferencia' },
    ]);

    expect(result.itens.find((item) => item.descricao === 'Peça A')).toMatchObject({
      quantidadeVendida: 6,
      valorVendido: 560,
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
    expect(result.valorVendido).toBe(585);
    expect(result.quantidadeTransferida).toBe(4);
    expect(result.valorTransferido).toBe(40);
  });
});
