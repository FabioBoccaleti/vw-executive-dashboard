import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { VwDreTab } from '@/components/ResumoDREDashboard/VwDreTab';
import { createEmptyDreVwRow } from '@/components/ResumoDREDashboard/dreVwStorage';

afterEach(cleanup);

it('displays VW simulated source data including direct sales without loading the executive source', async () => {
  const row = createEmptyDreVwRow(2026, 1);
  row.novos.receitaOperacionalLiquida = '100';
  row.direta.receitaOperacionalLiquida = '40';
  const sourceRows = vi.fn(async () => [row, ...Array(11).fill(null)]);
  const { container } = render(
    <VwDreTab
      year={2026}
      month={1}
      diasUteis={22}
      sourceRows={sourceRows}
      dataSourceLabel="Fonte: Simulação do Gerencial"
      readOnly
      hideAjustes
    />,
  );
  expect(await screen.findByText('Fonte: Simulação do Gerencial')).toBeInTheDocument();
  const table = container.querySelector('table');
  if (!table) throw new Error('Tabela da DRE não encontrada.');
  expect(within(table).getByText('Venda Direta')).toBeInTheDocument();
  const revenue = within(table).getByText('Receita Operacional Líquida').closest('tr');
  if (!revenue) throw new Error('Linha de receita não encontrada.');
  expect(within(revenue).getByText('100')).toBeInTheDocument();
  expect(within(revenue).getByText('40')).toBeInTheDocument();
  expect(sourceRows).toHaveBeenCalledWith(2026);
});

it('reports source errors instead of showing executive data', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(
    <VwDreTab
      year={2026}
      month={1}
      diasUteis={22}
      sourceRows={async () => { throw new Error('Falha'); }}
    />,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a DRE VW');
  vi.restoreAllMocks();
});

it('sums direct sales in the annual view and identifies the print report', async () => {
  const printRoot = document.createElement('div');
  printRoot.id = 'print-root';
  document.body.appendChild(printRoot);
  const first = createEmptyDreVwRow(2026, 1);
  const second = createEmptyDreVwRow(2026, 2);
  first.direta.receitaOperacionalLiquida = '40';
  second.direta.receitaOperacionalLiquida = '60';
  const { container, unmount } = render(
    <VwDreTab
      year={2026}
      month={0}
      diasUteis={22}
      sourceRows={async () => [first, second, ...Array(10).fill(null)]}
      printTitle="DRE Real"
      readOnly
      hideAjustes
    />,
  );
  await screen.findByText('Resultado Anual');
  const table = container.querySelector('table');
  if (!table) throw new Error('Tabela da DRE não encontrada.');
  const revenue = within(table).getByText('Receita Operacional Líquida').closest('tr');
  if (!revenue) throw new Error('Linha de receita não encontrada.');
  expect(within(revenue).getAllByText('100').length).toBeGreaterThan(0);
  const pages = printRoot.querySelectorAll('.print-page');
  expect(pages).toHaveLength(9);
  pages.forEach(page => expect(within(page as HTMLElement).getByText('DRE Real')).toBeInTheDocument());
  expect(printRoot.textContent).not.toContain('undefined');
  unmount();
  printRoot.remove();
});

it.each(['DRE Real', 'DRE Simulada'])('adiciona o P.E. na última página do PDF: %s', async printTitle => {
  const printRoot = document.createElement('div');
  printRoot.id = 'print-root';
  document.body.appendChild(printRoot);
  const row = createEmptyDreVwRow(2026, 1);
  const { unmount } = render(
    <VwDreTab year={2026} month={1} diasUteis={22} sourceRows={async () => [row, ...Array(11).fill(null)]}
      printTitle={printTitle} readOnly hideAjustes
      resumoFooter={target => target && createPortal(<p>P.E. Venda Direta: 100</p>, target)} />,
  );
  expect(await within(printRoot).findByText('P.E. Venda Direta: 100')).toBeInTheDocument();
  const pages = printRoot.querySelectorAll('.print-page');
  expect(pages).toHaveLength(10);
  const last = pages[9] as HTMLElement;
  expect(within(last).getByText(printTitle)).toBeInTheDocument();
  expect(within(last).getAllByText('Ponto de Equilíbrio').length).toBeGreaterThan(0);
  expect(last).toHaveTextContent('Página 10 de 10');
  unmount();
  printRoot.remove();
});

