import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { parseDespachanteWorkbook } from '../components/VendasBonificacoesDashboard/ServicosDespachante/parse';
import { mapControleRecebimentoRow } from '../components/VendasBonificacoesDashboard/ServicosDespachante/recebimento';

describe('controle de recebimento do despachante', () => {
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
      nfPrestacaoServico: '',
    });
  });
});
