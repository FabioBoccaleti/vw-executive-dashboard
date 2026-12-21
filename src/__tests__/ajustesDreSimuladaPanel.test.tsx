import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AjustesDreSimuladaPanel } from '@/components/EbitdaDashboard/AjustesDreSimuladaPanel';

const mocks = vi.hoisted(() => ({
  saveAdjustments: vi.fn(async () => undefined),
}));

vi.mock('@/components/BaseGerencialDashboard/baseGerencialDataProcessor', () => ({
  getBaseGerencialAccountId: (account: string) => account.split(' - ')[0],
}));
vi.mock('@/components/EbitdaDashboard/ebitdaInfluenciaStorage', () => ({
  DRE_TARGET_LINES: [
    { field: 'receitaOperacionalLiquida', label: 'Receita Operacional Líquida' },
    { field: 'custoOperacionalReceita', label: '(-) Custo Operacional da Receita' },
  ],
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  saveSimulatedAudiDreAccountAdjustments: mocks.saveAdjustments,
}));

it('applies one percentage to several selected accounts and saves it for the selected month', async () => {
  const departmentDetails = vi.fn(async () => [
    { account: '3.1.1 - Custo A', value: -100 },
    { account: '3.1.2 - Custo B', value: -200 },
  ]);
  const onSaved = vi.fn();
  render(
    <AjustesDreSimuladaPanel
      year={2026}
      month={11}
      departmentDetails={departmentDetails}
      adjustments={[]}
      onSaved={onSaved}
    />,
  );

  const accountA = await screen.findByRole('checkbox', { name: /3\.1\.1 - Custo A/ });
  const accountB = screen.getByRole('checkbox', { name: /3\.1\.2 - Custo B/ });
  fireEvent.click(accountA);
  fireEvent.click(accountB);
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajuste' }));

  await waitFor(() => {
    expect(mocks.saveAdjustments).toHaveBeenCalledWith(2026, 11, [
      { department: 'novos', field: 'custoOperacionalReceita', accountId: '3.1.1', percentage: 20 },
      { department: 'novos', field: 'custoOperacionalReceita', accountId: '3.1.2', percentage: 20 },
    ]);
  });
  expect(onSaved).toHaveBeenCalledWith([
    { department: 'novos', field: 'custoOperacionalReceita', accountId: '3.1.1', percentage: 20 },
    { department: 'novos', field: 'custoOperacionalReceita', accountId: '3.1.2', percentage: 20 },
  ]);
});

afterEach(cleanup);
