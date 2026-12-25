import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { kvGet } from '@/lib/kvClient';
import { DespesasAdministracaoDashboard } from '@/components/DespesasAdministracaoDashboard';
import { DespesasDeptoAudiDashboard } from '@/components/DespesasDeptoAudiDashboard';
import { DespesasDeptoVwDashboard } from '@/components/DespesasDeptoVwDashboard';
import { IEODashboard } from '@/components/IEODashboard';
import { BaseGerencialDashboard } from '@/components/BaseGerencialDashboard';

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvSet: vi.fn().mockResolvedValue(true),
  kvKeys: vi.fn().mockResolvedValue([]),
  kvDelete: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/components/BaseGerencialDashboard/baseGerencialStorage', async importOriginal => ({
  ...await importOriginal<typeof import('@/components/BaseGerencialDashboard/baseGerencialStorage')>(),
  initializeBaseGerencialSimulation: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('anos nas importações do Demonstrativo de Resultados', () => {
  it.each([
    ['Despesas na Administração', 'despesas_adm', () => <DespesasAdministracaoDashboard onChangeBrand={vi.fn()} />],
    ['Despesas Audi', 'despesas_depto_audi', () => <DespesasDeptoAudiDashboard onChangeBrand={vi.fn()} />],
    ['Despesas VW', 'despesas_depto_vw', () => <DespesasDeptoVwDashboard onChangeBrand={vi.fn()} />],
    ['IEO', 'ieo', () => <IEODashboard onChangeBrand={vi.fn()} />],
    ['Base Gerencial', 'basege', () => <BaseGerencialDashboard onChangeBrand={vi.fn()} />],
    ['Simulação do Gerencial', 'basegesim', () => <BaseGerencialDashboard storageScope="simulacao" onChangeBrand={vi.fn()} />],
  ])('seleciona a competência de importação em %s', async (_label, prefix, element) => {
    render(element());
    fireEvent.click(await screen.findByRole('button', { name: 'Importar Dados' }));
    const select = (await screen.findAllByRole('combobox')).find(input =>
      within(input).queryByRole('option', { name: '2029' }),
    );
    expect(select).toBeDefined();
    if (!select) throw new Error('Seletor de ano não encontrado');
    for (const year of [2027, 2028, 2029]) {
      expect(within(select).getByRole('option', { name: String(year) })).toBeInTheDocument();
      fireEvent.change(select, { target: { value: String(year) } });
      expect(select).toHaveValue(String(year));
      await waitFor(() => expect(vi.mocked(kvGet).mock.calls.some(([key]) =>
        key.startsWith(`${prefix}:${year}:`),
      )).toBe(true));
    }
  }, 15000);
});
