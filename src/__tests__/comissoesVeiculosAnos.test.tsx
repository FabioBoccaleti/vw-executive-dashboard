import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComissoesVendasView } from '@/components/FolhaPagamentoDashboard/ComissoesVendasView';
import { ComissoesCalculoView } from '@/components/FolhaPagamentoDashboard/ComissoesCalculoView';
import { ComissoesResumoView } from '@/components/FolhaPagamentoDashboard/ComissoesResumoView';
import { AcoesVendasView } from '@/components/FolhaPagamentoDashboard/AcoesVendasView';
import { emptyVendasResultadoRow } from '@/components/VendasBonificacoesDashboard/vendasResultadoStorage';

const { storage } = vi.hoisted(() => ({ storage: new Map<string, unknown>() }));

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn(async (key: string) => storage.get(key) ?? null),
  kvSet: vi.fn(async (key: string, value: unknown) => { storage.set(key, value); }),
  kvCompareAndSet: vi.fn(),
}));
vi.mock('@/contexts/useAuth', () => ({ useAuth: () => ({ session: null }) }));

beforeEach(() => {
  storage.clear();
  vi.setSystemTime(new Date(2026, 11, 25));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const years = [2027, 2028, 2029];

function selecionarAno(select: HTMLElement, year: number) {
  expect(within(select).getByRole('option', { name: String(year) })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: String(year) } });
  expect(select).toHaveValue(String(year));
}

describe('anos do cálculo de comissões VW - veículos', () => {
  it.each(['novos', 'usados'] as const)('filtra as vendas de %s por competência', async tab => {
    storage.set(`vendas_resultado_${tab}`, years.map(year => ({
      ...emptyVendasResultadoRow(),
      id: String(year),
      chassi: `CHASSI-${year}`,
      periodoImport: `${year}-12`,
    })));
    render(<ComissoesVendasView tab={tab} />);
    await waitFor(() => expect(screen.queryByText('Carregando...')).not.toBeInTheDocument());
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('2026');
    for (const year of years) {
      selecionarAno(select, year);
      expect(screen.getByText(`CHASSI-${year}`)).toBeInTheDocument();
      for (const other of years.filter(value => value !== year)) {
        expect(screen.queryByText(`CHASSI-${other}`)).not.toBeInTheDocument();
      }
    }
  });

  it.each(['novos', 'usados'] as const)('salva os períodos de apuração de %s nos novos anos', async tab => {
    const { container } = render(<ComissoesCalculoView tab={tab} />);
    await waitFor(() => expect(screen.queryByText('Carregando...')).not.toBeInTheDocument());
    const select = screen.getByRole('combobox');
    const dates = container.querySelectorAll('input[type="date"]');
    expect(dates).toHaveLength(2);
    for (const year of years) {
      selecionarAno(select, year);
      fireEvent.change(dates[0], { target: { value: `${year}-12-01` } });
      fireEvent.change(dates[1], { target: { value: `${year}-12-31` } });
      fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
      await waitFor(() => expect(storage.get(`calculo_periodos_${tab}`)).toMatchObject({
        [`${year}-12`]: { de: `${year}-12-01`, ate: `${year}-12-31` },
      }));
    }
  });

  it('exibe os lançamentos da competência selecionada no resumo', async () => {
    storage.set('comissoes_lancamentos_novos', Object.fromEntries(years.map(year => [
      `${year}-12`,
      { [`VENDEDOR ${year}`]: { linhas: {}, pago: true } },
    ])));
    render(<ComissoesResumoView />);
    await screen.findByText('VENDEDOR 2029');
    const select = screen.getAllByRole('combobox')[0];
    for (const year of years) {
      selecionarAno(select, year);
      expect(screen.getByText(`VENDEDOR ${year}`)).toBeInTheDocument();
      expect(screen.getAllByText(`Dezembro/${year}`).length).toBeGreaterThan(0);
    }
  });

  it('mantém a competência nas subabas e salva ações para os novos anos', async () => {
    render(<AcoesVendasView />);
    const select = await screen.findByRole('combobox');
    for (const year of years) {
      selecionarAno(select, year);
      fireEvent.change(screen.getByPlaceholderText(/Ação Setembro/), { target: { value: `Ação ${year}` } });
      fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
      await waitFor(() => expect(storage.get('acoes_vendas_config')).toMatchObject({
        [`${year}-12`]: { nome: `Ação ${year}` },
      }));
      fireEvent.click(screen.getByRole('button', { name: 'Demonstrativo' }));
      expect(select).toHaveValue(String(year));
      fireEvent.click(screen.getByRole('button', { name: 'Resumo' }));
      expect(screen.getAllByText(`Dezembro de ${year}`).length).toBeGreaterThan(0);
      fireEvent.click(screen.getByRole('button', { name: 'Relação dos chassis' }));
    }
  });
});
