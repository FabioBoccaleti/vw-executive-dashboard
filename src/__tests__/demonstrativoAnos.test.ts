import { afterEach, describe, expect, it } from 'vitest';
import { incluirAnosDemonstrativo } from '@/lib/anosDemonstrativo';
import { loadMetricsData, loadSelectedFiscalYear, saveSelectedFiscalYear } from '@/lib/dataStorage';

afterEach(() => localStorage.clear());

describe('anos do Demonstrativo de Resultados', () => {
  it('inclui os novos anos sem perder os anos anteriores ou duplicar opções', () => {
    expect(incluirAnosDemonstrativo([2024, 2027, 2031, 2024])).toEqual([2024, 2027, 2028, 2029, 2031]);
  });

  it.each([2027, 2028, 2029] as const)('persiste o ano fiscal %s', year => {
    expect(saveSelectedFiscalYear(year)).toBe(true);
    expect(loadSelectedFiscalYear()).toBe(year);
  });

  it.each([2028, 2029] as const)('inicializa métricas VW de %s vazias e com meses corretos', year => {
    const data = loadMetricsData(year, 'novos', 'vw');
    expect(data.months[0]).toBe(`Jan/${String(year).slice(-2)}`);
    expect(data.vendasNovos.vendas).toEqual(Array(12).fill(0));
  });
});
