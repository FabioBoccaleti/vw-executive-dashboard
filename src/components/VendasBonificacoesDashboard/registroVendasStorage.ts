import { kvGet, kvSet } from '@/lib/kvClient';
import { syncVendasFromRegistro } from './vendasResultadoStorage';

const KEY_NOVOS    = 'registro_vendas_novos';
const KEY_FROTISTA = 'registro_vendas_frotista';
const KEY_USADOS   = 'registro_vendas_usados';

export type RegistroSubTab = 'novos' | 'frotista' | 'usados';
export type RegistroTransacaoDestino = RegistroSubTab | 'naoConsiderada';
export type RegistroTransacaoStatus = RegistroTransacaoDestino | 'pendente';
export type RegistroTransacaoRegras = Record<string, RegistroTransacaoDestino>;

const KEY_TRANSACAO_REGRAS = 'registro_vendas_transacao_regras';
const TRANSACAO_SEM_CODIGO = '__SEM_TRANSACAO__';

/** Valores de TIPO_TRANSACAO que pertencem a cada aba */
export const TRANSACAO_MAP: Record<RegistroSubTab, string[]> = {
  novos:    ['V21', 'V07'],
  frotista: ['VD'],
  usados:   ['U21', 'U07'],
};

function normalizeTransacao(code: string): string {
  return code.trim().toUpperCase() || TRANSACAO_SEM_CODIGO;
}

export function getTransacaoLabel(code: string): string {
  return normalizeTransacao(code) === TRANSACAO_SEM_CODIGO ? '(sem transação)' : code.trim().toUpperCase();
}

export function createDefaultRegistroTransacaoRegras(): RegistroTransacaoRegras {
  return Object.fromEntries(
    Object.entries(TRANSACAO_MAP).flatMap(([tab, codes]) => codes.map(code => [normalizeTransacao(code), tab])),
  ) as RegistroTransacaoRegras;
}

export function getRegistroTransacaoStatus(
  code: string,
  rules: RegistroTransacaoRegras,
): RegistroTransacaoStatus {
  return rules[normalizeTransacao(code)] ?? 'pendente';
}

export function setRegistroTransacaoDestino(
  rules: RegistroTransacaoRegras,
  code: string,
  destination: RegistroTransacaoDestino,
): RegistroTransacaoRegras {
  return { ...rules, [normalizeTransacao(code)]: destination };
}

export async function loadRegistroTransacaoRegras(): Promise<RegistroTransacaoRegras | null> {
  const value = await kvGet<unknown>(KEY_TRANSACAO_REGRAS, { throwOnError: true });
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value) || !('destinos' in value)) {
    throw new Error('Configuração de transações de veículos inválida no armazenamento.');
  }
  const destinos = (value as { destinos: unknown }).destinos;
  if (typeof destinos !== 'object' || destinos === null || Array.isArray(destinos)) {
    throw new Error('Lista de destinos de transações inválida no armazenamento.');
  }
  const validDestinations = new Set<RegistroTransacaoDestino>(['novos', 'frotista', 'usados', 'naoConsiderada']);
  const rules: RegistroTransacaoRegras = {};
  for (const [code, destination] of Object.entries(destinos)) {
    if (typeof destination !== 'string' || !validDestinations.has(destination as RegistroTransacaoDestino)) {
      throw new Error(`Destino inválido para a transação ${code}.`);
    }
    rules[normalizeTransacao(code)] = destination as RegistroTransacaoDestino;
  }
  return rules;
}

export async function saveRegistroTransacaoRegras(rules: RegistroTransacaoRegras): Promise<void> {
  const saved = await kvSet(KEY_TRANSACAO_REGRAS, { destinos: rules });
  if (!saved) throw new Error('O servidor não confirmou o salvamento das regras de transações.');
}

export interface RegistroVendasRow {
  id: string;
  chassi: string;
  modelo: string;
  nomeCliente: string;
  valVenda: string;
  nfVenda: string;
  nfEntrada: string;
  valCusto: string;
  dtaEntrada: string;
  dtaVenda: string;
  nomeCor: string;
  nomeVendedor: string;
  transacao: string;
  highlight?: boolean;
  annotation?: string;
  periodoImport?: string; // "YYYY-MM" — período declarado na importação, tem prioridade sobre dtaVenda
}

function keyFor(tab: RegistroSubTab): string {
  return { novos: KEY_NOVOS, frotista: KEY_FROTISTA, usados: KEY_USADOS }[tab];
}

export async function loadRegistroRows(tab: RegistroSubTab): Promise<RegistroVendasRow[]> {
  try {
    const data = await kvGet(keyFor(tab));
    if (Array.isArray(data)) return data as RegistroVendasRow[];
    return [];
  } catch {
    return [];
  }
}

