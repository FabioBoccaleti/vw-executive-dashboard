import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ContasSimulacaoAudiTab } from '@/components/EbitdaDashboard/ContasSimulacaoAudiTab';

const mocks = vi.hoisted(() => ({
  saved: [] as string[],
  save: vi.fn(async (accounts: string[]) => { mocks.saved = [...accounts]; }),
}));

vi.mock('@/components/EbitdaDashboard/ebitdaInfluenciaAudiStorage', () => ({
  loadInfluenciaAudiDF: vi.fn(async () => null),
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  loadSimulatedAudiAccountGroups: vi.fn(async () => [
    { label: 'Receita Operacional Líquida', accounts: ['Conta 1', 'Conta 2'] },
    { label: 'Despesas com Pessoal', accounts: ['Conta 1'] },
  ]),
  loadSimulatedAudiExcludedAccounts: vi.fn(async () => [...mocks.saved]),
  saveSimulatedAudiExcludedAccounts: mocks.save,
}));

beforeEach(() => {
  mocks.saved = [];
  mocks.save.mockClear();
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
