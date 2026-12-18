import { describe, expect, it } from 'vitest';
import { createAnnualExpensesWorkbook } from '../components/DespesasDashboard/annualExpensesExcel';

describe('annual expenses Excel workbook', () => {
  it('creates a consolidated sheet and department sheets with twelve months and annual totals', async () => {
    const monthValues = Array.from({ length: 12 }, () => new Map<string, number>());
    monthValues[0].set('5510101001 - Salários', 1200);
    monthValues[1].set('5510101001 - Salários', 800);

    const workbook = createAnnualExpensesWorkbook({
      title: 'Despesas por Departamento — Sorana Audi',
      brand: 'Sorana Audi',
      year: 2026,
      accentColor: 'C8102E',
      classifications: { '5510101001 - Salários': 'pessoal' },
      departments: [{ name: 'Veículos Novos', monthlyValues: monthValues }],
      consolidated: monthValues,
    });

    expect(workbook.worksheets.map(worksheet => worksheet.name)).toEqual([
      'Consolidado',
      'Veículos Novos',
    ]);

    const worksheet = workbook.getWorksheet('Veículos Novos');
    expect(worksheet?.getCell('C5').value).toBe('Jan');
    expect(worksheet?.getCell('N5').value).toBe('Dez');

    const accountRow = worksheet?.getRows(1, worksheet.rowCount)
      ?.find(row => row.getCell(1).value === '5510101001 - Salários');
    expect(accountRow?.getCell(3).value).toBe(1200);
    expect(accountRow?.getCell(4).value).toBe(800);
    expect(accountRow?.getCell(15).value).toBe(2000);

    const totalRow = worksheet?.getRows(1, worksheet.rowCount)
      ?.find(row => row.getCell(1).value === 'TOTAL DO DEPARTAMENTO');
    expect(totalRow?.getCell(15).value).toBe(2000);

    const xlsx = await workbook.xlsx.writeBuffer();
    expect(xlsx.byteLength).toBeGreaterThan(0);
  });
});
