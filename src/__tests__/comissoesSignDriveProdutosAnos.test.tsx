import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComissoesSignDriveProdutosPage } from '@/components/FolhaPagamentoDashboard/ComissoesSignDriveProdutosPage';
import type { AssinaturaRow } from '@/components/VendasBonificacoesDashboard/assinaturaStorage';

const { storage } = vi.hoisted(() => ({ storage: new Map<string, unknown>() }));

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn(async (key: string) => storage.get(key) ?? null),
  kvSet: vi.fn(async (key: string, value: unknown) => { storage.set(key, value); return true; }),
}));
vi.mock('@/contexts/useAuth', () => ({ useAuth: () => ({ session: { username: 'teste' } }) }));
vi.mock('@/lib/authClient', () => ({
  apiLogin: vi.fn().mockResolvedValue({ session: { name: 'Teste' } }),
}));

const years = [2027, 2028, 2029];

function registro(year: number): AssinaturaRow {
  return {
    id: String(year), dataRegistro: '', dataVenda: `${year}-12-01`, numeroPedido: '',
    cliente: `Cliente ${year}`, tipoVenda: 'Produto', veiculo: '', chassi: '', placa: '',
    vendedor: `Vendedor ${year}`, valorContrato: '1000', comissaoEntrega: '', comissaoVenda: '',
    totalComissoesBruta: '', pctRentabilidadeBruta: '', impostosComissao: '',
    totalComissaoLiquida: '100', pctRentabilidadeLiquida: '', dataEntrega: `${year}-12-10`,
    nfComissao: '', situacaoComissao: '', situacaoComissaoVendedor: 'Pago',
    dataPagamentoComissaoVendedor: `${year}-12-15`, estimativaComissaoVendedor: '20',
  };
}

function selecionarAno(year: number) {
  const select = screen.getByRole('combobox');
  expect(within(select).getByRole('option', { name: String(year) })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: String(year) } });
  expect(select).toHaveValue(String(year));
}

beforeEach(() => {
  storage.clear();
  storage.set('signdrive_registros', years.map(registro));
  vi.setSystemTime(new Date(2026, 11, 25));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('anos em comissões Sign&Drive e Produtos', () => {
  it('filtra os demonstrativos pagos e mostra a competência selecionada', async () => {
    render(<ComissoesSignDriveProdutosPage onBack={vi.fn()} />);
    await screen.findByText(/Nenhuma comissão pendente ou paga em Dezembro de 2026/);
    const select = screen.getByRole('combobox');
    expect(within(select).getAllByRole('option').map(option => option.textContent))
      .toEqual(['2029', '2028', '2027', '2026', '2025', '2024', '2023', '2022']);
    for (const year of years) {
      selecionarAno(year);
      const vendedor = screen.getByRole('button', { name: new RegExp(`Vendedor ${year}`) });
      for (const other of years.filter(value => value !== year)) {
        expect(screen.queryByText(`Vendedor ${other}`)).not.toBeInTheDocument();
      }
      fireEvent.click(vendedor);
      expect(screen.getByText(`Cliente ${year}`)).toBeInTheDocument();
      expect(screen.getByText(`Dezembro de ${year}`)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Voltar à lista' }));
      fireEvent.click(screen.getByRole('button', { name: 'Ano todo' }));
      expect(screen.getByText(`Ano ${year}`)).toBeInTheDocument();
      expect(screen.getByText(`Vendedor ${year}`)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Dez' }));
    }
  }, 15000);

  it('grava assinaturas na competência de cada ano', async () => {
    render(<ComissoesSignDriveProdutosPage onBack={vi.fn()} />);
    await screen.findByText(/Nenhuma comissão pendente ou paga em Dezembro de 2026/);
    for (const year of years) {
      selecionarAno(year);
      fireEvent.click(screen.getByRole('button', { name: 'Assinar todos' }));
      fireEvent.change(screen.getByPlaceholderText('Senha'), { target: { value: 'senha' } });
      const buttons = screen.getAllByRole('button', { name: 'Assinar todos' });
      fireEvent.click(buttons[buttons.length - 1]);
      await waitFor(() => expect(storage.get('signdrive_comissoes_assinaturas')).toMatchObject({
        [`${year}-12`]: { [`Vendedor ${year}`]: { assinaturas: { financeiro: { username: 'teste' } } } },
      }));
      await waitFor(() => expect(screen.queryByPlaceholderText('Senha')).not.toBeInTheDocument());
    }
  }, 15000);

  it('mantém o período compartilhado no Sign&Drive e independente em Produtos', async () => {
    render(<ComissoesSignDriveProdutosPage onBack={vi.fn()} />);
    await screen.findByText(/Nenhuma comissão pendente ou paga em Dezembro de 2026/);
    selecionarAno(2027);
    fireEvent.click(screen.getByRole('button', { name: 'Resumo' }));
    expect(screen.getByText('Resumo — Sign&Drive')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveValue('2027');
    fireEvent.click(screen.getByRole('button', { name: 'Produtos' }));
    expect(screen.getByRole('combobox')).toHaveValue('2026');
    for (const year of years) selecionarAno(year);
    fireEvent.click(screen.getByRole('button', { name: 'Sign&Drive' }));
    expect(screen.getByRole('combobox')).toHaveValue('2027');
    fireEvent.click(screen.getByRole('button', { name: 'Demonstrativo' }));
    expect(await screen.findByText('Vendedor 2027')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Produtos' }));
    expect(screen.getByRole('combobox')).toHaveValue('2029');
  });
});
