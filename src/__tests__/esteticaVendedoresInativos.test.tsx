import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { kvSet } from '@/lib/kvClient';
import { EsteticaVendedoresSection } from '@/components/CadastrosPage/sections/EsteticaVendedoresSection';
import { EsteticaVendedoresAcessoriosSection } from '@/components/CadastrosPage/sections/EsteticaVendedoresAcessoriosSection';
import { EsteticaDashboard } from '@/components/VendasBonificacoesDashboard/EsteticaDashboard';
import { createEmptyEsteticaRow, type EsteticaRow } from '@/components/VendasBonificacoesDashboard/esteticaStorage';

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
vi.mock('@/components/VendasBonificacoesDashboard/EsteticaAnalise', () => ({ EsteticaAnalise: () => null }));
vi.mock('@/components/VendasBonificacoesDashboard/EsteticaDemonstrativo', () => ({ EsteticaDemonstrativo: () => null }));

const vendedoresKey = 'estetica_cadastro_vendedores';
const servicoKey = 'estetica_cadastro_vendedores_acessorios';
const rowsKey = 'estetica_audi_rows';
const servicoLabel = 'Vendedor de Serviço de Estética';

beforeEach(() => {
  records.clear();
  vi.clearAllMocks();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  records.set(vendedoresKey, [
    { id: 'v1', nome: 'Vendedor antigo', cargo: 'Vendedor' },
    { id: 'v2', nome: 'Vendedor atual', cargo: 'Vendedor' },
  ]);
  records.set(servicoKey, [
    { id: 's1', nome: 'Serviço antigo' },
    { id: 's2', nome: 'Serviço atual' },
  ]);
  records.set('estetica_cadastro_produtos', [{ id: 'p', nome: 'Polimento' }]);
  records.set('estetica_cadastro_regras', [
    { cargo: 'Vendedor', tipoPremio: 'faixas', faixas: [{ de: '0', ate: '100', premio: '10' }] },
    { cargo: servicoLabel, tipoPremio: 'faixas', faixas: [{ de: '0', ate: '100', premio: '5' }] },
  ]);
  records.set(rowsKey, [{
    ...createEmptyEsteticaRow(), id: 'venda', numeroOS: '123', chassi: 'ABC', codigoCliente: '1',
    nomeCliente: 'Cliente antigo', produto: 'Polimento', valorVenda: '1000', custoPrestador: '200',
    vendedor: 'Vendedor antigo', vendedorAcessorios: 'Serviço antigo', situacao: 'Em Andamento',
    comissaoVendedor: '80', comissaoVendedorAcessorios: '40',
  }]);
});

afterEach(cleanup);

