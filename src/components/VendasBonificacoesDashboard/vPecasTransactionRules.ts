import { kvGet, kvSet } from '@/lib/kvClient';

const STORAGE_KEY = 'vpecas_vendas_transaction_rules';

export const DEFAULT_IGNORED_TRANSACTIONS = [
  'V21', 'U21', 'I02', 'I21', 'C41', 'C21', 'V42', 'V29', 'V23', 'U25',
  'U27', 'P64', 'P65', 'P66', 'P68', 'P37', 'P30', 'G23', 'P27', 'O25',
  'ST1', 'A52', 'O29',
] as const;

export interface VPecasTransactionRules {
  consideradas: string[];
  naoConsideradas: string[];
}

export type VPecasTransactionStatus = 'considerada' | 'naoConsiderada' | 'pendente';

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function uniqueCodes(codes: string[]): string[] {
  return [...new Set(codes.map(normalizeCode).filter(Boolean))].sort();
}

export function createInitialVPecasTransactionRules(codes: string[]): VPecasTransactionRules {
  const naoConsideradas = uniqueCodes([
    ...DEFAULT_IGNORED_TRANSACTIONS,
    ...codes.filter(code => normalizeCode(code).startsWith('L')),
  ]);
  const excluded = new Set(naoConsideradas);
  const consideradas = uniqueCodes(codes).filter(code => !excluded.has(code));
  return { consideradas, naoConsideradas };
}

export function getVPecasTransactionStatus(
  code: string,
  rules: VPecasTransactionRules,
): VPecasTransactionStatus {
  const normalized = normalizeCode(code);
  if (!normalized) return 'considerada';
  if (rules.consideradas.includes(normalized)) return 'considerada';
  if (rules.naoConsideradas.includes(normalized) || normalized.startsWith('L')) return 'naoConsiderada';
  return 'pendente';
}

export function setVPecasTransactionStatus(
  rules: VPecasTransactionRules,
  code: string,
  status: Exclude<VPecasTransactionStatus, 'pendente'>,
): VPecasTransactionRules {
  const normalized = normalizeCode(code);
  return {
    consideradas: uniqueCodes([
      ...rules.consideradas.filter(item => item !== normalized),
      ...(status === 'considerada' ? [normalized] : []),
    ]),
    naoConsideradas: uniqueCodes([
      ...rules.naoConsideradas.filter(item => item !== normalized),
      ...(status === 'naoConsiderada' ? [normalized] : []),
    ]),
  };
}

export async function loadVPecasTransactionRules(): Promise<VPecasTransactionRules | null> {
  const value = await kvGet<unknown>(STORAGE_KEY, { throwOnError: true });
  if (value === null) return null;
  if (
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Array.isArray((value as VPecasTransactionRules).consideradas) ||
    !Array.isArray((value as VPecasTransactionRules).naoConsideradas)
  ) {
    throw new Error('Configuração de transações inválida no armazenamento.');
  }
  const rules = value as VPecasTransactionRules;
  return {
    consideradas: uniqueCodes(rules.consideradas.filter((code): code is string => typeof code === 'string')),
    naoConsideradas: uniqueCodes(rules.naoConsideradas.filter((code): code is string => typeof code === 'string')),
  };
}

export async function saveVPecasTransactionRules(rules: VPecasTransactionRules): Promise<void> {
  const saved = await kvSet(STORAGE_KEY, rules);
  if (!saved) throw new Error('O servidor não confirmou o salvamento da configuração.');
}
