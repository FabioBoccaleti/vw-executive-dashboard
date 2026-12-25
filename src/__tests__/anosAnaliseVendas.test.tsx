import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VendasAnalise } from '@/components/VendasBonificacoesDashboard/VendasAnalise';
import { PeliculasAnalise } from '@/components/VendasBonificacoesDashboard/PeliculasAnalise';
import { EsteticaAnalise } from '@/components/VendasBonificacoesDashboard/EsteticaAnalise';
import { SignDriveAnalise } from '@/components/VendasBonificacoesDashboard/SignDriveAnalise';
import { anosDisponiveisAnalise } from '@/components/VendasBonificacoesDashboard/anosAnalise';

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn(async (key: string) => key === 'estetica_cadastro_salarios_fixos' ? [{
    id: '1', nome: 'Colaborador', cargo: '', salarioFixo: '1.000,00',
    encargosProvisoes: '', planoSaude: '', valeTransporte: '',
  }] : null),
  kvSet: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/contexts/useAuth', () => ({
  useAuth: () => ({ isAdmin: () => true, canAccessVendasSub: () => true }),
}));
vi.mock('recharts', async importOriginal => ({
  ...await importOriginal<typeof import('recharts')>(),
  ResponsiveContainer: () => null,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('anos nos filtros de análise de vendas', () => {
  it.each([
    ['Blindagem', () => <VendasAnalise rows={[]} />, true],
    ['Películas', () => <PeliculasAnalise rows={[]} />, true],
    ['Estética', () => <EsteticaAnalise rows={[]} />, true],
    ['Sign&Drive', () => <SignDriveAnalise rows={[{
      id: '1', dataRegistro: '', dataVenda: '01/12/2025', numeroPedido: '', cliente: '',
      tipoVenda: 'Venda', veiculo: '', chassi: '', placa: '', vendedor: '',
      valorContrato: '1000', comissaoEntrega: '', comissaoVenda: '', totalComissoesBruta: '',
      pctRentabilidadeBruta: '', impostosComissao: '', totalComissaoLiquida: '',
      pctRentabilidadeLiquida: '', dataEntrega: '', nfComissao: '', situacaoComissao: '',
      situacaoComissaoVendedor: '',
    }]} />, false],
  ])('permite selecionar os novos anos em %s', async (_modulo, renderView, temComparativo) => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(renderView());
    const yearSelect = screen.getAllByRole('combobox')[0];
    expect(yearSelect).toHaveValue('2026');
    for (const year of ['2027', '2028', '2029']) {
      expect(within(yearSelect).getByRole('option', { name: year })).toBeInTheDocument();
      fireEvent.change(yearSelect, { target: { value: year } });
      expect(yearSelect).toHaveValue(year);
    }
    if (temComparativo) {
      const yearSelects = screen.getAllByRole('combobox').filter(select =>
        within(select).queryByRole('option', { name: '2027' })
        && within(select).queryByRole('option', { name: '2029' }),
      );
      expect(yearSelects).toHaveLength(2);
      fireEvent.change(yearSelects[1], { target: { value: '2028' } });
      expect(yearSelects[1]).toHaveValue('2028');
    }
  });

  it('mantém os anos dos registros e evita opções duplicadas', () => {
    expect(anosDisponiveisAnalise([2021, 2028, 2031, 2021], 2028))
      .toEqual([2021, 2027, 2028, 2029, 2031]);
  });

  it('não soma salários de anos sem dados ao selecionar Todos em Estética', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<EsteticaAnalise rows={[]} />);
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'Todos' } });
    await waitFor(() => {
      const salario = screen.getAllByText('Salários Fixo')[0].parentElement;
      expect(salario).toHaveTextContent('R$ 1.000');
    });
  });
});
