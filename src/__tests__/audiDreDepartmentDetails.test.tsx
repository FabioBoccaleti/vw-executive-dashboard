import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AudiDreTab } from '@/components/ResumoDREDashboard/AudiDreTab';
import { createEmptyDreAudiRow, type DreAudiDept } from '@/components/ResumoDREDashboard/dreAudiStorage';
import { createPortal } from 'react-dom';

afterEach(cleanup);

it.each([
  { month: 0, expectedMonths: 12 },
  { month: 3, expectedMonths: 3 },
])('shows each account by month and fills missing months with zero (month=$month)', async ({ month, expectedMonths }) => {
  const rows = Array.from({ length: 12 }, (_, index) => createEmptyDreAudiRow(2026, index + 1));
  const accountDetails = vi.fn(async (
    _year: number,
    selectedMonth: number,
    department: 'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm',
    field: keyof DreAudiDept,
  ) => {
    if (department !== 'novos' || field !== 'receitaOperacionalLiquida') return [];
    if (selectedMonth === 1) return [{ account: '1.1 - Receita', value: 100 }];
    if (selectedMonth === 3) return [{ account: '1.1 - Receita', value: 300 }];
    return [];
  });

  render(
    <AudiDreTab
      year={2026}
      month={month}
      diasUteis={22}
      readOnly
      sourceRows={async () => rows}
      accountDetails={accountDetails}
    />,
  );

  fireEvent.click(await screen.findByRole('button', { name: 'Veículos Novos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Expandir contas de Receita Operacional Líquida' }));

  const accountRow = (await screen.findByText('1.1 - Receita')).closest('tr');
  if (!accountRow) throw new Error('A linha detalhada da conta não foi renderizada.');
  const values = within(accountRow).getAllByRole('cell').map(cell => cell.textContent?.trim());
  expect(values[0]).toBe('1.1 - Receita');
  expect(values[1]).toBe('100');
  expect(values[2]).toBe('0,00');
  expect(values[3]).toBe('300');
  expect(accountDetails).toHaveBeenCalledTimes(expectedMonths);

  if (month === 0) {
    expect(values[12]).toBe('0,00');
    expect(values[14]).toBe('400');
  } else {
    expect(values[5]).toBe('400');
  }
});

it.each([
  { month: 11, title: 'DRE Simulada', period: 'Novembro de 2026' },
  { month: 0, title: 'DRE Real', period: 'Ano 2026' },
])('includes the report title and break-even on the last page ($title)', async ({ month, title, period }) => {
  const printRoot = document.createElement('div');
  printRoot.id = 'print-root';
  document.body.appendChild(printRoot);
  const rows = Array.from({ length: 12 }, (_, index) => createEmptyDreAudiRow(2026, index + 1));
  const { unmount } = render(
    <AudiDreTab
      year={2026}
      month={month}
      diasUteis={22}
      readOnly
      sourceRows={async () => rows}
      printTitle={title}
      resumoFooter={target => target && createPortal(<span>Resultado do P.E.</span>, target)}
    />,
  );

  await waitFor(() => expect(within(printRoot).getByText('Resultado do P.E.')).toBeInTheDocument());
  const pages = printRoot.querySelectorAll('.print-page');
  expect(pages).toHaveLength(9);
  pages.forEach(page => expect(within(page as HTMLElement).getByText(title)).toBeInTheDocument());
  expect(within(pages[8] as HTMLElement).getByText(period)).toBeInTheDocument();
  expect(within(pages[8] as HTMLElement).getByText('Página 9 de 9')).toBeInTheDocument();
  expect(printRoot.textContent).not.toContain('undefined');
  fireEvent.click(screen.getByRole('button', { name: 'Veículos Novos' }));
  expect(within(printRoot).getByText('Resultado do P.E.')).toBeInTheDocument();

  unmount();
  printRoot.remove();
});