it('inativa e reativa os vendedores sem alterar as vendas anteriores', async () => {
  const cadastroVendedores = render(<EsteticaVendedoresSection />);
  const vendedorRow = await screen.findByRole('row', { name: /Vendedor antigo/ });
  expect(vendedorRow).toHaveTextContent('Ativo');
  fireEvent.click(within(vendedorRow).getByRole('button', { name: 'Inativar Vendedor antigo' }));
  await screen.findByRole('button', { name: 'Ativar Vendedor antigo' });
  cadastroVendedores.unmount();

  const cadastroServico = render(<EsteticaVendedoresAcessoriosSection />);
  expect(await screen.findByRole('row', { name: /Serviço antigo/ })).toHaveTextContent('Ativo');
  fireEvent.click(screen.getByRole('button', { name: 'Inativar Serviço antigo' }));
  await screen.findByRole('button', { name: 'Ativar Serviço antigo' });
  cadastroServico.unmount();

  const original = structuredClone(records.get(rowsKey));
  const dashboard = render(<EsteticaDashboard onBack={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Tabela' }));
  expect(await screen.findByText('Vendedor antigo')).toBeInTheDocument();
  expect(screen.getByText('Serviço antigo')).toBeInTheDocument();
  expect(records.get(rowsKey)).toEqual(original);

  fireEvent.click(screen.getByRole('button', { name: 'Registrar Venda' }));
  const novoVendedor = screen.getByRole('combobox', { name: 'Vendedor' });
  const novoServico = screen.getByRole('combobox', { name: servicoLabel });
  expect(within(novoVendedor).queryByRole('option', { name: 'Vendedor antigo' })).not.toBeInTheDocument();
  expect(within(novoServico).queryByRole('option', { name: 'Serviço antigo' })).not.toBeInTheDocument();
  expect(within(novoVendedor).getByRole('option', { name: 'Vendedor atual' })).toBeEnabled();
  expect(within(novoServico).getByRole('option', { name: 'Serviço atual' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

  fireEvent.click(screen.getByTitle('Editar linha'));
  const vendedorEdicao = screen.getByRole('combobox', { name: 'Vendedor' });
  const servicoEdicao = screen.getByRole('combobox', { name: servicoLabel });
  expect(vendedorEdicao).toHaveValue('Vendedor antigo');
  expect(servicoEdicao).toHaveValue('Serviço antigo');
  expect(within(vendedorEdicao).getByRole('option', { name: 'Vendedor antigo' })).toBeDisabled();
  expect(within(servicoEdicao).getByRole('option', { name: 'Serviço antigo' })).toBeDisabled();
  fireEvent.click(screen.getByTitle('Salvar linha'));
  await waitFor(() => expect(kvSet).toHaveBeenCalledWith(rowsKey, expect.any(Array)));
  const [row] = records.get(rowsKey) as EsteticaRow[];
  expect(row.vendedor).toBe('Vendedor antigo');
  expect(row.vendedorAcessorios).toBe('Serviço antigo');
  expect(row.comissaoVendedor).toBe('80');
  expect(row.comissaoVendedorAcessorios).toBe('40');

  fireEvent.click(screen.getAllByRole('button', { name: 'Inserir linha aqui' })[0]);
  const novoNaTabela = await screen.findByRole('combobox', { name: 'Vendedor' });
  expect(within(novoNaTabela).queryByRole('option', { name: 'Vendedor antigo' })).not.toBeInTheDocument();
  expect(within(screen.getByRole('combobox', { name: servicoLabel })).queryByRole('option', { name: 'Serviço antigo' })).not.toBeInTheDocument();
  dashboard.unmount();

  const reativarVendedor = render(<EsteticaVendedoresSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ativar Vendedor antigo' }));
  await screen.findByRole('button', { name: 'Inativar Vendedor antigo' });
  reativarVendedor.unmount();
  const reativarServico = render(<EsteticaVendedoresAcessoriosSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ativar Serviço antigo' }));
  await screen.findByRole('button', { name: 'Inativar Serviço antigo' });
  reativarServico.unmount();

  render(<EsteticaDashboard onBack={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Tabela' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar Venda' }));
  expect(within(screen.getByRole('combobox', { name: 'Vendedor' })).getByRole('option', { name: 'Vendedor antigo' })).toBeEnabled();
  expect(within(screen.getByRole('combobox', { name: servicoLabel })).getByRole('option', { name: 'Serviço antigo' })).toBeEnabled();
}, 30000);

it.each([
  ['vendedor', EsteticaVendedoresSection, 'Vendedor antigo'],
  ['serviço', EsteticaVendedoresAcessoriosSection, 'Serviço antigo'],
])('informa falha e mantém o status do cadastro de %s quando a gravação falha', async (_tipo, Section, nome) => {
  vi.mocked(kvSet).mockResolvedValueOnce(false);
  render(<Section />);
  fireEvent.click(await screen.findByRole('button', { name: `Inativar ${nome}` }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao salvar.'));
  expect(screen.getByRole('button', { name: `Inativar ${nome}` })).toBeInTheDocument();
  expect(toast.success).not.toHaveBeenCalled();
});
