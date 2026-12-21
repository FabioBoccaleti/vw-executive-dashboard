import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PontoEquilibrioAudi } from '@/components/EbitdaDashboard/PontoEquilibrioAudi';

const mocks = vi.hoisted(() => ({
  loadAllocation: vi.fn(async () => ({})),
  loadInclusions: vi.fn(async () => ({ custoOperacionalReceita: true })),
  loadInputs: vi.fn(async () => ({
    departments: {
      novos: { revenue: 100, variableOperatingRevenue: 0, fixedOperatingRevenue: 0, fixedExpenses: -50, variableExpenses: -120 },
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
  saveSimulatedAudiAdminAllocation: vi.fn(),
  saveSimulatedAudiBreakEvenInclusions: vi.fn(),
  isSimulatedAudiAdminAllocationComplete: vi.fn(() => false),
  normalizeSimulatedAudiAdminAllocation: vi.fn(),
  SIMULATED_AUDI_BREAK_EVEN_GROUPS: [
    { field: 'custoOperacionalReceita', label: '(-) Custo Operacional da Receita', includedByDefault: true },
  ],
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

afterEach(cleanup);
