import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const records = new Map<string, unknown>();
  const state = { failReads: false, failWrites: false };
  const kvGet = vi.fn(async (key: string) => {
    if (state.failReads) throw new Error('KV read failed');
    const value = records.get(key);
    return value === undefined ? null : structuredClone(value);
  });
  const kvCompareAndSet = vi.fn(async (
    key: string,
    value: { version: string; data: unknown },
    expectedVersion: string | null,
  ) => {
    if (state.failWrites) throw new Error('KV write failed');
    const current = records.get(key) as { version?: string } | undefined;
    if (expectedVersion === null ? records.has(key) : current?.version !== expectedVersion) {
      throw new Error('Este registro já foi salvo ou alterado em outra operação.');
    }
    records.set(key, structuredClone(value));
  });
  return { records, state, kvGet, kvCompareAndSet };
});

vi.mock('@/lib/kvClient', () => ({
  kvGet: mocks.kvGet,
  kvCompareAndSet: mocks.kvCompareAndSet,
}));

import {
  loadLancamentos,
  updateLancamento,
} from '@/components/FolhaPagamentoDashboard/comissoesLancamentosStorage';

describe('comissoesLancamentosStorage', () => {
  beforeEach(() => {
    mocks.records.clear();
    mocks.state.failReads = false;
    mocks.state.failWrites = false;
    vi.clearAllMocks();
  });

  it('loads legacy commission data until the versioned record is created', async () => {
    const legacy = { '2026-12': { Fabio: { linhas: {}, pago: true } } };
    mocks.records.set('comissoes_lancamentos_novos', legacy);

    await expect(loadLancamentos('novos')).resolves.toEqual(legacy);
  });

  it('merges concurrent updates without losing either commission record', async () => {
    await Promise.all([
      updateLancamento('novos', 2026, 12, 'Vendedor A', () => ({ linhas: {}, pago: true })),
      updateLancamento('novos', 2026, 12, 'Vendedor B', () => ({ linhas: {}, pago: false })),
    ]);

    const saved = await loadLancamentos('novos');
    expect(saved['2026-12']).toMatchObject({
      'Vendedor A': { pago: true },
      'Vendedor B': { pago: false },
    });
    expect(mocks.kvCompareAndSet).toHaveBeenCalledTimes(3);
  });

  it('preserves payment and signature changes made concurrently to one demonstrative', async () => {
    mocks.records.set('comissoes_lancamentos_novos', {
      '2026-12': { 'Vendedor A': { linhas: {}, pago: false } },
    });

    await Promise.all([
      updateLancamento('novos', 2026, 12, 'Vendedor A', current => ({
        ...(current ?? { linhas: {}, pago: false }),
        pago: true,
        dataPagamento: '2026-12-18',
      })),
      updateLancamento('novos', 2026, 12, 'Vendedor A', current => ({
        ...(current ?? { linhas: {}, pago: false }),
        assinaturas: { financeiro: { username: 'fabio', dataHora: '2026-12-18T12:00:00.000Z' } },
      })),
    ]);

    await expect(loadLancamentos('novos')).resolves.toMatchObject({
      '2026-12': {
        'Vendedor A': {
          pago: true,
          dataPagamento: '2026-12-18',
          assinaturas: { financeiro: { username: 'fabio' } },
        },
      },
    });
  });

  it('does not write a newly allocated record when its values are unchanged', async () => {
    mocks.records.set('comissoes_lancamentos_novos', {
      '2026-12': { 'Vendedor A': { linhas: {}, pago: false } },
    });

    await updateLancamento('novos', 2026, 12, 'Vendedor A', current => ({
      ...(current ?? { linhas: {}, pago: false }),
    }));

    expect(mocks.kvCompareAndSet).not.toHaveBeenCalled();
  });

  it('propagates read failures rather than treating them as an empty map', async () => {
    mocks.state.failReads = true;

    await expect(loadLancamentos('novos')).rejects.toThrow('KV read failed');
  });

  it('propagates write failures so callers cannot report a false success', async () => {
    mocks.state.failWrites = true;

    await expect(
      updateLancamento('novos', 2026, 12, 'Vendedor A', () => ({ linhas: {}, pago: true })),
    ).rejects.toThrow('KV write failed');
  });
});
