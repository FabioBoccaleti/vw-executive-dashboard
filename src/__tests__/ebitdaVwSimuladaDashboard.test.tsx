import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EbitdaVwSimuladaDashboard } from '@/components/EbitdaDashboard/EbitdaVwSimuladaDashboard';
import { VwDreTab } from '@/components/ResumoDREDashboard/VwDreTab';

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(async () => undefined),
  latest: vi.fn(async () => ({ year: new Date().getFullYear(), month: 11 })),
  loadRows: vi.fn(async () => Array(12).fill(null)),
  initializeInfluence: vi.fn(async () => undefined),
  loadRule: vi.fn(async () => ({ targetField: '', sign: -1 as const, zeroedLines: [] })),
  savedRevendas: [] as string[],
  loadRevendas: vi.fn(async () => [{ id: '1', name: 'VW Centro' }]),
  loadExcludedAccounts: vi.fn(async () => ['5.1 - Excluída']),
  loadExcludedRevendas: vi.fn(async () => [...mocks.savedRevendas]),
  saveRevendas: vi.fn(async (revendas: string[]) => { mocks.savedRevendas = [...revendas]; }),
  loadAdjustments: vi.fn(async (_year: number, _month: number, _brand: 'vw'): Promise<{
    department: 'direta'; field: 'custoOperacionalReceita'; accountId: string; percentage: number;
  }[]> => []),
  loadDetails: vi.fn(async () => [{ account: '3.1 - Custo', value: -100 }]),
  applyAdjustments: vi.fn(async row => row),
}));

vi.mock('@/components/BaseGerencialDashboard/baseGerencialStorage', () => ({
  initializeBaseGerencialSimulation: mocks.initialize,
}));
vi.mock('@/components/BaseGerencialDashboard/baseGerencialDataProcessor', () => ({
  getBaseGerencialAccountId: (account: string) => account.split(' - ')[0],
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  detectLatestSimulatedAudiDrePeriod: mocks.latest,
  loadSimulatedAudiDreAccountAdjustments: mocks.loadAdjustments,
  saveSimulatedAudiDreAccountAdjustments: vi.fn(),
  loadSimulatedAudiDreAccountDetails: mocks.loadDetails,
  applySimulatedVwDreAccountAdjustmentsToRow: mocks.applyAdjustments,
}));
vi.mock('@/components/EbitdaDashboard/AjustesDreSimuladaPanel', () => ({
  AjustesDreSimuladaControls: ({ departments }: { departments: { label: string }[] }) => (
    <div>Ajustes: {departments.map(department => department.label).join(', ')}</div>
  ),
}));
vi.mock('@/components/EbitdaDashboard/PontoEquilibrioAudi', () => ({
  PontoEquilibrioAudi: () => <div>Ponto de Equilíbrio VW</div>,
}));
vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoVwStorage', () => ({
  loadSimulatedVwDreRows: mocks.loadRows,
  initializeInfluenciaVwSimulation: mocks.initializeInfluence,
  loadSimulatedVwInfluenceRule: mocks.loadRule,
  computeSimulatedVwFinanceByDreDepartment: vi.fn(),
  loadSimulatedVwRevendas: mocks.loadRevendas,
  loadSimulatedVwExcludedAccounts: mocks.loadExcludedAccounts,
  loadSimulatedVwExcludedRevendas: mocks.loadExcludedRevendas,
  saveSimulatedVwExcludedRevendas: mocks.saveRevendas,
}));
vi.mock('@/components/ResumoDREDashboard/VwDreTab', () => ({
  VwDreTab: vi.fn(() => <div>Conteúdo da DRE VW</div>),
}));
vi.mock('@/components/EbitdaDashboard/ContasSimulacaoAudiTab', () => ({
  ContasSimulacaoAudiTab: () => <div>Contas da Simulação VW</div>,
}));

afterEach(cleanup);

it('opens the latest simulated period using VW rows in read-only mode', async () => {
  render(<EbitdaVwSimuladaDashboard />);
  expect(await screen.findByText('Conteúdo da DRE VW')).toBeInTheDocument();
  const props = vi.mocked(VwDreTab).mock.lastCall?.[0];
  expect(props).toMatchObject({
    year: new Date().getFullYear(),
    month: 11,
    readOnly: true,
    hideAjustes: true,
    dataSourceLabel: 'Fonte: Simulação do Gerencial',
    printTitle: 'DRE Real',
  });
  await props?.sourceRows?.(2026);
  expect(mocks.loadRows).toHaveBeenCalledWith(2026, [], ['5.1 - Excluída']);
});

