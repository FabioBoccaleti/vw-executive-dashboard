import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../../api/auth/despachante-receipt-check';
import { getSession } from '../../api/auth/_helpers';

vi.mock('../../api/auth/_helpers', () => ({
  extractToken: (header?: string) => header?.startsWith('Bearer ') ? header.slice(7) : null,
  getSession: vi.fn(),
}));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

async function validate(password: string, authorization = 'Bearer token') {
  const res = {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  await handler(
    { method: 'POST', headers: { authorization }, body: { password } } as VercelRequest,
    res as unknown as VercelResponse,
  );
  return res.status.mock.calls[0][0];
}

describe('validação da senha do Controle de Recebimento', () => {
  it('responde 401 para sessão antiga sem lista de módulos, sem gerar erro 500', async () => {
    vi.mocked(getSession).mockResolvedValue({
      userId: 'legacy',
      username: 'gestor',
      role: 'gestor',
      modules: undefined,
      brands: [],
      expiresAt: Date.now() + 1000,
    } as unknown as Awaited<ReturnType<typeof getSession>>);

    expect(await validate('senha-segura')).toBe(401);
  });

  it('exige sessão do módulo e senha configurada e correta', async () => {
    vi.stubEnv('DESPACHANTE_RECEBIMENTO_PASSWORD', 'senha-segura');
    expect(await validate('senha-segura')).toBe(401);

    vi.mocked(getSession).mockResolvedValue({
      userId: '1',
      username: 'gestor',
      role: 'gestor',
      modules: ['vendas_bonificacoes'],
      brands: [],
      expiresAt: Date.now() + 1000,
    });
    expect(await validate('errada')).toBe(403);
    expect(await validate('senha-segura')).toBe(200);

    vi.stubEnv('DESPACHANTE_RECEBIMENTO_PASSWORD', '');
    expect(await validate('senha-segura')).toBe(503);
  });
});
