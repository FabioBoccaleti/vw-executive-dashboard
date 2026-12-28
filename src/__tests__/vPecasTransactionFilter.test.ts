import { describe, expect, it, vi } from 'vitest';
import { parsePecasTxt } from '@/components/VendasBonificacoesDashboard/vPecasStorage';
import {
  createInitialVPecasTransactionRules,
  getVPecasTransactionStatus,
  setVPecasTransactionStatus,
} from '@/components/VendasBonificacoesDashboard/vPecasTransactionRules';

vi.mock('@/lib/kvClient', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvSet: vi.fn().mockResolvedValue(true),
  kvKeys: vi.fn().mockResolvedValue([]),
  kvDelete: vi.fn().mockResolvedValue(true),
}));

describe('parsePecasTxt', () => {
  it('excludes transaction I02 from imported rows', () => {
    const parsed = parsePecasTxt([
      'EMPRESA;TIPO_TRANSACAO',
      '1;I02',
      '1;O21',
    ].join('\n'));

    expect(parsed.map(row => row.data['TIPO_TRANSACAO'])).toEqual(['O21']);
  });

  it('can preserve default-excluded transactions for configurable classification', () => {
    const parsed = parsePecasTxt([
      'EMPRESA;TIPO_TRANSACAO',
      '1;I02',
      '1;O21',
    ].join('\n'), { includeIgnoredTransactions: true });

    expect(parsed.map(row => row.data['TIPO_TRANSACAO'])).toEqual(['I02', 'O21']);
  });
});

describe('V. Peças transaction rules', () => {
  it('initializes the current exceptions as excluded and leaves unseen codes pending', () => {
    const rules = createInitialVPecasTransactionRules(['O21', 'I02', 'L01']);

    expect(getVPecasTransactionStatus('O21', rules)).toBe('considerada');
    expect(getVPecasTransactionStatus('I02', rules)).toBe('naoConsiderada');
    expect(getVPecasTransactionStatus('L01', rules)).toBe('naoConsiderada');
    expect(getVPecasTransactionStatus('NOVA', rules)).toBe('pendente');
    expect(getVPecasTransactionStatus('', rules)).toBe('considerada');
  });

  it('moves a transaction between considered and excluded without duplicate entries', () => {
    const initial = createInitialVPecasTransactionRules(['O21']);
    const excluded = setVPecasTransactionStatus(initial, 'O21', 'naoConsiderada');
    const included = setVPecasTransactionStatus(excluded, 'O21', 'considerada');

    expect(getVPecasTransactionStatus('O21', included)).toBe('considerada');
    expect(excluded.consideradas).not.toContain('O21');
    expect(included.naoConsideradas).not.toContain('O21');
  });
});
