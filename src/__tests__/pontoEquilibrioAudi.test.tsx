import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PontoEquilibrioAudi } from '@/components/EbitdaDashboard/PontoEquilibrioAudi';

const mocks = vi.hoisted(() => ({
  loadAllocation: vi.fn(async () => ({})),
  loadInclusions: vi.fn(async () => ({ custoOperacionalReceita: true })),
  saveAllocation: vi.fn(async () => undefined),
  saveInclusions: vi.fn(async () => undefined),
  loadInputs: vi.fn(async () => ({
    departments: {
      novos: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -120 },
      direta: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -10, variableExpenses: -20 },
      usados: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -120 },
      pecas: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -10 },
      oficina: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -10 },
      funilaria: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -10 },
      adm: { revenue: 0, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: 0, variableExpenses: 0 },
    },
    unclassifiedAccounts: [],
  })),
}));

vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  calculateSimulatedVwBreakEven: vi.fn(() => ({
    departments: {
      novos: { ownBreakEven: null, allocatedBreakEven: null },
      direta: { ownBreakEven: 12.5, allocatedBreakEven: null },
      usados: { ownBreakEven: null, allocatedBreakEven: null },
      pecas: { ownBreakEven: 100, allocatedBreakEven: null },
      oficina: { ownBreakEven: 100, allocatedBreakEven: null },
      funilaria: { ownBreakEven: 100, allocatedBreakEven: null },
    },
    generalBreakEven: null, allocationTotal: 0, allocationComplete: false,
  })),
  calculateSimulatedAudiBreakEven: vi.fn(() => ({
    departments: {
      novos: { ownBreakEven: null, allocatedBreakEven: null },
      usados: { ownBreakEven: null, allocatedBreakEven: null },
      pecas: { ownBreakEven: 100, allocatedBreakEven: null },
      oficina: { ownBreakEven: 100, allocatedBreakEven: null },
      funilaria: { ownBreakEven: 100, allocatedBreakEven: null },
    },
    generalBreakEven: null,
    allocationTotal: 0,
    allocationComplete: false,
  })),
  initializeSimulatedAudiAccountNatures: vi.fn(async () => ({})),
  loadSimulatedAudiAdminAllocation: mocks.loadAllocation,
  loadSimulatedAudiBreakEvenInclusions: mocks.loadInclusions,
  loadSimulatedAudiBreakEvenInputs: mocks.loadInputs,
  saveSimulatedAudiAdminAllocation: mocks.saveAllocation,
  saveSimulatedAudiBreakEvenInclusions: mocks.saveInclusions,
  isSimulatedAudiAdminAllocationComplete: vi.fn(() => false),
  isSimulatedVwAdminAllocationComplete: vi.fn((allocation: Record<string, number>) =>
    Object.values(allocation).reduce((total, value) => total + value, 0) === 100),
  normalizeSimulatedAudiAdminAllocation: vi.fn(),
  normalizeSimulatedVwAdminAllocation: vi.fn((allocation: Record<string, number>) => allocation),
  SIMULATED_AUDI_BREAK_EVEN_GROUPS: [
    { field: 'custoOperacionalReceita', label: '(-) Custo Operacional da Receita', includedByDefault: true },
  ],
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoVwStorage', () => ({
  initializeSimulatedVwAccountNatures: vi.fn(async () => ({})),
}));

it('explains that no break-even exists when a department has negative contribution margin', async () => {
  render(
    <PontoEquilibrioAudi
      year={2026}
      month={11}
      sourceDataVersion={0}
      influenceRule={null}
      excludedRevendas={[]}
      excludedAccounts={[]}
    />,
  );

  expect(await screen.findAllByText('Sem P.E. (margem não positiva)')).toHaveLength(2);
});

it('prints the same break-even results and allocation status as the screen', async () => {
  const printTarget = document.createElement('div');
  const onLoadingChange = vi.fn();
  document.body.appendChild(printTarget);
  const { container, unmount } = render(
    <PontoEquilibrioAudi
      year={2026}
      month={11}
      sourceDataVersion={0}
      influenceRule={null}
      excludedRevendas={[]}
      excludedAccounts={[]}
      printTarget={printTarget}
      onLoadingChange={onLoadingChange}
    />,
  );

  await within(printTarget).findByText('P.E. geral incluindo Administração');
  expect(onLoadingChange.mock.calls.map(([loading]) => loading)).toEqual([true, false]);
  const screenRows = within(container).getAllByRole('row').map(row => row.textContent);
  const printRows = within(printTarget).getAllByRole('row').map(row => row.textContent);
  expect(printRows).toEqual(screenRows);
  expect(within(printTarget).getAllByText('Sem P.E. (margem não positiva)')).toHaveLength(2);
  expect(within(printTarget).getAllByText('Configure um rateio de 100%')).toHaveLength(5);
  unmount();
  printTarget.remove();
});

it('inclui Venda Direta no cálculo e na impressão do P.E. VW', async () => {
  const printTarget = document.createElement('div');
  document.body.appendChild(printTarget);
  const { unmount } = render(
    <PontoEquilibrioAudi brand="vw" year={2026} month={11} sourceDataVersion={0} influenceRule={null}
      excludedRevendas={[]} excludedAccounts={[]} printTarget={printTarget} />,
  );
  expect(await within(printTarget).findByText('Venda Direta')).toBeInTheDocument();
  expect(within(printTarget).getByText(/12,50/)).toBeInTheDocument();
  expect(mocks.loadInputs).toHaveBeenLastCalledWith(2026, 11, {}, expect.anything(), null, [], [], [], 'vw');
  unmount();
  printTarget.remove();
});

it('salva rateio e grupos do P.E. no cadastro VW', async () => {
  mocks.saveAllocation.mockClear();
  mocks.saveInclusions.mockClear();
  render(<PontoEquilibrioAudi brand="vw" year={2026} month={11} sourceDataVersion={0} influenceRule={null}
    excludedRevendas={[]} excludedAccounts={[]} />);
  await screen.findByText('P.E. geral incluindo Administração');
  fireEvent.click(screen.getByText('Configurar rateio da Administração entre departamentos'));
  fireEvent.change(screen.getByLabelText('Percentual da Administração para Venda Direta'), { target: { value: '100' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar rateio' }));
  await waitFor(() => expect(mocks.saveAllocation).toHaveBeenCalledWith({ direta: 100 }, 'vw'));
  fireEvent.click(screen.getByText('Escolher grupos considerados no Ponto de Equilíbrio'));
  fireEvent.click(screen.getByLabelText('(-) Custo Operacional da Receita'));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar grupos' }));
  await waitFor(() => expect(mocks.saveInclusions).toHaveBeenCalledWith({ custoOperacionalReceita: false }, 'vw'));
});

afterEach(cleanup);
