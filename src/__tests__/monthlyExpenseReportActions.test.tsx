import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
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

vi.mock('xlsx', async importOriginal => {
  const actual = await importOriginal<typeof import('xlsx')>();
  return { ...actual, writeFile: vi.fn() };
});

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
  });

  it('exporta um resumo Excel por serviço e departamento com subtotais', async () => {
    renderReportActions();

    fireEvent.click(screen.getByRole('button', { name: 'Exportar Despesas para Excel' }));

    await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalled());
    const workbook = vi.mocked(XLSX.writeFile).mock.calls[0][0];
    const summaryRows = XLSX.utils.sheet_to_json(workbook.Sheets.Resumo!, { header: 1 }) as unknown[][];
    const detailRows = XLSX.utils.sheet_to_json(workbook.Sheets.Detalhamento!, { header: 1 }) as unknown[][];

    expect(summaryRows).toContainEqual([
      'Serviço de Despachante',
      'Departamento',
      'Quantidade',
      'Honorários',
      'Cortesia',
      'Total',
    ]);
    expect(summaryRows.some(row => row[1] === 'Financeiro')).toBe(true);
    expect(summaryRows.some(row => row[1] === 'Operacional')).toBe(true);
    expect(summaryRows.some(row => row[0] === 'Subtotal — Serviço de Teste')).toBe(true);
    expect(detailRows[3]).toContain('Departamento');
  });
});
