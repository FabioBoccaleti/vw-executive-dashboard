import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { AudiDreTab } from '@/components/ResumoDREDashboard/AudiDreTab';
import { DreAudiSimuladaTab } from '@/components/EbitdaDashboard/DreAudiSimuladaTab';

const mocks = vi.hoisted(() => ({
  savedExcludedRevendas: [] as string[],
  savedExcludedAccounts: [] as string[],
  loadRows: vi.fn(async () => Array(12).fill(null)),
  refreshRows: vi.fn(async () => Array(12).fill(null)),
  loadRevendas: vi.fn(async () => [
    { id: '4', name: 'SORANA AUDI' },
    { id: '5', name: 'SORANA PINHEIROS' },
  ]),
  saveExcludedRevendas: vi.fn(async (revendas: string[]) => {
    mocks.savedExcludedRevendas = [...revendas];
  }),
  loadExcludedRevendas: vi.fn(async () => [...mocks.savedExcludedRevendas]),
  loadAdjustments: vi.fn(async () => []),
}));

vi.mock('@/components/ResumoDREDashboard/AudiDreTab', () => ({
  AudiDreTab: vi.fn(() => null),
}));

vi.mock('@/components/EbitdaDashboard/ebitdaInfluenciaAudiStorage', () => ({
  loadInfluenciaAudiDF: vi.fn(async () => null),
  makeInfluenciaAudiOverlay: vi.fn(),
}));

vi.mock('@/components/EbitdaDashboard/ebitdaSimulacaoAudiStorage', () => ({
  computeSimulatedAudiFinanceByDreDepartment: vi.fn(async () => ({
    novos: 0, usados: 0, pecas: 0, oficina: 0, funilaria: 0, adm: 0,
  })),
  detectLatestSimulatedAudiDrePeriod: vi.fn(async () => ({ year: 2026, month: 11 })),
  loadSimulatedAudiExcludedAccounts: vi.fn(async () => [...mocks.savedExcludedAccounts]),
  loadSimulatedAudiExcludedRevendas: mocks.loadExcludedRevendas,
  loadSimulatedAudiDreAccountAdjustments: mocks.loadAdjustments,
  loadSimulatedAudiDreAccountDetails: vi.fn(async () => []),
  saveSimulatedAudiDreAccountAdjustments: vi.fn(async () => undefined),
  loadSimulatedAudiDreRows: mocks.loadRows,
  refreshSimulatedAudiDreRows: mocks.refreshRows,
  loadSimulatedAudiRevendas: mocks.loadRevendas,
  saveSimulatedAudiExcludedRevendas: mocks.saveExcludedRevendas,
}));

afterEach(cleanup);

beforeEach(() => {
  mocks.savedExcludedRevendas = [];
  mocks.savedExcludedAccounts = [];
  vi.mocked(AudiDreTab).mockClear();
  mocks.loadRows.mockClear();
  mocks.refreshRows.mockClear();
  mocks.loadRevendas.mockClear();
  mocks.saveExcludedRevendas.mockClear();
  mocks.loadExcludedRevendas.mockClear();
});

it('loads the saved account exclusions into the DRE source', async () => {
  mocks.savedExcludedAccounts = ['Conta 1'];
  render(<DreAudiSimuladaTab />);
  await waitFor(() => expect(latestAudiDreProps().revendas).toHaveLength(2));
  await act(async () => { await latestAudiDreProps().sourceRows?.(2026); });
  expect(mocks.loadRows).toHaveBeenLastCalledWith(2026, [], ['Conta 1']);
});

