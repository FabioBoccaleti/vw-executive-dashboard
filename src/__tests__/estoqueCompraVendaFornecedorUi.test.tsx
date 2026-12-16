import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MovimentacaoCompraVendaTab } from '@/components/EstoquePecasDashboard/MovimentacaoCompraVendaTab';
import { getCompras, getInventario, type CompraEstoqueItem, type EstoquePecasMarcaId } from '@/components/EstoquePecasDashboard/estoquePecasStorage';
import { exportCompraVendaExcel } from '@/components/EstoquePecasDashboard/estoqueCompraVendaExport';

vi.mock('@/components/EstoquePecasDashboard/estoquePecasStorage', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/components/EstoquePecasDashboard/estoquePecasStorage')>(),
  getCompras: vi.fn(),
  getInventario: vi.fn(),
}));
vi.mock('@/components/EstoquePecasDashboard/estoqueCompraVendaExport', () => ({
  exportCompraVendaExcel: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe.each(['audi', 'vw'] as EstoquePecasMarcaId[])('Resumo por fornecedor - %s', (id) => {
  it('mostra e exporta apenas movimentos do período, incluindo transferências', async () => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const previous = new Date(now.getFullYear(), now.getMonth(), 0);
    const previousMonth = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
    const previousDate = `${previousMonth}-${String(previous.getDate()).padStart(2, '0')}`;
    const inventory = {
      marca: id, month, fileName: 'estoque.txt', importedAt: 0,
      headers: ['CÓDIGO EDITADO ÍTEM', 'DESCRIÇÃO DA PEÇA', 'QUANTIDADE', 'VL.TOTAL'],
      rows: [['P1', 'Peça', '0', '0']],
    };
    vi.mocked(getInventario).mockImplementation(async (_marca, requestedMonth) =>
      requestedMonth === previousMonth
        ? { ...inventory, month: previousMonth, positionDate: previousDate }
        : { ...inventory, positionDate: `${month}-15` },
    );
    const movements: CompraEstoqueItem[] = [
      { codigo: 'P1', descricao: 'Peça', quantidade: 3, valorCusto: 100, fornecedor: 'Fornecedor A', dataEntrada: `${month}-01` },
      { codigo: 'P1', descricao: 'Peça', quantidade: -1, valorCusto: -40, tipoMovimento: 'transferencia', fornecedor: 'Outra loja', dataEntrada: `${month}-15` },
      { codigo: 'P1', descricao: 'Peça', quantidade: 1, valorCusto: 20, dataEntrada: `${month}-02` },
      { codigo: 'P1', descricao: 'Peça', quantidade: 10, valorCusto: 1000, fornecedor: 'Fora do período', dataEntrada: `${month}-16` },
    ];
    vi.mocked(getCompras).mockResolvedValue({
      marca: id, month, fileName: 'compras.txt', importedAt: 0, missingCostCount: 0,
      detailsVersion: 1, items: movements,
    });

    render(<MovimentacaoCompraVendaTab marca={{ id, name: id.toUpperCase(), primary: '#000', primaryLight: '#fff' }} />);
    const tab = await screen.findByRole('tab', { name: 'Resumo por Fornecedor' });
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Fornecedor A');
    expect(rows[1]).toHaveTextContent('125%');
    expect(rows[2]).toHaveTextContent('Fornecedor não informado');
    expect(rows[3]).toHaveTextContent('Outra loja');
    expect(rows[3]).toHaveTextContent('-50%');
    expect(table).not.toHaveTextContent('Fora do período');
    expect(rows[4]).toHaveTextContent('Total');

    fireEvent.click(screen.getByRole('button', { name: 'Exportar Excel' }));
    expect(exportCompraVendaExcel).toHaveBeenCalledWith(expect.objectContaining({
      movements: movements.slice(0, 3),
      periodStart: `${month}-01`,
      periodEnd: `${month}-15`,
    }));
  });
});
