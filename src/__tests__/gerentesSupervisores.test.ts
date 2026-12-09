import { describe, expect, it } from 'vitest';
import {
  isComissaoBloqueada,
  type GerenteSupervisor,
} from '@/components/VendasBonificacoesDashboard/gerentesSupervisoresStorage';

const base: GerenteSupervisor = {
  id: '1',
  nome: 'Carlos José Bargieri',
  cargo: 'supervisor',
  departamentos: ['novos', 'vd_frotista'],
  dataInicio: '2026-11-10',
  pagarComissao: false,
};

describe('isComissaoBloqueada', () => {
  it('zera somente a partir da data de entrada no cargo', () => {
    expect(isComissaoBloqueada([base], 'CARLOS JOSE BARGIERI', 'novos', '09/11/2026')).toBe(false);
    expect(isComissaoBloqueada([base], 'CARLOS JOSE BARGIERI', 'novos', '10/11/2026')).toBe(true);
    expect(isComissaoBloqueada([base], 'carlos  josé bargieri', 'direta', '2026-12-01')).toBe(true);
  });

  it('respeita os departamentos sob gestão', () => {
    expect(isComissaoBloqueada([base], 'CARLOS JOSE BARGIERI', 'usados', '01/12/2026')).toBe(false);
  });

  it('volta a pagar após a data de saída do cargo', () => {
    const comSaida = { ...base, dataFim: '2026-11-30' };
    expect(isComissaoBloqueada([comSaida], 'CARLOS JOSE BARGIERI', 'novos', '30/11/2026')).toBe(true);
    expect(isComissaoBloqueada([comSaida], 'CARLOS JOSE BARGIERI', 'novos', '01/12/2026')).toBe(false);
  });

  it('não zera quando marcado para pagar comissão', () => {
    expect(isComissaoBloqueada([{ ...base, pagarComissao: true }], 'CARLOS JOSE BARGIERI', 'novos', '01/12/2026')).toBe(false);
  });
});
