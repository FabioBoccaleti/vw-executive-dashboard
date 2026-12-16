import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { MonthlyExpenseReportActions } from '../components/VendasBonificacoesDashboard/ServicosDespachante/MonthlyExpenseReportActions';
import {
  getDespachanteDepartmentSelections,
  getDespachanteDepartments,
  getDespachanteMonth,
  getDespachanteReceiptRowActions,
  getDespachanteReceivingEntries,
  getDespachanteWeek,
  type DespachanteWeekData,
} from '../components/VendasBonificacoesDashboard/ServicosDespachante/storage';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/storage', async importOriginal => {
  const actual = await importOriginal<typeof import('../components/VendasBonificacoesDashboard/ServicosDespachante/storage')>();
  return {
    ...actual,
    getDespachanteDepartmentSelections: vi.fn(),
    getDespachanteDepartments: vi.fn(),
    getDespachanteMonth: vi.fn(),
    getDespachanteReceiptRowActions: vi.fn(),
    getDespachanteReceivingEntries: vi.fn(),
    getDespachanteWeek: vi.fn(),
  };
});

const getDepartmentSelectionsMock = vi.mocked(getDespachanteDepartmentSelections);
const getDepartmentsMock = vi.mocked(getDespachanteDepartments);
const getMonthMock = vi.mocked(getDespachanteMonth);
const getRowActionsMock = vi.mocked(getDespachanteReceiptRowActions);
const getEntriesMock = vi.mocked(getDespachanteReceivingEntries);
const getWeekMock = vi.mocked(getDespachanteWeek);

function makeWeekData(): DespachanteWeekData {
  return {
    category: 'novos',
    year: 2026,
    month: 12,
    week: 2,
    fileName: 'semana.xlsx',
    importedAt: '2026-12-11T00:00:00.000Z',
    marcas: [{
      marca: 'vw',
      sheetName: 'VW',
      titulo: 'Demonstrativo Despachante',
      vencimento: null,
      headers: [],
      numericHeaders: [],
      rows: [
        {
          PROCESSO: 'P1',
          FICHA: 'F1',
          PLACA: 'ABC1234',
          CHASSI: 'CHASSI1',
          NOME: 'CLIENTE UM',
          'HONORARIOS/E-CRV': 20,
          'VALOR TOTAL': 100,
        },
        {
          PROCESSO: 'P2',
          FICHA: 'F2',
          PLACA: 'XYZ1234',
          CHASSI: 'CHASSI2',
          NOME: 'CLIENTE DOIS',
          'HONORARIOS/E-CRV': 30,
          'VALOR TOTAL': 150,
        },
      ],
    }],
  };
}

function renderReportActions() {
  return render(
    <MonthlyExpenseReportActions
      category="novos"
      year={2026}
      month={12}
      week={2}
      marca="vw"
      currentEntries={{
        'processo:p1|ficha:f1|chassi:chassi1|placa:abc1234': {
          type: 'service',
          serviceId: 'servico-1',
          serviceName: 'Serviço de Teste',
        },
        'processo:p2|ficha:f2|chassi:chassi2|placa:xyz1234': {
          type: 'service',
          serviceId: 'servico-1',
          serviceName: 'Serviço de Teste',
        },
      }}
      currentDepartmentSelections={{
        'processo:p1|ficha:f1|chassi:chassi1|placa:abc1234': 'departamento-financeiro',
        'processo:p2|ficha:f2|chassi:chassi2|placa:xyz1234': 'departamento-operacional',
      }}
      currentRowActions={{ hiddenRows: {}, rowEdits: {}, addedRows: [] }}
    />,
  );
}

function stubReportWindow() {
  const writes: string[] = [];
  const popup = {
    document: {
      write: vi.fn((html: string) => writes.push(html)),
      open: vi.fn(),
      close: vi.fn(),
    },
    closed: false,
    print: vi.fn(),
    close: vi.fn(),
  } as unknown as Window;
  vi.spyOn(window, 'open').mockReturnValue(popup);
  return writes;
}

