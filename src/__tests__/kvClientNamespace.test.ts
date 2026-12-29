import { afterEach, describe, expect, it, vi } from 'vitest';

describe('namespace de dados KV', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('isola as chaves Audi e mantém as chaves originais acessíveis fora do namespace', async () => {
    vi.stubEnv('DEV', false);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        value: 'registro',
        keys: ['central_vendas_audi:registro'],
        data: { 'central_vendas_audi:registro': 'registro' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { kvBulkGet, kvGet, kvKeys, kvSet, setKvNamespace } = await import('@/lib/kvClient');

    setKvNamespace('central_vendas_audi');
    await kvSet('registro', 'audi');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      key: 'central_vendas_audi:registro',
      value: 'audi',
    });
    expect(await kvGet('registro')).toBe('registro');
    expect(await kvKeys('reg*')).toEqual(['registro']);
    expect(await kvBulkGet(['registro'])).toEqual({ registro: 'registro' });
    expect(JSON.parse(fetchMock.mock.calls[3][1].body as string).keys).toEqual([
      'central_vendas_audi:registro',
    ]);

    setKvNamespace(null);
    await kvSet('registro', 'vw');
    expect(JSON.parse(fetchMock.mock.calls[4][1].body as string)).toEqual({
      key: 'registro',
      value: 'vw',
    });
  });
});
