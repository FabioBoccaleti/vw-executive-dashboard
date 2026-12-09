import { kvGet, kvSet } from '@/lib/kvClient';
import type { VendasResultadoRow, VendasResultadoSubTab } from './vendasResultadoStorage';

export type CargoGestao = 'gerente' | 'supervisor';

export type DepartamentoGestao = 'novos' | 'usados' | 'vd_frotista' | 'pecas' | 'oficina' | 'funilaria';

export const CARGO_GESTAO_LABEL: Record<CargoGestao, string> = {
  gerente: 'Gerente',
  supervisor: 'Supervisor',
};

export const DEPARTAMENTOS_GESTAO: { id: DepartamentoGestao; label: string }[] = [
  { id: 'novos',       label: 'Novos' },
  { id: 'usados',      label: 'Usados' },
  { id: 'vd_frotista', label: 'Venda Direta / Frotista' },
  { id: 'pecas',       label: 'Peças' },
  { id: 'oficina',     label: 'Oficina' },
  { id: 'funilaria',   label: 'Funilaria' },
];

export interface GerenteSupervisor {
  id: string;
  nome: string;
  cargo: CargoGestao;
  departamentos: DepartamentoGestao[];
  /** Data de entrada no cargo (ISO 'YYYY-MM-DD'). */
  dataInicio: string;
  /** Data de saída do cargo (ISO 'YYYY-MM-DD'); vazio = ainda no cargo. */
  dataFim?: string;
  pagarComissao: boolean;
}

const KEY = 'vendas_gerentes_supervisores';

export async function loadGerentesSupervisores(): Promise<GerenteSupervisor[]> {
  try {
    const data = await kvGet<GerenteSupervisor[]>(KEY);
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

export async function saveGerentesSupervisores(items: GerenteSupervisor[]): Promise<boolean> {
  return kvSet(KEY, items);
}

export function normalizeNomePessoa(nome: string | null | undefined): string {
  return (nome ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Converte 'DD/MM/AAAA' ou 'AAAA-MM-DD' (com ou sem hora) para 'AAAA-MM-DD'. */
export function toISODate(dateStr: string | null | undefined): string | null {
  const s = (dateStr ?? '').trim();
  let m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

const TAB_TO_DEPARTAMENTO: Record<VendasResultadoSubTab, DepartamentoGestao> = {
  novos:  'novos',
  usados: 'usados',
  direta: 'vd_frotista',
};

/**
 * Indica se a comissão (e DSR/Provisões/Encargos) da venda deve ser zerada:
 * vendedor cadastrado como gerente/supervisor com "não pagar comissão",
 * gestor do departamento da aba e com a data da venda dentro do período no cargo.
 */
export function isComissaoBloqueada(
  cadastros: GerenteSupervisor[],
  vendedor: string | null | undefined,
  tab: VendasResultadoSubTab,
  dataVenda: string | null | undefined,
): boolean {
  if (cadastros.length === 0) return false;
  const nome = normalizeNomePessoa(vendedor);
  if (!nome) return false;
  const data = toISODate(dataVenda);
  if (!data) return false;
  const depto = TAB_TO_DEPARTAMENTO[tab];
  return cadastros.some(c =>
    !c.pagarComissao &&
    normalizeNomePessoa(c.nome) === nome &&
    c.departamentos.includes(depto) &&
    !!c.dataInicio && data >= c.dataInicio &&
    (!c.dataFim || data <= c.dataFim),
  );
}

/** Versão para telas somente-leitura: zera comissaoVenda/dsr das vendas bloqueadas. */
export function applyGerenteSemComissao(
  rows: VendasResultadoRow[],
  tab: VendasResultadoSubTab,
  cadastros: GerenteSupervisor[],
): VendasResultadoRow[] {
  if (cadastros.length === 0) return rows;
  return rows.map(r =>
    isComissaoBloqueada(cadastros, r.vendedor, tab, r.dataVenda)
      ? { ...r, comissaoVenda: '0', dsr: '0' }
      : r,
  );
}
