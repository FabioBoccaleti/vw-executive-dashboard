import { describe, expect, it, vi } from 'vitest';
import { parsePecasTxt } from '@/components/VendasBonificacoesDashboard/vPecasStorage';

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
});
