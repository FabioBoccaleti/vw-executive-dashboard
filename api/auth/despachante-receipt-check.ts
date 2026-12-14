import { timingSafeEqual } from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { extractToken, getSession } from './_helpers';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });

  const token = extractToken(req.headers.authorization);
  const session = token ? await getSession(token) : null;
  const hasModuleAccess = session?.role === 'admin'
    || (Array.isArray(session?.modules) && session.modules.includes('vendas_bonificacoes'));
  if (!session || !hasModuleAccess) {
    return res.status(401).json({ error: 'Sessão inválida ou sem acesso ao módulo.' });
  }

  const expected = process.env.DESPACHANTE_RECEBIMENTO_PASSWORD;
  if (!expected) return res.status(503).json({ error: 'Senha do Controle de Recebimento não configurada no servidor.' });

  const password = req.body?.password;
  if (typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({ error: 'Informe a senha.' });
  }

  const providedBuffer = Buffer.from(password);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
    return res.status(403).json({ error: 'Senha incorreta.' });
  }

  return res.status(200).json({ ok: true });
}
