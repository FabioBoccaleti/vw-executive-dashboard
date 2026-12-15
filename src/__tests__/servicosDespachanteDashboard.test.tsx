import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ServicosDespachanteDashboard } from '../components/VendasBonificacoesDashboard/ServicosDespachante';

vi.mock('@/contexts/useAuth', () => ({
  useAuth: () => ({ canAccessVendasSub: () => true, isAdmin: () => false }),
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/storage', () => ({
  deleteDespachanteWeek: vi.fn(),
  listDespachanteWeeks: vi.fn().mockResolvedValue([]),
  setDespachanteWeek: vi.fn(),
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/parse', () => ({
  parseDespachanteWorkbook: vi.fn(),
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/DadosTab', () => ({
  DadosTab: () => <div>Dados da semana</div>,
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/ConsolidadoTab', () => ({
  ConsolidadoTab: () => <div>Consolidado do mês</div>,
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/RecebimentoTab', () => ({
  RecebimentoTab: () => <div>Controle de recebimento</div>,
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroServicoDespachanteTab', () => ({
  CadastroServicoDespachanteTab: () => <div>Cadastro de serviços</div>,
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroAliquotaImpostoTab', () => ({
  CadastroAliquotaImpostoTab: () => <div>Cadastro de alíquotas</div>,
}));

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroVendedorTab', () => ({
  CadastroVendedorTab: () => <div>Cadastro de vendedores</div>,
}));

describe('abas do painel de serviços de despachante', () => {
  it('mostra e seleciona a aba Resultado das Vendas sem conteúdo operacional', () => {
    render(<ServicosDespachanteDashboard onBack={vi.fn()} />);

    const resultadoVendas = screen.getByRole('button', { name: 'Resultado das Vendas' });
    fireEvent.click(resultadoVendas);

    expect(resultadoVendas.className).toContain('bg-violet-600');
    expect(screen.queryByText('Semana:')).toBeNull();
    expect(screen.queryByText('Ano')).toBeNull();
  });

  it('agrupa os três cadastros na aba Cadastro e preserva as abas de operação', () => {
    render(<ServicosDespachanteDashboard onBack={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Importação' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastro' }));

    const tablist = screen.getByRole('tablist', { name: 'Cadastros de Serviços de Despachante' });
    expect(within(tablist).getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'Cadastro Serviço Despachante',
      'Alíquota de imposto',
      'Cadastro Vendedor',
    ]);
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Cadastro de serviços');
    expect(screen.queryByRole('button', { name: 'Novos (0km)' })).toBeNull();

    fireEvent.click(within(tablist).getByRole('tab', { name: 'Alíquota de imposto' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Cadastro de alíquotas');

    fireEvent.click(within(tablist).getByRole('tab', { name: 'Cadastro Vendedor' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Cadastro de vendedores');
  });
});
