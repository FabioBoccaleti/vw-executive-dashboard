import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { createDespesasFinanceirasWorkbook } from '../components/ResumoDREDashboard/despesasFinanceirasExcel';

describe('exportação de despesas financeiras', () => {
  it('preserva valores e apresentação no arquivo Excel', async () => {
    const workbook = createDespesasFinanceirasWorkbook({
      brandLabel: 'VW Norte',
      brandColor: '#001e50',
      brandColorDark: '#001238',
      year: 2026,
      monthHeaders: ['Jan', 'Fev'],
      rows: [
        { typeLabel: 'JUROS S/ EMPRÉSTIMOS E FINANCIAMENTOS', monthVals: [1000.25, 500], ytdCurr: 1500.25, ytdPrev: 1000, varR: 500.25, varPct: 50.025 },
        { typeLabel: 'OUTRAS DESPESAS', monthVals: [0, 100], ytdCurr: 100, ytdPrev: 0, varR: 100, varPct: 0 },
        { typeLabel: 'DESPESAS BANCÁRIAS', monthVals: [50, 0], ytdCurr: 50, ytdPrev: 100, varR: -50, varPct: -50 },
      ],
      totalMonthVals: [1050.25, 600],
      totalCurr: 1650.25,
      totalPrev: 1100,
      totalVar: 550.25,
      totalPct: 50.022727,
    });
    const reopened = new ExcelJS.Workbook();
    await reopened.xlsx.load(await workbook.xlsx.writeBuffer());
    const sheet = reopened.getWorksheet('Desp Fin VW Norte 2026')!;

    expect(sheet.getCell('A1').value).toBe('Despesas Financeiras por Tipo');
    expect(sheet.getCell('A2').value).toContain('VW Norte  |  Acumulado Jan a Fev/2026');
    expect(sheet.getRow(4).values).toEqual([, 'Tipo de Despesa', 'Jan', 'Fev', 'Total YTD', 'vs 2025', 'Var R$', 'Var %']);
    expect(sheet.getCell('B5').value).toBe(1000.25);
    expect(sheet.getCell('D5').value).toBe(1500.25);
    expect(sheet.getCell('F5').value).toBe(500.25);
    expect(sheet.getCell('G5').value).toBeCloseTo(0.50025);
    expect(sheet.getCell('G6').value).toBeNull();
    expect(sheet.getCell('F7').value).toBe(-50);
    expect(sheet.getCell('G7').value).toBe(-0.5);
    expect(sheet.getCell('A8').value).toBe('TOTAL');
    expect(sheet.getCell('D8').value).toBe(1650.25);
    expect(sheet.getCell('G5').numFmt).toBe('+0.0%;-0.0%;0.0%');
    expect(sheet.getCell('F5').font.color?.argb).toBe('FFDC2626');
    expect(sheet.getCell('F7').font.color?.argb).toBe('FF059669');
    expect(sheet.getCell('A8').fill).toMatchObject({ fgColor: { argb: 'FF001e50' } });
    expect(sheet.getColumn(1).width).toBeGreaterThan('JUROS S/ EMPRÉSTIMOS E FINANCIAMENTOS'.length);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false });
  });

  it('aplica a cor da marca e acomoda o ano completo mesmo sem dados', async () => {
    const workbook = createDespesasFinanceirasWorkbook({
      brandLabel: 'Audi', brandColor: '#bb0a30', brandColorDark: '#9a0827', year: 2026,
      monthHeaders: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
      rows: [], totalMonthVals: Array(12).fill(0), totalCurr: 0, totalPrev: 0, totalVar: 0, totalPct: 0,
    });
    const reopened = new ExcelJS.Workbook();
    await reopened.xlsx.load(await workbook.xlsx.writeBuffer());
    const sheet = reopened.getWorksheet('Desp Fin Audi 2026')!;
    expect(sheet.getCell('M4').value).toBe('Dez');
    expect(sheet.getCell('N4').value).toBe('Total YTD');
    expect(sheet.getCell('Q4').value).toBe('Var %');
    expect(sheet.getCell('A5').value).toBe('TOTAL');
    expect(sheet.getCell('Q5').value).toBeNull();
    expect(sheet.getCell('A4').fill).toMatchObject({ fgColor: { argb: 'FFbb0a30' } });
  });
});