it('detalha contas no resumo e nos meses de Venda Direta', async () => {
  const rows = [createEmptyDreVwRow(2026, 1), createEmptyDreVwRow(2026, 2), ...Array(10).fill(null)];
  const details = vi.fn(async (_year, month, department) =>
    department === 'direta' ? [{ account: '3.1 - Custo Direto', value: month * -10 }] : [],
  );
  const { container } = render(<VwDreTab year={2026} month={2} diasUteis={22} readOnly
    sourceRows={async () => rows} accountDetails={details} />);
  await screen.findByText('Resumo Geral');
  fireEvent.click(screen.getByRole('button', { name: /Expandir contas de \(-\) Custo Operacional da Receita/ }));
  expect((await screen.findAllByText('3.1 - Custo Direto')).length).toBe(2);
  expect(details).toHaveBeenCalledWith(2026, 2, 'direta', 'custoOperacionalReceita');
  fireEvent.click(screen.getByRole('button', { name: 'Venda Direta' }));
  fireEvent.click(screen.getByRole('button', { name: /Expandir contas de \(-\) Custo Operacional da Receita/ }));
  expect(await screen.findByText('3.1 - Custo Direto')).toBeInTheDocument();
  expect(details).toHaveBeenCalledWith(2026, 1, 'direta', 'custoOperacionalReceita');
  const row = within(container).getByText('3.1 - Custo Direto').closest('tr');
  expect(row).toHaveTextContent('-10');
  expect(row).toHaveTextContent('-20');
});

it('detalha os doze meses de Venda Direta na visão anual', async () => {
  const details = vi.fn(async (_year, _month, department) =>
    department === 'direta' ? [{ account: '3.1 - Custo Direto', value: -10 }] : [],
  );
  render(<VwDreTab year={2026} month={0} diasUteis={22} readOnly
    sourceRows={async () => [createEmptyDreVwRow(2026, 1), ...Array(11).fill(null)]} accountDetails={details} />);
  await screen.findByText('Resultado Anual');
  fireEvent.click(screen.getByRole('button', { name: 'Venda Direta' }));
  fireEvent.click(screen.getByRole('button', { name: /Expandir contas de \(-\) Custo Operacional da Receita/ }));
  expect(await screen.findByText('3.1 - Custo Direto')).toBeInTheDocument();
  expect(details).toHaveBeenCalledTimes(12);
  expect(details).toHaveBeenCalledWith(2026, 12, 'direta', 'custoOperacionalReceita');
});

it('mostra percentual de lucro bruto da simulação VW na tela e no PDF', async () => {
  const printRoot = document.createElement('div');
  printRoot.id = 'print-root';
  document.body.appendChild(printRoot);
  const row = createEmptyDreVwRow(2026, 1);
  row.direta.receitaOperacionalLiquida = '100';
  row.direta.lucroPrejOperacionalBruto = '25';
  const { container, unmount } = render(<VwDreTab year={2026} month={1} diasUteis={22} readOnly showGrossProfitPct
    sourceRows={async () => [row, ...Array(11).fill(null)]} />);
  const label = await within(container).findByText('% Lucro Bruto');
  const percentage = label.closest('tr');
  expect(percentage).toHaveTextContent('25,0%');
  const printLabel = within(printRoot).getAllByText('% Lucro Bruto')[0];
  expect(printLabel.closest('tr')).toHaveTextContent('25,0%');
  unmount();
  printRoot.remove();
});