async function downloadedWorkbook() {
  expect(saveAs).toHaveBeenCalledOnce();
  const [blob, filename] = vi.mocked(saveAs).mock.calls[0];
  expect(filename).toBe('despesas_despachante_vw_novos_2026_12.xlsx');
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

beforeEach(() => {
  vi.clearAllMocks();
  getWeekMock.mockResolvedValue(makeWeekData());
  getMonthMock.mockResolvedValue([makeWeekData()]);
  getDepartmentsMock.mockResolvedValue([
    { id: 'departamento-financeiro', name: 'Financeiro', brands: ['vw'] },
    { id: 'departamento-operacional', name: 'Operacional', brands: ['vw'] },
  ]);
  getDepartmentSelectionsMock.mockResolvedValue({});
  getEntriesMock.mockResolvedValue({});
  getRowActionsMock.mockResolvedValue({ hiddenRows: {}, rowEdits: {}, addedRows: [] });
});

describe('relatórios mensais de despesas por departamento', () => {
  it.each([
    'Relatório da Contabilidade (PDF)',
    'Relatório Mensal de Despesas (PDF)',
  ])('inclui departamento e subtotais no %s', async buttonName => {
    const writes = stubReportWindow();
    renderReportActions();

    fireEvent.click(screen.getByRole('button', { name: buttonName }));

    await waitFor(() => expect(writes.join('')).toContain('Financeiro'));
    const html = writes.join('');
    expect(html).toContain('Operacional');
    expect(html).toContain('Departamento');
    expect(html).toContain('Subtotal — Financeiro');
    expect(html).toContain('Subtotal — Operacional');
    expect(html).toContain('Subtotal — Serviço de Teste');
    expect(html).toContain('Despesas');
    if (buttonName === 'Relatório da Contabilidade (PDF)') {
      expect(html).toContain('Total Geral de Despesas');
    }
  });

  it('exporta um resumo Excel por serviço e departamento com subtotais', async () => {
    renderReportActions();

    fireEvent.click(screen.getByRole('button', { name: 'Exportar Despesas para Excel' }));

    await waitFor(() => expect(saveAs).toHaveBeenCalled());
    const workbook = await downloadedWorkbook();
    expect(workbook.worksheets.map(worksheet => worksheet.name)).toEqual(['Resumo', 'Detalhamento']);

    const summary = workbook.getWorksheet('Resumo')!;
    expect(summary.getCell('A1').value).toBe('Relatório Mensal de Despesas — Serviços de Despachante');
    expect(summary.getCell('A2').value).toBe('Competência: Dezembro/2026');
    expect(summary.getRow(4).values).toEqual([
      undefined,
      'Serviço de Despachante',
      'Departamento',
      'Quantidade',
      'Honorários',
      'Despesas',
      'Total',
    ]);
    expect(summary.getCell('B5').value).toBe('Financeiro');
    expect(summary.getCell('B6').value).toBe('Operacional');
    expect(summary.getCell('A7').value).toBe('Subtotal — Serviço de Teste');
    expect(summary.getCell('F8').value).toBe(50);
    expect(summary.getCell('D5').numFmt).toBe('R$ #,##0.00;[Red]-R$ #,##0.00');
    expect(summary.getCell('A1').fill).toMatchObject({
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4C1D95' },
    });
    expect(summary.getCell('A4').fill).toMatchObject({
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF6D28D9' },
    });
    expect(summary.getCell('A7').fill).toMatchObject({
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFEDE9FE' },
    });

    const detail = workbook.getWorksheet('Detalhamento')!;
    expect(detail.getCell('H4').value).toBe('Despesas');
    expect(detail.getCell('E5').value).toBe('CLIENTE UM');
    expect(detail.getCell('B6').value).toBe('Financeiro');
    expect(detail.getCell('A9').value).toBe('Subtotal — Serviço de Teste');
    expect(detail.getCell('I10').value).toBe(50);
    expect(detail.getCell('G5').numFmt).toBe('R$ #,##0.00;[Red]-R$ #,##0.00');
    expect(detail.views[0]).toMatchObject({ state: 'frozen', ySplit: 4, showGridLines: false });
  });
});
