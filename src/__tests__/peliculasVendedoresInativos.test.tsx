import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { kvSet } from '@/lib/kvClient';
import { PeliculasVendedoresSection } from '@/components/CadastrosPage/sections/PeliculasVendedoresSection';
import { PeliculasVendedoresAcessoriosSection } from '@/components/CadastrosPage/sections/PeliculasVendedoresAcessoriosSection';
import { PeliculasDashboard } from '@/components/VendasBonificacoesDashboard/PeliculasDashboard';
import { createEmptyPeliculasRow, type PeliculasRow } from '@/components/VendasBonificacoesDashboard/peliculasStorage';

const { records } = vi.hoisted(() => ({ records: new Map<string, unknown>() }));

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn(async (key: string) => structuredClone(records.get(key) ?? null)),
  kvSet: vi.fn(async (key: string, value: unknown) => {
    records.set(key, structuredClone(value));
    return true;
  }),
}));
vi.mock('@/contexts/useAuth', () => ({
  useAuth: () => ({ isAdmin: () => true, canAccessVendasSub: () => true, session: null }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/VendasBonificacoesDashboard/PeliculasAnalise', () => ({ PeliculasAnalise: () => null }));
vi.mock('@/components/VendasBonificacoesDashboard/PeliculasDemonstrativo', () => ({ PeliculasDemonstrativo: () => null }));

const vendedoresKey = 'peliculas_cadastro_vendedores';
const acessoriosKey = 'peliculas_cadastro_vendedores_acessorios';
const rowsKey = 'peliculas_audi_rows';

beforeEach(() => {
  records.clear();
  vi.clearAllMocks();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  records.set(vendedoresKey, [
    { id: 'v1', nome: 'Vendedor antigo', cargo: 'Vendedor' },
    { id: 'v2', nome: 'Vendedor atual', cargo: 'Vendedor' },
  ]);
  records.set(acessoriosKey, [
    { id: 'a1', nome: 'Acessórios antigo' },
    { id: 'a2', nome: 'Acessórios atual' },
  ]);
  records.set('peliculas_cadastro_produtos', [{ id: 'p', nome: 'Película' }]);
  records.set('peliculas_cadastro_regras', [
    { cargo: 'Vendedor', tipoPremio: 'faixas', faixas: [{ de: '0', ate: '100', premio: '10' }] },
    { cargo: 'Vendedor de Acessórios', tipoPremio: 'faixas', faixas: [{ de: '0', ate: '100', premio: '5' }] },
  ]);
  records.set(rowsKey, [{
    ...createEmptyPeliculasRow(), id: 'venda', numeroOS: '123', chassi: 'ABC', codigoCliente: '1',
    nomeCliente: 'Cliente antigo', produto: 'Película', valorVenda: '1000', custoPrestador: '200',
    vendedor: 'Vendedor antigo', vendedorAcessorios: 'Acessórios antigo', situacao: 'Em Andamento',
    comissaoVendedor: '80', comissaoVendedorAcessorios: '40',
  }]);
});

afterEach(cleanup);

it('inativa e reativa os dois cadastros, preservando vendas e exibindo apenas ativos nas novas vendas', async () => {
  const cadastroVendedores = render(<PeliculasVendedoresSection />);
  const vendedorRow = await screen.findByRole('row', { name: /Vendedor antigo/ });
  expect(vendedorRow).toHaveTextContent('Ativo');
  fireEvent.click(within(vendedorRow).getByRole('button', { name: 'Inativar Vendedor antigo' }));
  await screen.findByRole('button', { name: 'Ativar Vendedor antigo' });
  cadastroVendedores.unmount();

  const cadastroAcessorios = render(<PeliculasVendedoresAcessoriosSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Inativar Acessórios antigo' }));
  await screen.findByRole('button', { name: 'Ativar Acessórios antigo' });
  cadastroAcessorios.unmount();

  const original = structuredClone(records.get(rowsKey));
  const dashboard = render(<PeliculasDashboard onBack={vi.fn()} />);
  await screen.findByRole('button', { name: 'Tabela' });
  fireEvent.click(screen.getByRole('button', { name: 'Tabela' }));
  expect(await screen.findByText('Vendedor antigo')).toBeInTheDocument();
  expect(screen.getByText('Acessórios antigo')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Registrar Venda' }));
  const novoVendedor = screen.getByRole('combobox', { name: 'Vendedor' });
  const novoAcessorios = screen.getByRole('combobox', { name: 'Vendedor de Acessórios' });
  expect(within(novoVendedor).queryByRole('option', { name: 'Vendedor antigo' })).not.toBeInTheDocument();
  expect(within(novoAcessorios).queryByRole('option', { name: 'Acessórios antigo' })).not.toBeInTheDocument();
  expect(within(novoVendedor).getByRole('option', { name: 'Vendedor atual' })).toBeInTheDocument();
  expect(within(novoAcessorios).getByRole('option', { name: 'Acessórios atual' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

  expect(records.get(rowsKey)).toEqual(original);
  fireEvent.click(screen.getByTitle('Editar linha'));
  const vendedorEdicao = screen.getByRole('combobox', { name: 'Vendedor' });
  const acessoriosEdicao = screen.getByRole('combobox', { name: 'Vendedor de Acessórios' });
  expect(vendedorEdicao).toHaveValue('Vendedor antigo');
  expect(acessoriosEdicao).toHaveValue('Acessórios antigo');
  expect(within(vendedorEdicao).getByRole('option', { name: 'Vendedor antigo' })).toBeDisabled();
  expect(within(acessoriosEdicao).getByRole('option', { name: 'Acessórios antigo' })).toBeDisabled();
  fireEvent.click(screen.getByTitle('Salvar linha'));
  await waitFor(() => {
    const [row] = records.get(rowsKey) as PeliculasRow[];
    expect(row.vendedor).toBe('Vendedor antigo');
    expect(row.vendedorAcessorios).toBe('Acessórios antigo');
    expect(row.comissaoVendedor).toBe('80');
    expect(row.comissaoVendedorAcessorios).toBe('40');
  });
  fireEvent.click(screen.getAllByRole('button', { name: 'Inserir linha aqui' })[0]);
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Vendedor' })).toBeInTheDocument());
  expect(within(screen.getByRole('combobox', { name: 'Vendedor' })).queryByRole('option', { name: 'Vendedor antigo' })).not.toBeInTheDocument();
  expect(within(screen.getByRole('combobox', { name: 'Vendedor de Acessórios' })).queryByRole('option', { name: 'Acessórios antigo' })).not.toBeInTheDocument();
  dashboard.unmount();

  const reativarVendedor = render(<PeliculasVendedoresSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ativar Vendedor antigo' }));
  await screen.findByRole('button', { name: 'Inativar Vendedor antigo' });
  reativarVendedor.unmount();
  const reativarAcessorios = render(<PeliculasVendedoresAcessoriosSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ativar Acessórios antigo' }));
  await screen.findByRole('button', { name: 'Inativar Acessórios antigo' });
  reativarAcessorios.unmount();

  render(<PeliculasDashboard onBack={vi.fn()} />);
  await screen.findByRole('button', { name: 'Tabela' });
  fireEvent.click(screen.getByRole('button', { name: 'Tabela' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar Venda' }));
  expect(within(screen.getByRole('combobox', { name: 'Vendedor' })).getByRole('option', { name: 'Vendedor antigo' })).toBeEnabled();
  expect(within(screen.getByRole('combobox', { name: 'Vendedor de Acessórios' })).getByRole('option', { name: 'Acessórios antigo' })).toBeEnabled();
}, 30000);

it('não altera o status nem informa sucesso quando a gravação falha', async () => {
  vi.mocked(kvSet).mockResolvedValueOnce(false);
  render(<PeliculasVendedoresSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Inativar Vendedor antigo' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao salvar.'));
  expect(screen.getByRole('button', { name: 'Inativar Vendedor antigo' })).toBeInTheDocument();
  expect(toast.success).not.toHaveBeenCalled();
});
