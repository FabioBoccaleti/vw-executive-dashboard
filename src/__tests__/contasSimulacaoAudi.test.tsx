import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ContasSimulacaoAudiTab } from '@/components/EbitdaDashboard/ContasSimulacaoAudiTab';

const mocks = vi.hoisted(() => ({
  saved: [] as string[],
  savedNatures: {} as Record<string, 'fixa' | 'variavel'>,
  save: vi.fn(async (accounts: string[]) => { mocks.saved = [...accounts]; }),
  saveNatures: vi.fn(async (natures: Record<string, 'fixa' | 'variavel'>) => { mocks.savedNatures = { ...natures }; }),
}));

vi.mock('@/components/EbitdaDashboard/ebitdaInfluenciaAudiStorage', () => ({
  loadInfluenciaAudiDF: vi.fn(async () => null),
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  loadSimulatedAudiAccountGroups: vi.fn(async () => [
    { field: 'receitaOperacionalLiquida', label: 'Receita Operacional Líquida', accounts: ['Conta 1', 'Conta 2'] },
    { field: 'despPessoal', label: 'Despesas com Pessoal', accounts: ['Conta 1'] },
  ]),
  loadSimulatedAudiAccountNatures: vi.fn(async () => ({ ...mocks.savedNatures })),
  loadSimulatedAudiExcludedAccounts: vi.fn(async () => [...mocks.saved]),
  saveSimulatedAudiAccountNatures: mocks.saveNatures,
  saveSimulatedAudiExcludedAccounts: mocks.save,
  SIMULATED_AUDI_BREAK_EVEN_EXPENSE_FIELDS: [
    'custoOperacionalReceita',
    'outrasDespesasOperacionais',
    'despPessoal',
    'despServTerceiros',
    'despOcupacao',
    'despFuncionamento',
    'despVendas',
  ],
}));

beforeEach(() => {
  mocks.saved = [];
  mocks.savedNatures = {};
  mocks.save.mockClear();
  mocks.saveNatures.mockClear();
});

it('permite classificar custos operacionais como fixos ou variáveis e salva por conta', async () => {
  render(<ContasSimulacaoAudiTab />);
  await screen.findByText(/Receita Operacional Líquida/);

  expect(screen.queryByRole('combobox', { name: 'Natureza de Conta 2' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/Despesas com Pessoal/));
  fireEvent.change(screen.getByRole('combobox', { name: 'Natureza de Conta 1' }), { target: { value: 'fixa' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar classificações' }));

  await waitFor(() => expect(mocks.saveNatures).toHaveBeenCalledWith({ 'Conta 1': 'fixa' }));
});
afterEach(cleanup);

it('permite marcar várias contas, salva juntas e restaura a seleção em todos os grupos', async () => {
  const firstView = render(<ContasSimulacaoAudiTab />);
  await screen.findByText(/Receita Operacional Líquida/);
  fireEvent.click(screen.getByText(/Receita Operacional Líquida/));
  fireEvent.click(screen.getByText(/Despesas com Pessoal/));
  const account1 = screen.getAllByRole('checkbox', { name: 'Conta 1' });
  fireEvent.click(account1[0]);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Conta 2' }));
  expect(account1[1]).toBeChecked();
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar exclusões' }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(['Conta 1', 'Conta 2']));
  firstView.unmount();
  render(<ContasSimulacaoAudiTab />);
  await screen.findByText(/Receita Operacional Líquida/);
  fireEvent.click(screen.getByText(/Receita Operacional Líquida/));
  expect(screen.getAllByRole('checkbox', { name: 'Conta 1' })[0]).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Conta 2' })).toBeChecked();
});
