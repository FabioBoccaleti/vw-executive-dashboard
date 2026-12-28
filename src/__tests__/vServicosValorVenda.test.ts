import { describe, expect, it } from 'vitest';
import { calcServicoValorVenda } from '@/components/VendasBonificacoesDashboard/VServicosVendasDashboard';

describe('cálculo do valor de venda de serviços', () => {
  it('soma VAL_ISS_RETIDO aos componentes já considerados', () => {
    expect(calcServicoValorVenda({
      LIQ_NOTA_FISCAL: '1000,00',
      VAL_PIS_ST: '50,00',
      VAL_COFINS_ST: '25,00',
      VAL_CSLL: '5,00',
      VAL_ISS_RETIDO: '20,00',
    })).toBe(1100);
  });
});
