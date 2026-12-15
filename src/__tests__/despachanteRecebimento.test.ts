import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { parseDespachanteWorkbook } from '../components/VendasBonificacoesDashboard/ServicosDespachante/parse';
import {
  applyDespachanteReceivingSelection,
  mapControleRecebimentoRow,
  recalculateControleRecebimentoRow,
} from '../components/VendasBonificacoesDashboard/ServicosDespachante/recebimento';

describe('controle de recebimento do despachante', () => {
  it('importa somente a tabela cuja data de vencimento pertence à semana e ao mês selecionados', () => {
    const workbook = XLSX.utils.book_new();
    const header = ['PROCESSO', 'LOJA', 'NOME', 'VALOR TOTAL'];
    const sheet = XLSX.utils.aoa_to_sheet([
      ['RELATÓRIO BOLETOS - VENC. 04.12.2026'],
      header,
      ['001', 'Loja 1', 'CLIENTE SEMANA 1', 100],
      ['RELATÓRIO BOLETOS - VENC. 11.12.2026'],
      header,
      ['002', 'Loja 2', 'CLIENTE SEMANA 2', 200],
      ['RELATÓRIO BOLETOS - VENC.18.12.2026'],
      header,
      ['003', 'Loja 3', 'CLIENTE SEMANA 3', 300],
      ['RELATÓRIO BOLETOS - VENC. 04.01.2027'],
      header,
      ['004', 'Loja 4', 'CLIENTE JANEIRO', 400],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, 'VW');
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;

    const imported = parseDespachanteWorkbook(buffer, 'semanas.xlsx', 'novos', 2026, 12, 3);

    expect(imported.marcas).toHaveLength(1);
    expect(imported.marcas[0].vencimento).toBe('18/12/2026');
    expect(imported.marcas[0].rows.map(row => row.NOME)).toEqual(['CLIENTE SEMANA 3']);
    expect(() => parseDespachanteWorkbook(buffer, 'semanas.xlsx', 'novos', 2026, 12, 4))
      .toThrow('não contém tabelas com vencimento');
  });

  it('preenche os campos compatíveis da semana importada e deixa os demais em branco', () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Demonstrativo Despachante'],
      ['PROCESSO', 'LOJA', 'NOME', 'VENDEDOR', 'PLACA', 'CHASSI', 'FICHA', 'MUNICIPIO ATUAL', 'PLACA ESPECIAL', 'IPVA', 'DPVAT', 'TAXAS', 'HONORARIOS/E-CRV', 'VALOR TOTAL'],
      ['12345', 'Loja Centro', 'CLIENTE TESTE', 'VENDEDOR TESTE', 'ABC1234', 'CHASSI123', 'F001', 'SAO PAULO', 10, 20, 30, 40, 50, 9999],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, 'VW');
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    const imported = parseDespachanteWorkbook(buffer, 'semana.xlsx', 'novos', 2026, 12, 1);
    const row = mapControleRecebimentoRow(imported.marcas[0].rows[0]);

    expect(row).toMatchObject({
      codigoCliente: '',
      cliente: 'CLIENTE TESTE',
      vendedor: 'VENDEDOR TESTE',
      placa: 'ABC1234',
      chassi: 'CHASSI123',
      ficha: 'F001',
      municipioAtual: 'SAO PAULO',
      placaEspecial: 10,
      ipvaPagar: 20,
      dpvat: 30,
      taxas: 40,
      honorarios: 50,
      totalPagar: 150,
      servicoDespachante: null,
      nfPrestacaoServico: null,
    });
  });

  it('calcula IPVA, Outros e total recebido quando há valor manual', () => {
    const row = mapControleRecebimentoRow({
      'PLACA ESPECIAL': 10,
      IPVA: 20,
      DPVAT: 30,
      TAXAS: 40,
      'HONORARIOS/E-CRV': 5,
    });

    expect(applyDespachanteReceivingSelection(row, { type: 'amount', amount: 1700 })).toMatchObject({
      servicoDespachante: 1700,
      ipvaRecebido: 20,
      outrosRecebidos: 0,
      totalRecebido: 1720,
      valorCaixa: 1720,
      valoresIpva: 20,
      valorEvoraDespachante: 80,
      nfPrestacaoServico: 1620,
    });
  });

  it('recalcula os totais após alterar valores base da linha', () => {
    const row = applyDespachanteReceivingSelection(
      mapControleRecebimentoRow({
        'PLACA ESPECIAL': 10,
        IPVA: 20,
        DPVAT: 30,
        TAXAS: 40,
        'HONORARIOS/E-CRV': 5,
      }),
      { type: 'amount', amount: 100 },
    );

    expect(recalculateControleRecebimentoRow({
      ...row,
      placaEspecial: 50,
      taxas: 80,
    })).toMatchObject({
      totalPagar: 185,
      totalRecebido: 120,
      valorCaixa: 120,
      valoresIpva: 20,
      valorEvoraDespachante: 160,
      nfPrestacaoServico: -60,
    });
  });

  it('usa Taxas como Multas recebidas e no resumo para veículos usados', () => {
    const row = mapControleRecebimentoRow({
      'PLACA ESPECIAL': 10,
      IPVA: 20,
      DPVAT: 30,
      TAXAS: 40,
      'HONORARIOS/E-CRV': 5,
    });

    expect(applyDespachanteReceivingSelection(row, { type: 'amount', amount: 1700 }, 'usados'))
      .toMatchObject({
        ipvaRecebido: 40,
        outrosRecebidos: null,
        totalRecebido: 1740,
        valoresIpva: 40,
      });
  });

  it('mapeia os cabeçalhos renomeados do Excel de usados para suas colunas', () => {
    const row = mapControleRecebimentoRow({
      'Taxas R$': 10,
      'Regulariz. Motor (REG.MOTOR) R$': 20,
      'Lacração R$': 30,
      'Multas (Dupla/ MULTAS) R$': 40,
      'HONORARIOS/E-CRV': 5,
    }, 'usados');

    expect(row).toMatchObject({
      placaEspecial: 10,
      ipvaPagar: 20,
      dpvat: 30,
      taxas: 40,
      honorarios: 5,
      totalPagar: 105,
    });
    expect(applyDespachanteReceivingSelection(row, { type: 'amount', amount: 1700 }, 'usados'))
      .toMatchObject({
        ipvaRecebido: 40,
        valoresIpva: 40,
      });
  });

  it('mantém Outros em zero para veículos novos mesmo sem serviço selecionado', () => {
    const row = mapControleRecebimentoRow({
      'PLACA ESPECIAL': 10,
      IPVA: 20,
      DPVAT: 30,
    });
    const serviceSelection = {
      type: 'service' as const,
      serviceId: 'servico-1',
      serviceName: 'Transferência',
    };

    expect(applyDespachanteReceivingSelection(row, serviceSelection)).toMatchObject({
      servicoDespachante: 'Transferência',
      ipvaRecebido: 0,
      outrosRecebidos: 0,
      totalRecebido: 0,
      valorCaixa: 0,
      valoresIpva: 0,
      valorEvoraDespachante: 0,
      nfPrestacaoServico: 0,
    });
    expect(applyDespachanteReceivingSelection(row, undefined)).toMatchObject({
      ipvaRecebido: null,
      outrosRecebidos: 0,
      totalRecebido: 0,
      valorCaixa: 0,
      nfPrestacaoServico: 0,
    });
  });

  it('preserva zeros nos valores recebidos quando os valores a pagar são zero', () => {
    const row = mapControleRecebimentoRow({
      'PLACA ESPECIAL': 0,
      IPVA: 0,
      DPVAT: 0,
    });

    expect(applyDespachanteReceivingSelection(row, { type: 'amount', amount: 100 })).toMatchObject({
      ipvaRecebido: 0,
      outrosRecebidos: 0,
      totalRecebido: 100,
      nfPrestacaoServico: 100,
    });
  });
});