export async function saveRegistroRows(tab: RegistroSubTab, rows: RegistroVendasRow[]): Promise<boolean> {
  try {
    const saved = await kvSet(keyFor(tab), rows);
    if (!saved) return false;
    // Sincroniza automaticamente com a aba de Vendas correspondente
    syncVendasFromRegistro(tab, rows).catch(() => { /* não bloqueia o save */ });
    return true;
  } catch {
    return false;
  }
}

/** Adiciona linhas (sem verificação de duplicata — entra tudo) */
export async function appendRegistroRows(
  tab: RegistroSubTab,
  newRows: Omit<RegistroVendasRow, 'id'>[],
): Promise<{ added: number }> {
  const existing = await loadRegistroRows(tab);
  const toAdd: RegistroVendasRow[] = newRows.map(r => ({ ...r, id: crypto.randomUUID() }));
  const saved = await saveRegistroRows(tab, [...existing, ...toAdd]);
  if (!saved) throw new Error(`Não foi possível salvar as vendas da aba ${tab}.`);
  return { added: toAdd.length };
}

/** Substitui todos os dados da aba (usado na importação por Excel) */
export async function replaceRegistroRows(
  tab: RegistroSubTab,
  rows: Omit<RegistroVendasRow, 'id'>[],
): Promise<{ total: number }> {
  const withIds: RegistroVendasRow[] = rows.map(r => ({ ...r, id: crypto.randomUUID() }));
  const saved = await saveRegistroRows(tab, withIds);
  if (!saved) throw new Error(`Não foi possível substituir as vendas da aba ${tab}.`);
  return { total: withIds.length };
}

// ─── Parser de linha TXT ──────────────────────────────────────────────────────

const COL: Record<string, number> = {};

export function initColMap(headers: string[]): void {
  headers.forEach((h, i) => { COL[h.trim()] = i; });
}

function col(fields: string[], name: string): string {
  const idx = COL[name];
  return idx !== undefined ? (fields[idx] ?? '').trim() : '';
}

/**
 * Parseia todas as linhas de um arquivo TXT (separador `;`)
 * e distribui por sub-aba conforme TIPO_TRANSACAO.
 */
export type ParsedRegistroVendasTxt = Record<RegistroSubTab, Omit<RegistroVendasRow, 'id'>[]> & {
  todas: Omit<RegistroVendasRow, 'id'>[];
};

export function parseTxtLines(content: string): ParsedRegistroVendasTxt {
  // Um novo registro (ou o cabeçalho) começa sempre com letra ou dígito.
  // Linhas iniciando com espaço, tab ou ';' são continuação do registro anterior
  // (campo de descrição multi-linha do ERP ou colunas extras na mesma linha lógica).
  const rawLines = content.split(/\r?\n/);
  const lines: string[] = [];
  for (const raw of rawLines) {
    if (!raw.trim()) continue;
    if (lines.length === 0 || /^[A-Za-z\d]/.test(raw)) {
      lines.push(raw);
    } else {
      lines[lines.length - 1] += raw;
    }
  }
  if (lines.length < 2) return { novos: [], frotista: [], usados: [], todas: [] };

  initColMap(lines[0].split(';'));

  const result: Record<RegistroSubTab, Omit<RegistroVendasRow, 'id'>[]> = {
    novos: [], frotista: [], usados: [],
  };
  const todas: Omit<RegistroVendasRow, 'id'>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const fields = lines[i].split(';');
    const transacao = col(fields, 'TIPO_TRANSACAO').toUpperCase().trim();

    const row: Omit<RegistroVendasRow, 'id'> = {
      chassi:       col(fields, 'CHASSI'),
      modelo:       col(fields, 'DES_MODELO'),
      nomeCliente:  col(fields, 'CLIENTE') || col(fields, 'NOME_CLIENTE') || col(fields, 'DES_CLIENTE'),
      valVenda:     col(fields, 'VAL_VENDA'),
      nfVenda:      col(fields, 'NUMERO_NOTA_FISCAL'),
      nfEntrada:    col(fields, 'NUMERO_NOTA_NFENTRADA'),
      valCusto:     col(fields, 'VAL_CUSTO_CONTABIL'),
      dtaEntrada:   col(fields, 'DTA_ENTRADA'),
      dtaVenda:     col(fields, 'DTA_VENDA'),
      nomeCor:      col(fields, 'NOME_COR'),
      nomeVendedor: col(fields, 'NOME_VENDEDOR'),
      transacao,
    };
    todas.push(row);

    const tab = (Object.entries(TRANSACAO_MAP) as [RegistroSubTab, string[]][])
      .find(([, values]) => values.includes(transacao))?.[0];
    if (tab) result[tab].push(row);
  }

  return { ...result, todas };
}
