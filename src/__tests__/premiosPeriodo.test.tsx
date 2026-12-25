import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlantaoSabadoView } from '@/components/FolhaPagamentoDashboard/PlantaoSabadoView';
import { PesquisaCemView } from '@/components/FolhaPagamentoDashboard/PesquisaCemView';
import { DiversosView } from '@/components/FolhaPagamentoDashboard/DiversosView';
import { anosFolhaPagamento } from '@/components/FolhaPagamentoDashboard/anosFolhaPagamento';

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvSet: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/contexts/useAuth', () => ({ useAuth: () => ({ session: null }) }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('anos disponíveis em Prêmios', () => {
  it.each([
    ['Plantão aos Sábados', PlantaoSabadoView],
    ['Pesquisa CEM', PesquisaCemView],
    ['Diversos', DiversosView],
  ])('permite selecionar os novos anos em %s', async (_nome, View) => {
    vi.setSystemTime(new Date(2026, 11, 25));
    const onCompetencia = vi.fn();
    render(<View onCompetencia={onCompetencia} />);
    const select = await screen.findByRole('combobox');
    expect(within(select).getAllByRole('option').map(option => option.textContent))
      .toEqual(['2029', '2028', '2027', '2026', '2025', '2024', '2023', '2022']);
    expect(select).toHaveValue('2026');
    for (const year of [2027, 2028, 2029]) {
      fireEvent.change(select, { target: { value: String(year) } });
      expect(select).toHaveValue(String(year));
      expect(onCompetencia).toHaveBeenLastCalledWith(year, 12);
    }
  });

  it('mantém a janela móvel de anos quando o ano atual ultrapassa 2029', () => {
    expect(anosFolhaPagamento(2031)).toEqual([2031, 2030, 2029, 2028, 2027]);
  });
});