it('applies VW dealership exclusions only after saving and restores them on re-entry', async () => {
  mocks.savedRevendas = [];
  mocks.saveRevendas.mockClear();
  const firstView = render(<EbitdaVwSimuladaDashboard />);
  const revenda = await screen.findByRole('checkbox', { name: /1 — VW Centro/ });
  fireEvent.click(revenda);
  expect(mocks.saveRevendas).not.toHaveBeenCalled();
  const before = vi.mocked(VwDreTab).mock.lastCall?.[0];
  await before?.sourceRows?.(2026);
  expect(mocks.loadRows).toHaveBeenLastCalledWith(2026, [], ['5.1 - Excluída']);
  fireEvent.click(screen.getByRole('button', { name: 'Salvar exclusões' }));
  await waitFor(() => expect(mocks.saveRevendas).toHaveBeenCalledWith(['1']));
  await waitFor(async () => {
    const after = vi.mocked(VwDreTab).mock.lastCall?.[0];
    await after?.sourceRows?.(2026);
    expect(mocks.loadRows).toHaveBeenLastCalledWith(2026, ['1'], ['5.1 - Excluída']);
  });

  firstView.unmount();
  render(<EbitdaVwSimuladaDashboard />);
  expect(await screen.findByRole('checkbox', { name: /1 — VW Centro/ })).toBeChecked();
});

it('abre a DRE Simulada com ajustes VW e Venda Direta, sem alterar a DRE Real', async () => {
  mocks.savedRevendas = [];
  mocks.loadAdjustments.mockClear();
  render(<EbitdaVwSimuladaDashboard />);
  await screen.findByText('Conteúdo da DRE VW');
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'DRE Simulada' }), { button: 0, ctrlKey: false });
  expect(await screen.findByText(/Ajustes:.*Venda Direta/)).toBeInTheDocument();
  expect(mocks.loadAdjustments).toHaveBeenCalledWith(new Date().getFullYear(), 11, 'vw');
  expect(vi.mocked(VwDreTab).mock.lastCall?.[0].printTitle).toBe('DRE Simulada');
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'DRE Real' }), { button: 0, ctrlKey: false });
  expect(vi.mocked(VwDreTab).mock.lastCall?.[0].printTitle).toBe('DRE Real');
});

it('não exibe uma simulação sem ajustes quando o carregamento falha e permite tentar novamente', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.loadAdjustments.mockRejectedValueOnce(new Error('KV indisponível'));
  render(<EbitdaVwSimuladaDashboard />);
  await screen.findByText('Conteúdo da DRE VW');
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'DRE Simulada' }), { button: 0, ctrlKey: false });
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os ajustes');
  expect(screen.queryByText('Conteúdo da DRE VW')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText(/Ajustes:.*Venda Direta/)).toBeInTheDocument();
  log.mockRestore();
});

it('mostra detalhes simulados com o ajuste do mês e preserva os valores reais', async () => {
  mocks.loadAdjustments.mockImplementation(async (_year, selectedMonth) => selectedMonth === 11
    ? [{ department: 'direta', field: 'custoOperacionalReceita', accountId: '3.1', percentage: 20 }]
    : [{ department: 'direta', field: 'custoOperacionalReceita', accountId: '3.1', percentage: 50 }]);
  render(<EbitdaVwSimuladaDashboard />);
  await screen.findByText('Conteúdo da DRE VW');
  const realDetails = vi.mocked(VwDreTab).mock.lastCall?.[0].accountDetails;
  expect(await realDetails?.(2026, 11, 'direta', 'custoOperacionalReceita')).toEqual([{ account: '3.1 - Custo', value: -100 }]);
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'DRE Simulada' }), { button: 0, ctrlKey: false });
  await screen.findByText(/Ajustes:.*Venda Direta/);
  const simulatedDetails = vi.mocked(VwDreTab).mock.lastCall?.[0].accountDetails;
  expect(await simulatedDetails?.(new Date().getFullYear(), 11, 'direta', 'custoOperacionalReceita')).toEqual([{ account: '3.1 - Custo', value: -120 }]);
  expect(await simulatedDetails?.(2026, 10, 'direta', 'custoOperacionalReceita')).toEqual([{ account: '3.1 - Custo', value: -150 }]);
  mocks.loadAdjustments.mockImplementation(async () => []);
});
