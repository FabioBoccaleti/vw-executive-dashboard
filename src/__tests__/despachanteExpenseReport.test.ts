import { describe, expect, it } from 'vitest';
import {
  collectDespachanteServiceExpenseRows,
  groupDespachanteServiceExpenseRows,
  type DespachanteServiceExpenseWeek,
} from '../components/VendasBonificacoesDashboard/ServicosDespachante/despachanteExpenseReport';

function createWeek(
  week: number,
  rows: Array<Record<string, string | number>>,
  entries: DespachanteServiceExpenseWeek['entries'],
  rowActions: DespachanteServiceExpenseWeek['rowActions'],
): DespachanteServiceExpenseWeek {
  return {
    data: {
      category: 'usados',
      year: 2026,
      month: 12,
      week,
      fileName: 'semana.xlsx',
      importedAt: '2026-12-14T12:00:00.000Z',
      marcas: [{
        marca: 'vw',
        sheetName: 'VW',
        titulo: 'Relatório de dezembro',
        vencimento: null,
        headers: [],
        numericHeaders: [],
        rows,
      }],
    },
    entries,
    rowActions,
  };
}

describe('relatório mensal de despesas do despachante', () => {
  it('detalha serviços selecionados por semana e totaliza honorários e cortesia', () => {
    const weekOne = createWeek(
      1,
      [
        { PROCESSO: '1', NOME: 'Cliente original', CHASSI: 'CH-1', 'HONORARIOS/E-CRV': 20, 'VALOR TOTAL': 100 },
        { PROCESSO: '2', NOME: 'Linha excluída', CHASSI: 'CH-2', 'HONORARIOS/E-CRV': 10, 'VALOR TOTAL': 50 },
        { PROCESSO: '3', NOME: 'Sem serviço', CHASSI: 'CH-3', 'HONORARIOS/E-CRV': 5, 'VALOR TOTAL': 30 },
      ],
      {
        'processo:1|chassi:ch1': { type: 'service', serviceId: 'estoque', serviceName: 'Estoque' },
        'processo:2|chassi:ch2': { type: 'service', serviceId: 'estoque', serviceName: 'Estoque' },
        'processo:3|chassi:ch3': { type: 'amount', amount: 100 },
        'added:nova': { type: 'service', serviceId: 'estoque', serviceName: 'Estoque' },
      },
      {
        hiddenRows: { 'processo:2|chassi:ch2': true },
        rowEdits: { 'processo:1|chassi:ch1': { cliente: 'Cliente corrigido', honorarios: 25, totalPagar: 120 } },
        addedRows: [{
          id: 'nova',
          afterRowKey: 'processo:1|chassi:ch1',
          values: { chassi: 'CH-N', cliente: 'Cliente novo', honorarios: 10, totalPagar: 60 },
        }],
      },
    );
    const weekTwo = createWeek(
      2,
      [{ PROCESSO: '4', NOME: 'Cliente semana 2', CHASSI: 'CH-4', IPVA: 25, 'HONORARIOS/E-CRV': 5 }],
      { 'processo:4|chassi:ch4': { type: 'service', serviceId: 'estoque', serviceName: 'Estoque' } },
      { hiddenRows: {}, rowEdits: {}, addedRows: [] },
    );

    const rows = collectDespachanteServiceExpenseRows([weekOne, weekTwo], 'usados', 'vw');
    const groups = groupDespachanteServiceExpenseRows(rows);

    expect(rows.map(row => [row.week, row.chassi, row.cliente])).toEqual([
      [1, 'CH-1', 'Cliente corrigido'],
      [1, 'CH-N', 'Cliente novo'],
      [2, 'CH-4', 'Cliente semana 2'],
    ]);
    expect(groups).toMatchObject([{
      serviceName: 'Estoque',
      quantity: 3,
      honorarios: 40,
      cortesia: 170,
      total: 210,
    }]);
  });
});
