import { kvCompareAndSet, kvGet } from '@/lib/kvClient';
import type { VendasResultadoRow } from '@/components/VendasBonificacoesDashboard/vendasResultadoStorage';

// ─── Tipos ────────────────────────────────────────────────────────────────────
export interface LinhaComissao {
  comVenda: number;
  comLB:    number;
}

export interface AssinaturaDigital {
  username: string;
  name?:    string;
  dataHora: string; // ISO 8601
}

export type CampoAssinaturaComissao =
  | 'financeiro'
  | 'gerenciaComercial'
  | 'diretoriaComercial'
  | 'diretoria';

export interface LancamentoComissao {
  linhas:         Record<string, LinhaComissao>; // key = chassi (ou índice da linha)
  pago:           boolean;
  dataPagamento?: string; // ISO date "YYYY-MM-DD"
  // Snapshot das linhas no momento do pagamento para congelar o demonstrativo.
  snapshotRows?:  VendasResultadoRow[];
  assinaturas?:   Partial<Record<CampoAssinaturaComissao, AssinaturaDigital>>;
}

// { "2026-5": { "NOME VENDEDOR": LancamentoComissao } }
export type LancamentosMap = Record<string, Record<string, LancamentoComissao>>;

interface VersionedLancamentos {
  version: string;
  data: LancamentosMap;
}

type VersionedState = {
  version: string | null;
  data: LancamentosMap;
};

const LEGACY_KEY = (tab: 'novos' | 'usados') => `comissoes_lancamentos_${tab}`;
const VERSIONED_KEY = (tab: 'novos' | 'usados') => `comissoes_lancamentos_v2_${tab}`;
const MAX_CAS_ATTEMPTS = 5;

function isLancamentosMap(value: unknown): value is LancamentosMap {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isVersionedLancamentos(value: unknown): value is VersionedLancamentos {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<VersionedLancamentos>;
  return typeof candidate.version === 'string' && isLancamentosMap(candidate.data);
}

async function loadVersionedState(tab: 'novos' | 'usados'): Promise<VersionedState> {
  const versioned = await kvGet<unknown>(VERSIONED_KEY(tab), { throwOnError: true });
  if (versioned !== null) {
    if (!isVersionedLancamentos(versioned)) {
      throw new Error('Os lançamentos de comissão salvos estão em formato inválido.');
    }
    return { version: versioned.version, data: versioned.data };
  }

  const legacy = await kvGet<unknown>(LEGACY_KEY(tab), { throwOnError: true });
  if (legacy === null) return { version: null, data: {} };
  if (!isLancamentosMap(legacy)) {
    throw new Error('Os lançamentos de comissão antigos estão em formato inválido.');
  }
  return { version: null, data: legacy };
}

function isVersionConflict(error: unknown): boolean {
  return error instanceof Error
    && error.message.startsWith('Este registro já foi salvo ou alterado em outra operação.');
}

export async function loadLancamentos(tab: 'novos' | 'usados'): Promise<LancamentosMap> {
  return (await loadVersionedState(tab)).data;
}

/** Reaplica a atualização sobre a versão mais recente se outra gravação vencer a corrida. */
export async function updateLancamentos(
  tab: 'novos' | 'usados',
  update: (current: LancamentosMap) => LancamentosMap,
): Promise<LancamentosMap> {
  const key = VERSIONED_KEY(tab);

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt++) {
    const current = await loadVersionedState(tab);
    const next = update(current.data);
    if (next === current.data) return current.data;

    try {
      await kvCompareAndSet(key, {
        version: crypto.randomUUID(),
        data: next,
      }, current.version);
      return next;
    } catch (error) {
      if (!isVersionConflict(error)) throw error;
      if (attempt === MAX_CAS_ATTEMPTS - 1) {
        throw new Error('Os lançamentos de comissão estão sendo alterados em outra operação. Tente novamente.');
      }
    }
  }

  throw new Error('Não foi possível salvar os lançamentos de comissão após várias tentativas.');
}

export async function updateLancamento(
  tab: 'novos' | 'usados',
  year: number,
  month: number,
  vendedor: string,
  update: (current: LancamentoComissao | undefined) => LancamentoComissao | undefined,
): Promise<LancamentosMap> {
  const pk = `${year}-${month}`;
  return updateLancamentos(tab, currentMap => {
    const current = currentMap[pk]?.[vendedor];
    const next = update(current);
    if (next === current || JSON.stringify(next ?? null) === JSON.stringify(current ?? null)) {
      return currentMap;
    }
    if (!next) return currentMap;
    return {
      ...currentMap,
      [pk]: { ...(currentMap[pk] ?? {}), [vendedor]: next },
    };
  });
}

export async function deleteLancamento(
  tab: 'novos' | 'usados',
  year: number,
  month: number,
  vendedor: string,
): Promise<LancamentosMap> {
  const pk = `${year}-${month}`;
  return updateLancamentos(tab, currentMap => {
    const period = currentMap[pk];
    if (!period || !(vendedor in period)) return currentMap;
    const { [vendedor]: _removed, ...remaining } = period;
    return { ...currentMap, [pk]: remaining };
  });
}
