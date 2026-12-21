import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DespesasFinanceiraAudiSimuladaTab } from '@/components/EbitdaDashboard/DespesasFinanceiraAudiSimuladaTab';

const mocks = vi.hoisted(() => ({
  loadAudiDepartment: vi.fn(async () => ({ contas: [], subtotal: 0 })),
  loadVwDepartment: vi.fn(async () => ({
    contas: [{ conta: '5.1 - Financeira VW', valor: 50 }],
    subtotal: 50,
  })),
  saveAudiRule: vi.fn(async () => undefined),
  saveVwRule: vi.fn(async () => undefined),
}));

vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  loadSimulatedAudiFinancialAccounts: vi.fn(async () => []),
  loadSimulatedAudiFinanceDepartment: mocks.loadAudiDepartment,
}));
vi.mock('@/components/EbitdaDashboard/ebitdaInfluenciaAudiStorage', () => ({
  loadInfluenciaAudiDF: vi.fn(async () => ({ targetField: '', sign: -1 })),
  saveInfluenciaAudiDF: mocks.saveAudiRule,
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoVwStorage', () => ({
  loadSimulatedVwFinanceDepartment: mocks.loadVwDepartment,
  loadSimulatedVwInfluenceRule: vi.fn(async () => ({ targetField: '', sign: -1 })),
  saveSimulatedVwInfluenceRule: mocks.saveVwRule,
}));
vi.mock('@/components/EbitdaDashboard/RegrasInfluenciaPanel', () => ({
  RegrasInfluenciaPanel: ({ ebitdaLabel, saveRule }: {
    ebitdaLabel: string;
    saveRule: (rule: { targetField: 'despVendas'; sign: -1 }) => Promise<void>;
  }) => (
    <button onClick={() => void saveRule({ targetField: 'despVendas', sign: -1 })}>{ebitdaLabel}</button>
  ),
}));

afterEach(cleanup);

it('loads VW financial departments and saves VW rules without touching Audi', async () => {
  const onRuleSaved = vi.fn();
  render(<DespesasFinanceiraAudiSimuladaTab brand="vw" onRuleSaved={onRuleSaved} />);
  expect(await screen.findByText('5.1 - Financeira VW')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Venda Direta' }));
  await waitFor(() => expect(mocks.loadVwDepartment).toHaveBeenLastCalledWith(new Date().getFullYear(), 'venda_direta'));
  fireEvent.click(screen.getByRole('button', { name: 'Ebitda Simulado VW' }));
  await waitFor(() => expect(onRuleSaved).toHaveBeenCalledWith({ targetField: 'despVendas', sign: -1 }));
  expect(mocks.saveVwRule).toHaveBeenCalled();
  expect(mocks.saveAudiRule).not.toHaveBeenCalled();
  expect(mocks.loadAudiDepartment).not.toHaveBeenCalled();
});
