import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnaliseProjecoesDashboard } from '@/components/AnaliseProjecoesDashboard';
import { createEmptyBudgetVw } from '@/components/AnaliseProjecoesDashboard/projecoesStorage';
import { createEmptyDreVwRow } from '@/components/ResumoDREDashboard/dreVwStorage';
import { exportBudgetTemplate, exportBudgetWithData, importBudgetFromExcel } from '@/components/AnaliseProjecoesDashboard/excelUtils';

const { storage } = vi.hoisted(() => ({ storage: new Map<string, unknown>() }));

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn(async (key: string) => {
    const value = storage.get(key);
    if (value instanceof Error) throw value;
    return value ?? null;
  }),
  kvSet: vi.fn(async (key: string, value: unknown) => { storage.set(key, value); return true; }),
}));
vi.mock('@/components/AnaliseProjecoesDashboard/realDreSource', () => ({
  loadAllRealVw: vi.fn(async (year: number) => {
    const row = createEmptyDreVwRow(year, 12);
    row.novos.quant = String((year - 2000) * 10);
    return [...Array(11).fill(null), row];
  }),
  loadAllRealAudi: vi.fn(async () => Array(12).fill(null)),
}));
vi.mock('@/components/AnaliseProjecoesDashboard/excelUtils', () => ({
  exportBudgetTemplate: vi.fn(),
  exportBudgetWithData: vi.fn(),
  importBudgetFromExcel: vi.fn(),
}));

function selecionarAno(year: number) {
  fireEvent.change(screen.getByLabelText('Ano do orçamento'), { target: { value: String(year) } });
}

function linhaVolume() {
  const row = screen.getByText('Volume de Vendas').closest('tr');
  if (!row) throw new Error('Linha de volume não encontrada');
  return within(row);
}

beforeEach(() => {
  storage.clear();
  vi.setSystemTime(new Date(2026, 11, 25));
  for (const year of [2026, 2027, 2028, 2029]) {
    const row = createEmptyBudgetVw(year, 12);
    row.novos.quant = String(year - 2000);
    storage.set(`projecoes:vw:${year}-12`, row);
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('projeções por ano de orçamento', () => {
  it('compara o orçamento de cada ano com o realizado anterior e atual', async () => {
    render(<AnaliseProjecoesDashboard onChangeBrand={vi.fn()} />);
    await screen.findByText('2025 Real vs Budget 2026');
    await waitFor(() => expect(linhaVolume().getByText('26')).toBeInTheDocument());
    for (const year of [2027, 2028, 2029]) {
      selecionarAno(year);
      await waitFor(() => expect(linhaVolume().getByText(String(year - 2000))).toBeInTheDocument());
      expect(linhaVolume().getByText(String((year - 2001) * 10))).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: `Budget ${year} vs ${year} Real` }));
      expect(linhaVolume().getByText(String((year - 2000) * 10))).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: `${year - 1} Real vs Budget ${year}` }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Anual' }));
    expect(screen.getByRole('button', { name: 'Budget 2029' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Real 2028' })).toBeInTheDocument();
    selecionarAno(2026);
    await screen.findByRole('button', { name: 'Budget 2026' });
    expect(screen.getByRole('button', { name: 'Real 2025' })).toBeInTheDocument();
  }, 15000);

  it('salva edição no ano selecionado sem alterar o orçamento de 2026', async () => {
    render(<AnaliseProjecoesDashboard onChangeBrand={vi.fn()} />);
    await screen.findByText('2025 Real vs Budget 2026');
    selecionarAno(2028);
    await waitFor(() => expect(linhaVolume().getByText('28')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Editar Budget' }));
    fireEvent.click(linhaVolume().getByTitle('Clique para editar'));
    const input = linhaVolume().getByRole('textbox');
    fireEvent.change(input, { target: { value: '81' } });
    fireEvent.blur(input);
    await waitFor(() => expect(storage.get('projecoes:vw:2028-12')).toMatchObject({ novos: { quant: '81' } }));
    expect(storage.get('projecoes:vw:2026-12')).toMatchObject({ novos: { quant: '26' } });
  }, 15000);

  it('impede importação quando a leitura do orçamento falha e permite tentar novamente', async () => {
    storage.set('projecoes:vw:2029-01', new Error('KV indisponível'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<AnaliseProjecoesDashboard onChangeBrand={vi.fn()} />);
      await screen.findByText('2025 Real vs Budget 2026');
      selecionarAno(2029);
      expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar as projeções deste ano.');
      expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled();
      storage.delete('projecoes:vw:2029-01');
      fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
      await waitFor(() => expect(linhaVolume().getByText('29')).toBeInTheDocument());
      expect(screen.getByRole('button', { name: 'Importar' })).toBeEnabled();
    } finally {
      consoleError.mockRestore();
    }
  }, 15000);

  it('exporta e importa o orçamento no ano selecionado', async () => {
    const row = createEmptyBudgetVw(2029, 1);
    row.novos.quant = '42';
    vi.mocked(importBudgetFromExcel).mockResolvedValue({
      vwRows: [row], audiRows: [], errors: [], monthsImported: 1,
    });
    const { container } = render(<AnaliseProjecoesDashboard onChangeBrand={vi.fn()} />);
    await screen.findByText('2025 Real vs Budget 2026');
    selecionarAno(2029);
    await waitFor(() => expect(linhaVolume().getByText('29')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Template' }));
    fireEvent.click(screen.getByRole('button', { name: 'Budget' }));
    expect(exportBudgetTemplate).toHaveBeenCalledWith(2029);
    expect(exportBudgetWithData).toHaveBeenCalledWith(2029, expect.arrayContaining([
      expect.objectContaining({ periodo: '2029-12' }),
    ]), expect.any(Array));
    const input = container.querySelector('input[type="file"]');
    if (!input) throw new Error('Campo de importação não encontrado');
    const file = new File(['planilha'], 'budget.xlsx');
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(storage.get('projecoes:vw:2029-01')).toMatchObject({ novos: { quant: '42' } }));
    expect(importBudgetFromExcel).toHaveBeenCalledWith(file, 2029);
    expect(storage.get('projecoes:vw:2026-12')).toMatchObject({ novos: { quant: '26' } });
  }, 15000);
});
