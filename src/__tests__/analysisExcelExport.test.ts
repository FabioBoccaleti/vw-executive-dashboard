import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAnalysisDataSheet,
  createExecutiveSummarySheet,
  exportAnalysisWorkbook,
} from '../components/VendasBonificacoesDashboard/analysisExcelExport';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

describe('createAnalysisDataSheet', () => {
  beforeEach(() => vi.mocked(saveAs).mockClear());

  it('flattens analytical records without truncating rows and identifies numeric formats', () => {
    const sheet = createAnalysisDataSheet('Vendedores', 'Ranking completo', [
      { name: 'Ana', volume: 2, resultado: 1250.5, margemPct: 18.4, active: true },
      { name: 'Bia', volume: 1, resultado: -100, margemPct: -4.2, active: false },
    ]);

    expect(sheet.headers).toEqual(['Nome', 'Volume', 'Resultado', 'Margem (%)', 'Active']);
    expect(sheet.rows).toHaveLength(2);
    expect(sheet.rows[1]).toEqual(['Bia', 1, -100, -4.2, false]);
    expect(sheet.currencyColumns).toContain(2);
    expect(sheet.percentageColumns).toContain(3);
  });

  it('flattens nested chart series into labeled columns', () => {
    const sheet = createAnalysisDataSheet('Matriz', 'Evolução por mês', [
      { mes: 'Jan', serie: { venda: 100, devolucao: -10 } },
    ]);

    expect(sheet.headers).toEqual(['Mês', 'Serie venda', 'Serie devolucao']);
    expect(sheet.rows).toEqual([['Jan', 100, -10]]);
  });

  it('writes an executive cover and complete monthly table into the workbook', async () => {
    const sheet = createExecutiveSummarySheet(
      'Resumo executivo',
      'Resumo executivo — Peças — 2026',
      'Consolidado anual e evolução mensal.',
      [{ label: 'Receita líquida', value: 1250.5, format: 'currency' }],
      [
        { periodo: 'Jan', receitaLiquida: 1000 },
        { periodo: 'Total anual', receitaLiquida: 1250.5 },
      ],
    );

    await exportAnalysisWorkbook('VW', 'Peças', 2026, [sheet]);

    expect(saveAs).toHaveBeenCalledOnce();
    const [blob] = vi.mocked(saveAs).mock.calls[0];
    if (typeof blob === 'string') throw new Error('Expected the exporter to save a workbook Blob.');
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) resolve(reader.result);
        else reject(new Error('The saved export was not readable as an ArrayBuffer.'));
      };
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read the exported workbook.'));
      reader.readAsArrayBuffer(blob);
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);
    const worksheet = workbook.getWorksheet('Resumo executivo');

    expect(worksheet?.getCell('A1').value).toBe('Resumo executivo — Peças — 2026');
    expect(worksheet?.getCell('A2').value).toBe('Consolidado anual e evolução mensal.');
    expect(worksheet?.getCell('A4').value).toBe('Receita líquida');
    expect(worksheet?.getCell('A5').value).toBe(1250.5);
    expect(worksheet?.getCell('A7').value).toBe('Período');
    expect(worksheet?.getCell('A8').value).toBe('Jan');
    expect(worksheet?.getCell('A9').value).toBe('Total anual');
  });

  it('keeps every analysis row in a detail sheet', async () => {
    const sheet = createAnalysisDataSheet('Vendedores', 'Ranking completo', [
      { name: 'Ana', resultado: 1250.5 },
      { name: 'Bia', resultado: -100 },
    ]);

    await exportAnalysisWorkbook('VW', 'Novos', 2025, [sheet]);

    expect(saveAs).toHaveBeenCalledOnce();
    const [blob] = vi.mocked(saveAs).mock.calls[0];
    if (typeof blob === 'string') throw new Error('Expected the exporter to save a workbook Blob.');
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) resolve(reader.result);
        else reject(new Error('The saved export was not readable as an ArrayBuffer.'));
      };
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read the exported workbook.'));
      reader.readAsArrayBuffer(blob);
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);
    const worksheet = workbook.getWorksheet('Vendedores');

    expect(worksheet?.getCell('A1').value).toBe('Ranking completo');
    expect(worksheet?.getCell('A4').value).toBe('Bia');
    expect(worksheet?.getRow(4).getCell(2).value).toBe(-100);
  });
});
