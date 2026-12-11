import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecebimentoTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/RecebimentoTab';
import { getDespachanteWeek, type DespachanteWeekData } from '../components/VendasBonificacoesDashboard/ServicosDespachante/storage';

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/storage', () => ({
  getDespachanteWeek: vi.fn(),
}));

const getWeekMock = vi.mocked(getDespachanteWeek);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('tabela de controle de recebimento', () => {
  it('exibe o layout com dados da semana e título conforme categoria e marca', async () => {
    const data: DespachanteWeekData = {
      category: 'novos',
      year: 2026,
      month: 12,
      week: 2,
      fileName: 'semana.xlsx',
      importedAt: '2026-12-11T00:00:00.000Z',
      marcas: [{
        marca: 'vw',
        sheetName: 'VW',
        titulo: 'Demonstrativo Despachante',
        vencimento: null,
        headers: ['NOME', 'PLACA', 'VALOR TOTAL'],
        numericHeaders: ['VALOR TOTAL'],
        rows: [{ NOME: 'CLIENTE TESTE', PLACA: 'ABC1234', 'VALOR TOTAL': 1234.56 }],
      }],
    };
    getWeekMock.mockResolvedValue(data);

    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    expect(await screen.findByRole('table', { name: 'Controle de recebimento' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Valores a Pagar' })).toBeTruthy();
    expect(screen.getByText('CLIENTE TESTE')).toBeTruthy();
    expect(screen.getByText('Demonstrativo Despachante - Veículos Novos VW')).toBeTruthy();
  });
});
