import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { incluirAnosCentral } from '@/components/VendasBonificacoesDashboard/anosCentralVendas';
import { ImportarPDFPage } from '@/components/VendasBonificacoesDashboard/ImportarPDFPage';
import { CentralVendasResumoPage } from '@/components/VendasBonificacoesDashboard/CentralVendasResumoPage';
import VendasResultadoDashboard from '@/components/VendasBonificacoesDashboard/VendasResultadoDashboard';
import { VendasUsadoAnalise } from '@/components/VendasBonificacoesDashboard/VendasUsadoAnalise';
import { VendasDsrSection } from '@/components/VendasBonificacoesDashboard/VendasDsrSection';
import { RegistroVendasDashboard } from '@/components/VendasBonificacoesDashboard/RegistroVendasDashboard';
import VPecasComparativo from '@/components/VendasBonificacoesDashboard/VPecasComparativo';
import VPecasSegComparativo from '@/components/VendasBonificacoesDashboard/VPecasSegComparativo';

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvSet: vi.fn().mockResolvedValue(true),
  kvKeys: vi.fn().mockResolvedValue([]),
  kvDelete: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/contexts/useAuth', () => ({
  useAuth: () => ({
    canAccessCentralVendasVWSub: () => true,
    canAccessCentralVendasAudiSub: () => true,
    canAccessVendasSub: () => true,
    isAdmin: () => true,
    session: null,
  }),
}));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
vi.mock('recharts', async importOriginal => ({
  ...await importOriginal<typeof import('recharts')>(),
  ResponsiveContainer: () => null,
}));
vi.mock('@/components/VendasBonificacoesDashboard/ProvisaoPIVDashboard', () => ({
  ProvisaoPIVDashboard: ({ filterYear }: { filterYear: number }) => <span>Provisão {filterYear}</span>,
}));
vi.mock('@/components/VendasBonificacoesDashboard/ArquivoPIVDashboard', () => ({
  ArquivoPIVDashboard: ({ filterYear }: { filterYear: number }) => <span>Arquivo {filterYear}</span>,
}));
vi.mock('@/components/VendasBonificacoesDashboard/ConcilicacaoPIVAReceberView', () => ({
  ConcilicacaoPIVAReceberView: ({ filterYear }: { filterYear: number }) => <span>Conciliação {filterYear}</span>,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function selecionarAnos(select: HTMLElement) {
  for (const year of ['2027', '2028', '2029']) {
    expect(within(select).getByRole('option', { name: year })).toBeInTheDocument();
    fireEvent.change(select, { target: { value: year } });
    expect(select).toHaveValue(year);
  }
}

describe('anos da Central de Vendas', () => {
  it('identifica o resumo executivo da Central Audi', () => {
    render(<ImportarPDFPage brand="audi" onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Central de Vendas AUDI' })).toBeInTheDocument();
  });

  it('inclui anos futuros sem perder anos existentes ou criar duplicatas', () => {
    expect(incluirAnosCentral([2021, 2027, 2031, 2021])).toEqual([2021, 2027, 2028, 2029, 2031]);
  });

  it('aplica os anos às três telas financeiras e repassa a competência', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<ImportarPDFPage onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Financeiro' }));
    selecionarAnos(screen.getByRole('combobox'));
    expect(screen.getByText('Provisão 2029')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Arquivo PIV Montadora' }));
    selecionarAnos(screen.getByRole('combobox'));
    expect(screen.getByText('Arquivo 2029')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Conciliação PIV' }));
    selecionarAnos(screen.getByRole('combobox'));
    expect(screen.getByText('Conciliação 2029')).toBeInTheDocument();
  });

  it('permite selecionar os anos no resumo executivo', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<CentralVendasResumoPage />);
    await waitFor(() => expect(screen.getAllByRole('combobox').length).toBeGreaterThan(0));
    selecionarAnos(screen.getAllByRole('combobox')[0]);
    expect(screen.getAllByText(/Dezembro\/2029/i).length).toBeGreaterThan(0);
  });

  it('disponibiliza os anos nas abas de vendas', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<VendasResultadoDashboard />);
    const tabs = [
      null, 'Vendas de Peças', 'Vendas de Peças por Item', 'Vendas de Serviços',
      'Venda de Peças Seguradora Balcão', 'Venda Mercado Livre', 'Vendas E-Peças', 'Venda de Produtos',
    ];
    for (const tab of tabs) {
      if (tab) fireEvent.click(screen.getByRole('button', { name: tab }));
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').some(select => within(select).queryByRole('option', { name: '2029' }))).toBe(true);
      });
      const select = screen.getAllByRole('combobox').find(element => within(element).queryByRole('option', { name: '2029' }))!;
      selecionarAnos(select);
    }
  });

  it('permite selecionar anos futuros nas análises de usados', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<VendasUsadoAnalise />);
    const button = await screen.findByRole('button', { name: '2029' });
    fireEvent.click(button);
    expect(screen.getByText('Sem dados para 2029')).toBeInTheDocument();
  });

  it('disponibiliza os anos nas abas e na importação de registros', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<RegistroVendasDashboard />);
    selecionarAnos((await screen.findAllByRole('combobox'))[0]);
    fireEvent.click(screen.getByRole('button', { name: /Importar TXT/i }));
    const importSelect = screen.getAllByRole('combobox').find(element =>
      within(element).queryByRole('option', { name: '2029' })
      && within(element).queryByRole('option', { name: '2024' }),
    )!;
    selecionarAnos(importSelect);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    for (const tab of [
      'V. Peças', 'Itens de Peças', 'Peças Seg. Balcão', 'Peças Mercado Livre',
      'Taxa Mercado Livre', 'Peças E-Peças', 'Taxa E-Peças', 'Produtos',
    ]) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      const select = (await screen.findAllByRole('combobox')).find(element =>
        within(element).queryByRole('option', { name: '2029' }),
      )!;
      selecionarAnos(select);
    }
  }, 15000);

  it('permite cadastrar DSR para os três anos', async () => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<VendasDsrSection />);
    const select = (await screen.findAllByRole('combobox'))[0];
    selecionarAnos(select);
  });

  it.each([
    ['Peças', VPecasComparativo],
    ['Peças Seguradora', VPecasSegComparativo],
  ])('inclui os anos no comparativo de %s', (_nome, Comparativo) => {
    vi.setSystemTime(new Date(2026, 11, 25));
    render(<Comparativo allRows={[{ id: '1', periodoImport: '2026-12', data: {} }]} />);
    for (const year of ['2027', '2028', '2029']) {
      const buttons = screen.getAllByRole('button', { name: year });
      expect(buttons).toHaveLength(2);
      fireEvent.click(buttons[0]);
      expect(buttons[0]).toHaveClass('text-white');
    }
  });
});