it('refreshes and persists only the selected year and month', async () => {
  const { getByRole } = render(<DreAudiSimuladaTab />);
  await waitFor(() => expect(latestAudiDreProps().revendas).toHaveLength(2));
  const sourceRowsVersion = latestAudiDreProps().sourceRowsVersion ?? 0;
  const footer = latestAudiDreProps().resumoFooter?.(null, vi.fn());

  fireEvent.click(getByRole('button', { name: 'Atualizar dados' }));

  await waitFor(() => expect(mocks.refreshRows).toHaveBeenCalledWith(2026, 11, [], []));
  await waitFor(() => expect(mocks.loadRevendas).toHaveBeenLastCalledWith({ forceRefresh: true }));
  await waitFor(() => expect(latestAudiDreProps().sourceRowsVersion).toBe(sourceRowsVersion + 1));
  expect(latestAudiDreProps().resumoFooter?.(null, vi.fn())).toMatchObject({
    props: { sourceDataVersion: sourceRowsVersion + 1 },
  });
  expect(footer).toMatchObject({ props: { sourceDataVersion: sourceRowsVersion } });
});

it.each([
  { simulated: false, title: 'DRE Real' },
  { simulated: true, title: 'DRE Simulada' },
])('identifies the printable report and passes the matching adjustments ($title)', async ({ simulated, title }) => {
  render(<DreAudiSimuladaTab simulated={simulated} />);
  await waitFor(() => expect(latestAudiDreProps().printTitle).toBe(title));
  if (simulated) await waitFor(() => expect(mocks.loadAdjustments).toHaveBeenCalled());
  expect(latestAudiDreProps().resumoFooter?.(null, vi.fn())).toMatchObject({
    props: { accountAdjustments: simulated ? [] : undefined, printTarget: null },
  });
});

type AudiDreProps = Parameters<typeof AudiDreTab>[0];

function latestAudiDreProps(): AudiDreProps {
  const calls = vi.mocked(AudiDreTab).mock.calls;
  return calls[calls.length - 1][0];
}

it('applies revenda exclusions only after saving and restores them on re-entry', async () => {
  const firstView = render(<DreAudiSimuladaTab />);
  await waitFor(() => expect(latestAudiDreProps().revendas).toHaveLength(2));

  const initialProps = latestAudiDreProps();
  const initialSourceRows = initialProps.sourceRows;
  await act(async () => { await initialSourceRows?.(2026); });
  expect(mocks.loadRows).toHaveBeenLastCalledWith(2026, [], []);

  act(() => initialProps.onExcludedRevendaChange?.('4', true));
  act(() => latestAudiDreProps().onExcludedRevendaChange?.('5', true));
  const draftProps = latestAudiDreProps();
  expect(draftProps.excludedRevendas).toEqual(['4', '5']);
  expect(draftProps.hasUnsavedExcludedRevendas).toBe(true);
  expect(draftProps.sourceRows).toBe(initialSourceRows);
  expect(mocks.saveExcludedRevendas).not.toHaveBeenCalled();

  await act(async () => { await draftProps.onSaveExcludedRevendas?.(); });
  const savedProps = latestAudiDreProps();
  expect(mocks.saveExcludedRevendas).toHaveBeenCalledTimes(1);
  expect(mocks.saveExcludedRevendas).toHaveBeenCalledWith(['4', '5']);
  expect(savedProps.hasUnsavedExcludedRevendas).toBe(false);
  expect(savedProps.sourceRows).not.toBe(initialSourceRows);
  await act(async () => { await savedProps.sourceRows?.(2026); });
  expect(mocks.loadRows).toHaveBeenLastCalledWith(2026, ['4', '5'], []);

  firstView.unmount();
  render(<DreAudiSimuladaTab />);
  await waitFor(() => expect(latestAudiDreProps().excludedRevendas).toEqual(['4', '5']));
});

it('keeps the previous selection applied when saving fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.saveExcludedRevendas.mockRejectedValueOnce(new Error('Falha ao salvar'));
  render(<DreAudiSimuladaTab />);
  await waitFor(() => expect(latestAudiDreProps().revendas).toHaveLength(2));
  const sourceRows = latestAudiDreProps().sourceRows;
  act(() => latestAudiDreProps().onExcludedRevendaChange?.('4', true));

  await act(async () => { await latestAudiDreProps().onSaveExcludedRevendas?.(); });

  expect(latestAudiDreProps().sourceRows).toBe(sourceRows);
  expect(latestAudiDreProps().hasUnsavedExcludedRevendas).toBe(true);
  expect(mocks.savedExcludedRevendas).toEqual([]);
  vi.restoreAllMocks();
});
