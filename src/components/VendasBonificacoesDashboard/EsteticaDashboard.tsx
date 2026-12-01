import { Fragment, useState, useEffect, useRef, useMemo, type ChangeEvent } from 'react';
import { useAuth } from '@/contexts/useAuth';
import { Button } from '@/components/ui/button';
import {
  LogOut, Layers, Pencil, Trash2, Check, X, Plus, Search,
  FilterX, BarChart2, TableProperties, Download, Upload, BookOpen, Lock, LockOpen, FilePlus,
  Banknote, CheckCircle2, AlertCircle, Printer, Calculator, NotebookPen,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  loadEsteticaRows, saveEsteticaRows, createEmptyEsteticaRow,
  recalcEsteticaRow, type EsteticaRow,
} from './esteticaStorage';
import {
  loadEsteticaVendedores, loadEsteticaVendedoresAcessorios, loadEsteticaProdutos,
  loadEsteticaAliquotas, loadEsteticaRegras, type RegraRemuneracao,
} from '@/components/CadastrosPage/cadastrosStorage';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
import { EsteticaAnalise } from './EsteticaAnalise';
import { EsteticaDemonstrativo } from './EsteticaDemonstrativo';

// ─── Campos calculados (somente leitura no modo edição) ──────────────────────
const CALC_READONLY_KEYS = new Set<string>(['receitaLiquida', 'lucroBruto', 'impostos', 'comissaoVendedor', 'comissaoVendedorAcessorios', 'situacao', 'custoPrestador']);
const DATE_READONLY_KEYS  = new Set<string>(['dataRegistro']);
const RESULTADO_KEYS     = new Set<string>(['lucroBruto']);
const RL_KEY             = 'receitaLiquida';

// Campos obrigatórios — bloqueia salvar se vazios
const REQUIRED_KEYS: (keyof EsteticaRow)[] = [
  'numeroOS', 'chassi', 'codigoCliente', 'nomeCliente', 'produto', 'valorVenda', 'vendedor', 'vendedorAcessorios',
];
const REQUIRED_LABELS: Record<string, string> = {
  numeroOS: 'Nº Ordem de Serviço',
  chassi: 'Chassi',
  codigoCliente: 'Código do Cliente',
  nomeCliente: 'Nome do Cliente',
  produto: 'Produto',
  valorVenda: 'Valor da Venda',
  vendedor: 'Vendedor',
  vendedorAcessorios: 'Vendedor de Serviço de Estética',
};

type RegisterDraft = {
  numeroOS: string; chassi: string; codigoCliente: string; nomeCliente: string;
  produto: string; valorVenda: string; custoPrestador: string;
  vendedor: string; vendedorAcessorios: string;
};
const EMPTY_REGISTER_DRAFT: RegisterDraft = {
  numeroOS: '', chassi: '', codigoCliente: '', nomeCliente: '',
  produto: '', valorVenda: '', custoPrestador: '', vendedor: '', vendedorAcessorios: '',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function fmtCurrency(raw: string): string {
  if (!raw) return '—';
  const n = parseFloat(raw);
  return isNaN(n) ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function toDisplayNumber(raw: string): string {
  if (!raw) return '';
  const n = parseFloat(raw);
  return isNaN(n) ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseBrazilianNumber(input: string): string {
  const s = input.trim().replace(/R\$\s*/g, '');
  if (!s) return '';
  const lastComma  = s.lastIndexOf(',');
  const lastPeriod = s.lastIndexOf('.');
  const normalized = lastComma > lastPeriod
    ? s.replace(/\./g, '').replace(',', '.')
    : s.replace(/,/g, '');
  const n = parseFloat(normalized);
  return isNaN(n) ? '' : String(n);
}

function fmtDate(v: string): string {
  if (!v) return '';
  const [y, m, d] = v.split('-');
  return y && m && d ? `${d}/${m}/${y}` : v;
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtPct(raw: string, base: string): string {
  const lb = parseFloat(raw);
  const rl = parseFloat(base);
  if (!rl || isNaN(lb) || isNaN(rl)) return '—';
  return (lb / rl * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
}

// ─── Column definitions ───────────────────────────────────────────────────────
type ColType = 'text' | 'currency' | 'date';
interface ColDef { key: keyof EsteticaRow; label: string; type: ColType; width: number; }

const COLUMNS: ColDef[] = [
  { key: 'dataRegistro',      label: 'Data de Registro',         type: 'date',     width: 130 },
  { key: 'dataEncerramento', label: 'Data de Encerramento',     type: 'date',     width: 155 },
  { key: 'numeroOS',         label: 'Nº Ordem de Serviço',      type: 'text',     width: 160 },
  { key: 'chassi',           label: 'Chassi',                   type: 'text',     width: 150 },
  { key: 'codigoCliente',  label: 'Código do Cliente',        type: 'text',     width: 130 },
  { key: 'nomeCliente',    label: 'Nome do Cliente',          type: 'text',     width: 185 },
  { key: 'produto',        label: 'Produto',                  type: 'text',     width: 165 },
  { key: 'valorVenda',     label: 'Valor da Venda',           type: 'currency', width: 140 },
  { key: 'impostos',       label: 'Impostos',                 type: 'currency', width: 125 },
  { key: 'receitaLiquida', label: 'Receita Líquida',          type: 'currency', width: 140 },
  { key: 'custoPrestador', label: 'Custo Prestador',          type: 'currency', width: 140 },
  { key: 'lucroBruto',                  label: 'Lucro Bruto',                        type: 'currency', width: 130 },
  { key: 'vendedor',                   label: 'Vendedor',                           type: 'text',     width: 160 },
  { key: 'vendedorAcessorios',         label: 'Vendedor de Serviço de Estética',    type: 'text',     width: 195 },
  { key: 'comissaoVendedor',           label: 'Comissão Vendedor',                  type: 'currency', width: 160 },
  { key: 'comissaoVendedorAcessorios', label: 'Comissão Vendedor de Serviço de Estética', type: 'currency', width: 230 },
  { key: 'nfPrestador',               label: 'Número NF Prestador do Serviço',   type: 'text',     width: 200 },
  { key: 'situacao',                   label: 'Situação',                           type: 'text',     width: 130 },
];

// % Lucro Bruto is displayed as extra column (not stored)
const EXTRA_PCT_LABEL = '% Lucro Bruto';

// ─── Export to Excel ──────────────────────────────────────────────────────────
async function exportExcel(exportRows: EsteticaRow[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sorana Executive Dashboard';
  wb.created = new Date();
  const ws = wb.addWorksheet('Estética Audi', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 2 }],
    properties: { tabColor: { argb: 'FF6366F1' } },
  });
  const allLabels = [...COLUMNS.map(c => c.label), EXTRA_PCT_LABEL];
  ws.columns = allLabels.map(() => ({ width: 18 }));
  const today = new Date().toLocaleDateString('pt-BR');
  const titleRow = ws.addRow([`Análise e Controle de Vendas de Estética na Audi — ${today}`]);
  ws.mergeCells(1, 1, 1, allLabels.length);
  titleRow.height = 30;
  titleRow.eachCell(cell => {
    cell.fill  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF312E81' } };
    cell.font  = { color: { argb: 'FFFFFFFF' }, bold: true, size: 13 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  const headerRow = ws.addRow(allLabels);
  headerRow.height = 36;
  headerRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4338CA' } };
    cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 9.5 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: allLabels.length } };
  const BTHIN = { style: 'thin' as const, color: { argb: 'FFE2E8F0' } };
  const BRL_FMT = '"R$"\\ #,##0.00';
  exportRows.forEach((row, ri) => {
    const bg = ri % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    const pct = fmtPct(row.lucroBruto, row.receitaLiquida);
    const values = [
      ...COLUMNS.map(col => {
        if (col.type === 'currency') return parseFloat(row[col.key] as string) || null;
        if (col.type === 'date') {
          const v = row[col.key] as string;
          if (!v) return null;
          const [y, m, d] = v.split('-');
          return (y && m && d) ? new Date(+y, +m - 1, +d) : v;
        }
        return (row[col.key] as string) || '';
      }),
      pct,
    ];
    const dr = ws.addRow(values);
    dr.height = 17;
    dr.eachCell({ includeEmpty: true }, (cell, ci) => {
      const col = COLUMNS[ci - 1];
      cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = { top: BTHIN, bottom: BTHIN, left: BTHIN, right: BTHIN };
      if (!col) { cell.alignment = { horizontal: 'right', vertical: 'middle' }; cell.font = { size: 9.5 }; return; }
      if (col.type === 'currency') {
        cell.numFmt = BRL_FMT;
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.font = { size: 9.5, name: 'Courier New' };
      } else if (col.type === 'date') {
        if (cell.value instanceof Date) cell.numFmt = 'DD/MM/YYYY';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.font = { size: 9.5 };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
        cell.font = { size: 9.5 };
      }
    });
  });
  const currencyCols = COLUMNS.reduce<number[]>((acc, c, i) => { if (c.type === 'currency') acc.push(i); return acc; }, []);
  const totals = COLUMNS.map((col, i) => {
    if (i === 0) return 'TOTAL';
    if (col.type === 'currency') return exportRows.reduce((s, r) => s + (parseFloat(r[col.key] as string) || 0), 0);
    return null;
  });
  const totalRow = ws.addRow([...totals, null]);
  totalRow.height = 22;
  totalRow.eachCell({ includeEmpty: true }, (cell, ci) => {
    const col = COLUMNS[ci - 1];
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF312E81' } };
    if (col?.type === 'currency') {
      cell.numFmt = BRL_FMT;
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.font = { bold: true, size: 10, color: { argb: 'FFE0E7FF' }, name: 'Courier New' };
    } else {
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
      cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    }
  });
  void currencyCols;
  const buf = await wb.xlsx.writeBuffer();
  const dateStr = new Date().toISOString().split('T')[0];
  saveAs(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `peliculas-audi-${dateStr}.xlsx`
  );
}

// ─── Filter helpers ───────────────────────────────────────────────────────────
type FilterValues = Partial<Record<keyof EsteticaRow, string>>;
function rowMatchesFilters(row: EsteticaRow, filters: FilterValues): boolean {
  for (const [key, term] of Object.entries(filters) as [keyof EsteticaRow, string][]) {
    if (!term) continue;
    const cell = (row[key] ?? '').toString().toLowerCase();
    if (!cell.includes(term.toLowerCase().trim())) return false;
  }
  return true;
}

// ─── CurrencyCell ─────────────────────────────────────────────────────────────
interface CurrencyCellProps { value: string; onChange: (v: string) => void; }
function CurrencyCell({ value, onChange }: CurrencyCellProps) {
  const [local, setLocal] = useState(() => toDisplayNumber(value));
  return (
    <input
      type="text"
      value={local}
      onChange={e => setLocal(e.target.value)}
      onFocus={e => e.target.select()}
      onBlur={() => { const p = parseBrazilianNumber(local); onChange(p); setLocal(toDisplayNumber(p)); }}
      className="w-full text-right bg-white border border-indigo-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 font-mono tabular-nums"
      placeholder="0,00"
    />
  );
}

// ─── InsertZoneTr ─────────────────────────────────────────────────────────────
function InsertZoneTr({ colSpan, onInsert }: { colSpan: number; onInsert: () => void }) {
  return (
    <tr className="group/ins" style={{ height: '10px' }}>
      <td colSpan={colSpan} className="p-0 relative" style={{ height: '10px' }}>
        <div className="absolute inset-x-0 inset-y-0 flex items-center justify-center z-30 opacity-0 group-hover/ins:opacity-100 pointer-events-none group-hover/ins:pointer-events-auto transition-all duration-150">
          <div className="absolute inset-x-0 top-1/2 h-px bg-indigo-400" />
          <button
            onClick={onInsert}
            className="relative z-10 flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-indigo-500 text-white rounded-full shadow-md hover:bg-indigo-600 active:scale-95 transition-all"
          >
            <Plus className="w-3 h-3" />
            Inserir linha aqui
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className={`bg-white rounded-xl border-l-4 shadow-sm p-4 flex flex-col gap-1 ${color}`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-xl font-bold text-slate-800 font-mono tabular-nums leading-tight">{value}</span>
      {sub && <span className="text-xs text-slate-400">{sub}</span>}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
interface EsteticaDashboardProps {
  onBack: () => void;
  onOpenCadastros?: () => void;
}

export function EsteticaDashboard({ onBack, onOpenCadastros }: EsteticaDashboardProps) {
  const [rows, setRows]           = useState<EsteticaRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EsteticaRow | null>(null);
  const [deleteId, setDeleteId]   = useState<string | null>(null);
  const [saving, setSaving]       = useState(false);
  const [loading, setLoading]     = useState(true);
  const [filters, setFilters]     = useState<FilterValues>({});
  const [activeTab, setActiveTab] = useState<'tabela' | 'analise'>('analise');
  const { canAccessVendasSub, isAdmin, session } = useAuth();
  const canTabela = isAdmin() || canAccessVendasSub('estetica.tabela');
  const canAnalise = isAdmin() || canAccessVendasSub('estetica.analise');
  const [importPreview, setImportPreview] = useState<EsteticaRow[] | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [lockPromptId, setLockPromptId] = useState<string | null>(null);
  const [lockPassword, setLockPassword] = useState('');
  const lockInputRef = useRef<HTMLInputElement>(null);
  // Encerrada + comissão paga: desbloqueio durante edição
  const [encerradaUnlockedIds, setEncerradaUnlockedIds] = useState<Set<string>>(new Set());
  const [showEncerradaLockPrompt, setShowEncerradaLockPrompt] = useState(false);
  const [encerradaLockPassword, setEncerradaLockPassword] = useState('');
  const [deletePasswordPromptId, setDeletePasswordPromptId] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerDraft, setRegisterDraft] = useState<RegisterDraft>(EMPTY_REGISTER_DRAFT);
  const [processosAndamento, setProcessosAndamento] = useState(false);
  const [aguardandoFinalizado, setAguardandoFinalizado] = useState(false);

  // ── Observações por linha (popover) ────────────────────────────────────────
  const [obsPopoverId, setObsPopoverId] = useState<string | null>(null);
  const [obsDraft, setObsDraft]         = useState('');
  const obsTextareaRef = useRef<HTMLTextAreaElement>(null);

  // ── Liberar PGTO NF Prestador ───────────────────────────────────────────────
  // ── Simulador ─────────────────────────────────────────────────────────────
  const [showSimulador, setShowSimulador] = useState(false);
  const [simVenda, setSimVenda] = useState('');
  const [simCusto, setSimCusto] = useState('');

  const [showLiberarNFModal, setShowLiberarNFModal] = useState(false);
  const [liberarNFStep, setLiberarNFStep] = useState<1 | 2>(1);
  const [liberarNFInput, setLiberarNFInput] = useState('');
  const [liberarNFRows, setLiberarNFRows] = useState<EsteticaRow[]>([]);
  const [liberarNFNotFound, setLiberarNFNotFound] = useState(false);
  const [liberarNFValorInformado, setLiberarNFValorInformado] = useState('');
  const [liberarNFLiberado, setLiberarNFLiberado] = useState(false);
  const [liberarNFValidador, setLiberarNFValidador] = useState(() => session?.username ?? '');
  const [liberarNFAssinatura, setLiberarNFAssinatura] = useState('');
  const [liberarNFDataHora, setLiberarNFDataHora] = useState('');

  // ── Demonstrativos de Comissão ─────────────────────────────────────────────
  const [showDemonstrativo, setShowDemonstrativo] = useState(false);
  const handlePagarComissoes = async (updatedRows: EsteticaRow[]) => {
    setRows(updatedRows);
    const ok = await persist(updatedRows);
    if (ok) toast.success('Comissão(s) marcada(s) como paga(s).');
  };

  // Listas de cadastro para selectors
  const [cadastroVendedores, setCadastroVendedores] = useState<string[]>([]);
  const [cadastroVendedoresAcessorios, setCadastroVendedoresAcessorios] = useState<string[]>([]);
  const [cadastroProdutos, setCadastroProdutos] = useState<string[]>([]);
  const [cadastroProdutosMap, setCadastroProdutosMap] = useState<Record<string, string>>({});
  const [aliquotaTotal, setAliquotaTotal] = useState(0);
  const [regras, setRegras] = useState<RegraRemuneracao[]>([]);
  const [vendedoresCompletos, setVendedoresCompletos] = useState<Array<{ nome: string; cargo: string }>>([]);

  useEffect(() => {
    loadEsteticaRows().then(r => { setRows(r); setLoading(false); });
    loadEsteticaVendedores().then(list => {
      setCadastroVendedores(list.filter(v => v.ativo !== false).map(v => v.nome));
      setVendedoresCompletos(list.map(v => ({ nome: v.nome, cargo: v.cargo })));
    });
    loadEsteticaVendedoresAcessorios().then(list => setCadastroVendedoresAcessorios(list.filter(v => v.ativo !== false).map(v => v.nome)));
    loadEsteticaProdutos().then(list => {
      setCadastroProdutos(list.map(p => p.nome));
      const map: Record<string, string> = {};
      list.forEach(p => { if (p.nome) map[p.nome] = p.custo ?? ''; });
      setCadastroProdutosMap(map);
    });
    loadEsteticaAliquotas().then(list => {
      const TIPOS = ['iss', 'pis', 'cofins'];
      const total = list
        .filter(a => TIPOS.includes(a.tipoImposto.toLowerCase()))
        .reduce((s, a) => s + (parseFloat(a.aliquota) || 0), 0);
      setAliquotaTotal(total);
    });
    loadEsteticaRegras().then(r => setRegras(r));
  }, []);

  const comissaoCtx = useMemo(() => ({
    regras,
    vendedores: vendedoresCompletos,
  }), [regras, vendedoresCompletos]);

  useEffect(() => {
    if (activeTab === 'tabela' && tableContainerRef.current) {
      requestAnimationFrame(() => {
        if (tableContainerRef.current)
          tableContainerRef.current.scrollTop = tableContainerRef.current.scrollHeight;
      });
    }
  }, [activeTab]);

  // Scroll automático para a linha em edição
  useEffect(() => {
    if (!editingId || !tableContainerRef.current) return;
    requestAnimationFrame(() => {
      const el = tableContainerRef.current?.querySelector(`tr[data-row-id="${editingId}"]`) as HTMLElement | null;
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, [editingId]);

  // Focar input de senha sem causar scroll horizontal
  useEffect(() => {
    if (lockPromptId && lockInputRef.current) {
      lockInputRef.current.focus({ preventScroll: true });
    }
  }, [lockPromptId]);

  const persist = async (updated: EsteticaRow[]): Promise<boolean> => {
    setSaving(true);
    try {
      const ok = await saveEsteticaRows(updated);
      if (!ok) toast.error('Erro ao salvar. Verifique sua conexão.');
      return ok;
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (row: EsteticaRow) => {
    setDeleteId(null);
    setEditingId(row.id);
    setEditDraft(recalcEsteticaRow({ ...row }, aliquotaTotal, comissaoCtx));
  };

  const cancelEdit = () => {
    if (editingId) {
      setUnlockedIds(prev => { const s = new Set(prev); s.delete(editingId); return s; });
      setEncerradaUnlockedIds(prev => { const s = new Set(prev); s.delete(editingId); return s; });
    }
    setShowEncerradaLockPrompt(false);
    setEncerradaLockPassword('');
    setEditingId(null);
    setEditDraft(null);
  };

  const saveEdit = async () => {
    if (!editDraft) return;
    // Validação de campos obrigatórios
    const missing = REQUIRED_KEYS.filter(k => !editDraft[k]?.toString().trim());
    if (missing.length > 0) {
      toast.error(`Preencha os campos obrigatórios: ${missing.map(k => REQUIRED_LABELS[k]).join(', ')}`);
      return;
    }
    // Se Data de Encerramento preenchida, Custo Prestador é obrigatório
    if (editDraft.dataEncerramento?.trim() && !editDraft.custoPrestador?.trim()) {
      toast.error('Preencha o Custo do Prestador antes de encerrar a OS.');
      return;
    }
    const updated = rows.map(r => r.id === editDraft.id ? editDraft : r);
    // Remover desbloqueio ao salvar (cadeado volta)
    setUnlockedIds(prev => { const s = new Set(prev); s.delete(editDraft.id); return s; });
    setEncerradaUnlockedIds(prev => { const s = new Set(prev); s.delete(editDraft.id); return s; });
    setShowEncerradaLockPrompt(false);
    setEncerradaLockPassword('');
    setRows(updated);
    setEditingId(null);
    setEditDraft(null);
    await persist(updated);
    toast.success('Linha salva com sucesso');
  };

  const changeField = (field: keyof EsteticaRow, value: string) =>
    setEditDraft(prev => {
      if (!prev) return prev;
      const base = { ...prev, [field]: value };
      if (field === 'produto') base.custoPrestador = cadastroProdutosMap[value] ?? '';
      const next = recalcEsteticaRow(base, aliquotaTotal, comissaoCtx);
      return next;
    });

  const insertAt = async (index: number) => {
    const row = createEmptyEsteticaRow();
    const updated = [...rows];
    updated.splice(index, 0, row);
    setRows(updated);
    await persist(updated);
    startEdit(row);
  };

  const deleteRow = async (id: string) => {
    const updated = rows.filter(r => r.id !== id);
    setRows(updated);
    setDeleteId(null);
    setDeletePasswordPromptId(null);
    setDeletePassword('');
    if (editingId === id) { setEditingId(null); setEditDraft(null); }
    const ok = await persist(updated);
    if (ok) toast.success('Registro removido com sucesso');
  };

  const anularRow = async (id: string) => {
    const updated = rows.map(r => r.id === id ? { ...r, situacao: 'Cancelada' } : r);
    setRows(updated);
    setDeleteId(null);
    await persist(updated);
    toast.success('Registro anulado');
  };

  const openObsPopover = (row: EsteticaRow) => {
    setObsPopoverId(row.id);
    setObsDraft(row.observacao ?? '');
    setTimeout(() => obsTextareaRef.current?.focus(), 50);
  };

  const saveObs = async (id: string) => {
    const updated = rows.map(r => r.id === id ? { ...r, observacao: obsDraft } : r);
    setRows(updated);
    setObsPopoverId(null);
    await persist(updated);
    toast.success('Observação salva');
  };

  const openLiberarNFModal = () => {
    setShowLiberarNFModal(true);
    setLiberarNFStep(1);
    setLiberarNFInput('');
    setLiberarNFRows([]);
    setLiberarNFNotFound(false);
    setLiberarNFValorInformado('');
    setLiberarNFLiberado(false);
    setLiberarNFValidador(session?.username ?? '');
    setLiberarNFAssinatura('');
    setLiberarNFDataHora('');
  };

  const abrirPDF = () => {
    const fmt = (v: string) => {
      const n = parseFloat(v);
      return isNaN(n) ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    };
    const totalCustoNF  = liberarNFRows.reduce((s, r) => s + (parseFloat(r.custoPrestador) || 0), 0);
    const totalVendaNF  = liberarNFRows.reduce((s, r) => s + (parseFloat(r.valorVenda) || 0), 0);
    const totalLucroNF  = liberarNFRows.reduce((s, r) => s + (parseFloat(r.lucroBruto) || 0), 0);
    const rowsHTML = liberarNFRows.map((r, i) => {
      const rl  = parseFloat(r.receitaLiquida) || 0;
      const lb  = parseFloat(r.lucroBruto) || 0;
      const pct = rl > 0 ? (lb / rl * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : '—';
      return `<tr style="background:${i % 2 === 0 ? '#ffffff' : '#f0fdf4'}">
        <td>${r.numeroOS || '—'}</td>
        <td>${r.nomeCliente || '—'}</td>
        <td>${r.produto || '—'}</td>
        <td class="money">${fmt(r.valorVenda)}</td>
        <td class="money red">${fmt(r.custoPrestador)}</td>
        <td class="money green">${fmt(r.lucroBruto)}</td>
        <td class="money amber">${pct}</td>
        <td class="center"><span class="nf-badge">${r.nfPrestador || '—'}</span></td>
      </tr>`;
    }).join('');
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8"/>
  <title>Comprovante de Liberação — NF ${liberarNFInput}</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',Arial,sans-serif;font-size:11px;color:#1e293b;background:#fff;padding:28px 32px}
    .header{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:16px;margin-bottom:18px;border-bottom:3px solid #059669}
    .header h1{font-size:20px;font-weight:900;color:#065f46;letter-spacing:-0.5px;display:flex;align-items:center;gap:8px}
    .header p{font-size:10.5px;color:#64748b;margin-top:3px}
    .nf-tag{background:#d1fae5;border:1.5px solid #6ee7b7;border-radius:999px;padding:5px 16px;font-size:12px;font-weight:800;color:#065f46;white-space:nowrap}
    .meta-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
    .meta-box{border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;background:#f8fafc}
    .meta-box label{font-size:8.5px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;display:block;margin-bottom:3px}
    .meta-box span{font-size:13px;font-weight:700;color:#1e293b}
    .meta-box .green{color:#059669}
    table{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:10.5px}
    thead tr{background:#064e3b;color:#fff}
    thead th{padding:8px 10px;font-weight:700;font-size:9px;text-transform:uppercase;letter-spacing:.05em}
    thead th.r{text-align:right}
    thead th.c{text-align:center}
    tbody td{padding:7px 10px;border-bottom:1px solid #e2e8f0}
    tfoot tr{background:#ecfdf5;border-top:2px solid #6ee7b7}
    tfoot td{padding:8px 10px;font-weight:800;font-size:11px}
    .money{text-align:right;font-family:monospace}
    .red{color:#dc2626}.green{color:#059669}.amber{color:#d97706}
    .center{text-align:center}
    .nf-badge{background:#d1fae5;border:1px solid #6ee7b7;border-radius:999px;padding:2px 10px;font-weight:700;color:#065f46;font-size:10px}
    .validation{display:flex;align-items:center;gap:12px;background:#d1fae5;border:1.5px solid #6ee7b7;border-radius:10px;padding:12px 18px;margin-bottom:18px}
    .validation .check{font-size:22px}
    .validation div p:first-child{font-size:13px;font-weight:800;color:#065f46}
    .validation div p:last-child{font-size:11px;color:#047857;font-family:monospace;margin-top:2px}
    .sig-section{margin-top:8px}
    .sig-section label{font-size:9px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.06em;display:block;margin-bottom:6px}
    .sig-grid{display:grid;grid-template-columns:1fr 1fr;gap:28px}
    .sig-box{border-top:2px solid #1e293b;padding-top:10px}
    .sig-box .value{font-size:13px;font-weight:700;color:#1e293b;min-height:22px}
    .footer{margin-top:20px;text-align:center;font-size:8.5px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:10px}
    @media print{body{padding:14px 18px}}
  </style>
</head>
<body>
  <div class="header">
    <div><h1>✓ PAGAMENTO LIBERADO</h1><p>Análise e Controle de Vendas de Estética na Audi — Comprovante de Liberação de Pagamento</p></div>
    <span class="nf-tag">NF Nº ${liberarNFInput}</span>
  </div>
  <div class="meta-grid">
    <div class="meta-box"><label>Data e Hora da Liberação</label><span>${liberarNFDataHora}</span></div>
    <div class="meta-box"><label>Nº NF Prestador</label><span class="green">${liberarNFInput}</span></div>
    <div class="meta-box"><label>Qtd de Registros</label><span>${liberarNFRows.length}</span></div>
    <div class="meta-box"><label>Total Custo Prestador</label><span class="green">${totalCustoNF.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span></div>
  </div>
  <table>
    <thead><tr>
      <th>Nº OS</th><th>Nome do Cliente</th><th>Produto</th>
      <th class="r">Valor da Venda</th><th class="r">Custo Prestador</th>
      <th class="r">Lucro Bruto</th><th class="r">% LB</th><th class="c">NF Prestador</th>
    </tr></thead>
    <tbody>${rowsHTML}</tbody>
    <tfoot><tr>
      <td colspan="3">Total (${liberarNFRows.length} registro${liberarNFRows.length !== 1 ? 's' : ''})</td>
      <td class="money">${totalVendaNF.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
      <td class="money red">${totalCustoNF.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
      <td class="money green">${totalLucroNF.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
      <td colspan="2"></td>
    </tr></tfoot>
  </table>
  <div class="validation">
    <span class="check">✓</span>
    <div>
      <p>Valores conferem — pagamento autorizado</p>
      <p>Total validado: ${totalCustoNF.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
    </div>
  </div>
  <div class="sig-section">
    <div class="sig-grid">
      <div class="sig-box"><label>Validado por</label><div class="value">${liberarNFValidador || ''}</div></div>
      <div class="sig-box"><label>Assinatura</label><div class="value">${liberarNFAssinatura || ''}</div></div>
    </div>
  </div>
  <div class="footer">Documento gerado em ${new Date().toLocaleString('pt-BR')} — Sistema Executive Dashboard · Análise e Controle de Vendas de Estética na Audi</div>
</body></html>`;
    const win = window.open('', '_blank', 'width=960,height=760');
    if (!win) { toast.error('Permita popups no navegador para abrir o PDF'); return; }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 500);
  };

  const buscarNFPrestador = () => {
    const nf = liberarNFInput.trim();
    if (!nf) return;
    const found = rows.filter(r => r.nfPrestador?.trim() === nf);
    setLiberarNFRows(found);
    if (found.length > 0) {
      setLiberarNFNotFound(false);
      setLiberarNFStep(2);
    } else {
      setLiberarNFNotFound(true);
    }
  };

  const registerVenda = async () => {
    const requiredFields: (keyof RegisterDraft)[] = ['numeroOS', 'chassi', 'codigoCliente', 'nomeCliente', 'produto', 'valorVenda', 'vendedor', 'vendedorAcessorios'];
    const missing = requiredFields.filter(k => !registerDraft[k]?.trim());
    if (missing.length > 0) {
      toast.error(`Preencha os campos obrigatórios: ${missing.map(k => REQUIRED_LABELS[k]).join(', ')}`);
      return;
    }
    const parsedValor = parseBrazilianNumber(registerDraft.valorVenda);
    const parsedCusto = parseBrazilianNumber(registerDraft.custoPrestador);
    const base = createEmptyEsteticaRow();
    const newRow = recalcEsteticaRow({
      ...base,
      dataRegistro: todayISO(),
      numeroOS: registerDraft.numeroOS.trim(),
      chassi: registerDraft.chassi.trim(),
      codigoCliente: registerDraft.codigoCliente.trim(),
      nomeCliente: registerDraft.nomeCliente.trim(),
      produto: registerDraft.produto,
      valorVenda: parsedValor,
      custoPrestador: parsedCusto,
      vendedor: registerDraft.vendedor,
      vendedorAcessorios: registerDraft.vendedorAcessorios,
    }, aliquotaTotal, comissaoCtx);
    const updated = [...rows, newRow];
    setRows(updated);
    await persist(updated);
    setShowRegisterModal(false);
    setRegisterDraft(EMPTY_REGISTER_DRAFT);
    toast.success('Venda registrada com sucesso');
  };

  const setFilter = (key: keyof EsteticaRow, value: string) =>
    setFilters(prev => ({ ...prev, [key]: value }));
  const clearFilters = () => setFilters({});
  const hasActiveFilters = Object.values(filters).some(v => !!v);

  const HIDDEN_IN_ANDAMENTO = new Set(['comissaoVendedor', 'comissaoVendedorAcessorios']);
  const visibleColumns = (processosAndamento || aguardandoFinalizado)
    ? COLUMNS.filter(c => !HIDDEN_IN_ANDAMENTO.has(c.key))
    : COLUMNS;

  const filteredRows = useMemo(
    () => {
      let result = hasActiveFilters ? rows.filter(r => rowMatchesFilters(r, filters)) : rows;
      if (processosAndamento) result = result.filter(r => r.situacao === 'Em Andamento');
      if (aguardandoFinalizado) result = result.filter(r => r.situacao === 'Encerrada');
      return result;
    },
    [rows, filters, hasActiveFilters, processosAndamento, aguardandoFinalizado]
  );

  // ── Analytics ──────────────────────────────────────────────────────────────
  const analytics = useMemo(() => {
    const base = filteredRows.filter(r => !!r.valorVenda);
    const totalVenda    = base.reduce((s, r) => s + (parseFloat(r.valorVenda)     || 0), 0);
    const totalImp      = base.reduce((s, r) => s + (parseFloat(r.impostos)       || 0), 0);
    const totalRL       = base.reduce((s, r) => s + (parseFloat(r.receitaLiquida) || 0), 0);
    const totalCusto    = base.reduce((s, r) => s + (parseFloat(r.custoPrestador) || 0), 0);
    const totalLucro    = base.reduce((s, r) => s + (parseFloat(r.lucroBruto)     || 0), 0);
    const pctMedio      = totalRL > 0 ? (totalLucro / totalRL) * 100 : 0;
    return { qtd: base.length, totalVenda, totalImp, totalRL, totalCusto, totalLucro, pctMedio };
  }, [filteredRows]);

  // ── Import Excel ───────────────────────────────────────────────────────────
  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const buf = await file.arrayBuffer();
      const wb  = XLSX.read(buf, { cellDates: true });
      const ws  = wb.Sheets[wb.SheetNames[0]];
      if (!ws) { toast.error('Planilha não encontrada no arquivo.'); return; }
      const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
      const dataRaws = (raw as unknown[][]).slice(2).filter(row => {
        const first = String(row[0] ?? '').trim();
        const hasData = row.some(c => c !== '' && c !== null && c !== undefined);
        return hasData && first !== 'TOTAL';
      });
      if (dataRaws.length === 0) { toast.error('Nenhum dado encontrado no arquivo.'); return; }
      const str = (v: unknown): string => {
        if (v === null || v === undefined || v === '') return '';
        return String(v).trim();
      };
      const cur = (v: unknown): string => {
        if (v === null || v === undefined || v === '') return '';
        const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.,-]/g, '').replace(',', '.'));
        return isNaN(n) ? '' : String(n);
      };
      const dat = (v: unknown): string => {
        if (!v) return '';
        if (v instanceof Date) {
          return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
        }
        const s = String(v).trim();
        const parts = s.split('/');
        if (parts.length === 3) return `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
        return s;
      };
      // Col mapping: 0:dataRegistro 1:numeroOS 2:codigoCliente 3:nomeCliente 4:produto
      //              5:valorVenda 6:impostos 7:receitaLiquida(skip) 8:custoPrestador
      const imported: EsteticaRow[] = dataRaws.map(row => {
        const draft = createEmptyEsteticaRow();
        draft.dataRegistro   = dat(row[0]);
        draft.numeroOS       = str(row[1]);
        draft.codigoCliente  = str(row[2]);
        draft.nomeCliente    = str(row[3]);
        draft.produto        = str(row[4]);
        draft.valorVenda     = cur(row[5]);
        draft.impostos       = cur(row[6]);
        draft.custoPrestador              = cur(row[8]);
        draft.vendedor                    = str(row[10]);
        draft.vendedorAcessorios          = str(row[11]);
        draft.comissaoVendedor            = cur(row[12]);
        draft.comissaoVendedorAcessorios  = cur(row[13]);
        draft.situacao                    = str(row[14]);
        return recalcEsteticaRow(draft, aliquotaTotal, comissaoCtx);
      });
      setImportPreview(imported);
    } catch {
      toast.error('Erro ao ler o arquivo. Verifique se é um Excel válido exportado por esta tela.');
    }
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    setRows(importPreview);
    setImportPreview(null);
    await persist(importPreview);
    toast.success(`${importPreview.length} ${importPreview.length === 1 ? 'registro importado' : 'registros importados'} com sucesso`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Carregando dados...</p>
        </div>
      </div>
    );
  }

  const totalCols = visibleColumns.length + 3; // # + colunas + % Lucro + Ações

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">

      {/* ── Header ── */}
      <header
        className="text-white shadow-lg flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #312e81 0%, #4338ca 100%)' }}
      >
        <div className="px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/15 rounded-lg">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight tracking-tight">
                Análise e Controle de Vendas de Estética na Audi
              </h1>
              <p className="text-indigo-200 text-xs mt-0.5">
                {hasActiveFilters
                  ? `${filteredRows.length} de ${rows.length} registros`
                  : `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {saving && (
              <span className="flex items-center gap-1.5 text-indigo-200 text-xs">
                <span className="w-3 h-3 border-2 border-indigo-200 border-t-transparent rounded-full animate-spin" />
                Salvando...
              </span>
            )}
            {hasActiveFilters && activeTab === 'tabela' && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1.5 text-xs text-indigo-100 border border-indigo-400/50 bg-indigo-700/40 hover:bg-indigo-700/70 rounded-md px-2.5 py-1 transition-colors"
              >
                <FilterX className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}
            {/* Abas */}
            <div className="flex items-center bg-white/10 rounded-lg p-0.5 gap-0.5">
              {canTabela && (
              <button
                onClick={() => setActiveTab('tabela')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${activeTab === 'tabela' ? 'bg-indigo-500 text-white shadow-sm' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
              >
                <TableProperties className="w-3.5 h-3.5" />
                Tabela
              </button>
              )}
              {canAnalise && (
              <button
                onClick={() => setActiveTab('analise')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${activeTab === 'analise' ? 'bg-indigo-500 text-white shadow-sm' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                Análise
              </button>
              )}
            </div>
            {onOpenCadastros && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenCadastros}
                className="text-white border border-white/30 hover:bg-white/15 gap-2"
              >
                <BookOpen className="w-4 h-4" />
                Cadastro
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDemonstrativo(true)}
              className="text-white border border-white/30 hover:bg-white/15 gap-2"
            >
              <Banknote className="w-4 h-4" />
              Demonstrativos
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="text-white border border-white/30 hover:bg-white/15 gap-2"
            >
              <LogOut className="w-4 h-4" />
              Voltar
            </Button>
          </div>
        </div>
      </header>

      {/* ── Content ── */}
      <div className="flex-1 flex flex-col min-h-0">

        {/* ── ABA ANÁLISE ── */}
        {activeTab === 'analise' && canAnalise && (
          <div className="flex-1 overflow-auto" style={{ maxHeight: 'calc(100vh - 72px)' }}>
            <EsteticaAnalise rows={rows} />
          </div>
        )}

        {/* ── ABA TABELA ── */}
        {activeTab === 'tabela' && canTabela && (
          <div className="flex-1 flex flex-col p-4 gap-3 min-h-0">
            <div
              ref={tableContainerRef}
              className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-auto flex-1"
              style={{ maxHeight: 'calc(100vh - 180px)' }}
            >
              <table className="border-collapse text-sm" style={{ width: 'max-content', minWidth: '100%' }}>
                <colgroup>
                  <col style={{ width: 56, minWidth: 56 }} />
                  {visibleColumns.map(c => (
                    <Fragment key={c.key}>
                      <col style={{ width: c.width, minWidth: c.width }} />
                      {c.key === 'lucroBruto' && <col style={{ width: 115, minWidth: 115 }} />}
                    </Fragment>
                  ))}
                  {/* Ações */}<col style={{ width: 110, minWidth: 110 }} />
                </colgroup>

                {/* ── THEAD ── */}
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-40 text-white text-center text-xs font-semibold px-2 py-3 border-r border-indigo-700" style={{ background: '#312e81' }}>#</th>
                    {visibleColumns.map((col, ci) => (
                      <Fragment key={`h-${col.key}-${ci}`}>
                        <th className="sticky top-0 z-30 text-white text-xs font-semibold px-3 py-3 border-r border-indigo-600 align-top leading-snug text-center" style={{ background: '#4338ca' }}>
                          {col.label}
                        </th>
                        {col.key === 'lucroBruto' && (
                          <th className="sticky top-0 z-30 text-white text-xs font-semibold px-3 py-3 border-r border-indigo-600 align-top leading-snug text-center" style={{ background: '#4338ca' }}>{EXTRA_PCT_LABEL}</th>
                        )}
                        {col.key === 'situacao' && (
                          <th className="sticky top-0 z-30 text-white text-xs font-semibold px-3 py-3 border-r border-indigo-600 align-top leading-snug text-center" style={{ background: '#4338ca' }}>Comissão Paga em</th>
                        )}
                      </Fragment>
                    ))}
                    <th className="sticky right-0 top-0 z-40 text-white text-center text-xs font-semibold px-2 py-3 border-l border-indigo-700 whitespace-nowrap" style={{ background: '#312e81' }}>Ações</th>
                  </tr>

                  {/* Filter row */}
                  <tr>
                    <th className="sticky left-0 z-40 bg-slate-50 border-r border-b border-slate-200 px-1 py-1.5" style={{ top: 'var(--header-height, 44px)' }} />
                    {visibleColumns.map((col, ci) => (
                      <Fragment key={`f-${col.key}-${ci}`}>
                        <th className="sticky z-30 bg-slate-50 border-r border-b border-slate-200 px-1.5 py-1.5" style={{ top: 'var(--header-height, 44px)' }}>
                          <div className="relative flex items-center">
                            <Search className="absolute left-1.5 w-3 h-3 text-slate-300 pointer-events-none" />
                            <input
                              type="text"
                              value={filters[col.key] ?? ''}
                              onChange={e => setFilter(col.key, e.target.value)}
                              className={`w-full min-w-0 bg-white border rounded pl-5 pr-1 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 ${(filters[col.key]?.length ?? 0) > 0 ? 'border-indigo-400 ring-1 ring-indigo-300' : 'border-slate-200'}`}
                            />
                          </div>
                        </th>
                        {col.key === 'lucroBruto' && (
                          <th className="sticky z-30 bg-slate-50 border-r border-b border-slate-200 px-1 py-1.5" style={{ top: 'var(--header-height, 44px)' }} />
                        )}
                      </Fragment>
                    ))}
                    <th className="sticky right-0 z-40 bg-slate-50 border-l border-b border-slate-200 px-1 py-1.5" style={{ top: 'var(--header-height, 44px)' }} />
                  </tr>
                </thead>

                {/* ── TBODY ── */}
                <tbody>
                  {!hasActiveFilters && (
                    <InsertZoneTr colSpan={totalCols} onInsert={() => insertAt(0)} />
                  )}

                  {filteredRows.map((row, idx) => {
                    const isEditing  = editingId === row.id;
                    const isDelete   = deleteId === row.id;
                    const isLocking  = lockPromptId === row.id;
                    const isEven     = idx % 2 === 0;
                    const rowBg      = isEditing ? '#eef2ff' : isLocking ? '#fffbeb' : isEven ? '#ffffff' : '#f8fafc';
                    const draft     = isEditing ? editDraft! : row;
                    const realIdx   = rows.indexOf(row);
                    const pctDisplay = fmtPct(draft.lucroBruto, draft.receitaLiquida);

                    return (
                      <Fragment key={row.id}>
                        <tr data-row-id={row.id} style={{ background: rowBg }} className="transition-colors group/row">

                          {/* Row number */}
                          <td className="sticky left-0 z-20 text-center border-r border-slate-200 px-1 py-1" style={{ background: rowBg, minWidth: '52px' }}>
                            <span className="text-xs text-slate-400 font-mono">{realIdx + 1}</span>
                          </td>

                          {/* Data cells */}
                          {visibleColumns.map((col, ci) => {
                            const val = (draft as EsteticaRow)[col.key] as string;
                            const isRight = col.type === 'currency';
                            const isCalc = CALC_READONLY_KEYS.has(col.key);
                            const isDateRO = DATE_READONLY_KEYS.has(col.key);
                            // No modo "Aguardando ser Finalizado" só nfPrestador é editável
                            const isLockedInFinalizado = aguardandoFinalizado && col.key !== 'nfPrestador';
                            // Encerrada + comissão paga: só nfPrestador editável sem senha
                            const isEncerradaComPaga = row.situacao === 'Encerrada' && !!(row.comissaoVendedorPagaEm?.trim() || row.comissaoAcessoriosPagaEm?.trim());
                            const isLockedInEncerrada = isEncerradaComPaga && !encerradaUnlockedIds.has(row.id) && col.key !== 'nfPrestador';
                            const isRequired = REQUIRED_KEYS.includes(col.key as keyof EsteticaRow);
                            const isMissing = isEditing && isRequired && !val?.trim();
                            const isSelector = col.key === 'produto' || col.key === 'vendedor' || col.key === 'vendedorAcessorios';
                            const selectorOptions =
                              col.key === 'produto' ? cadastroProdutos :
                              col.key === 'vendedor' ? cadastroVendedores :
                              col.key === 'vendedorAcessorios' ? cadastroVendedoresAcessorios : [];
                            const cellHighlight = val && RESULTADO_KEYS.has(col.key)
                              ? 'bg-emerald-50 text-emerald-800 font-semibold'
                              : val && col.key === RL_KEY
                              ? 'bg-sky-50 text-sky-800 font-semibold'
                              : 'text-slate-700';

                            return (
                              <Fragment key={`d-${col.key}-${ci}`}>
                              <td
                                className={`border-r border-slate-100 px-2 py-2.5 text-sm ${isRight ? 'text-right' : 'text-left'} ${cellHighlight} ${isMissing ? 'bg-red-50 ring-1 ring-inset ring-red-300' : ''}`}
                                style={{ verticalAlign: 'middle' }}
                              >
                                {isEditing ? (
                                  isCalc || isDateRO || isLockedInFinalizado || isLockedInEncerrada ? (
                                    <span className={`italic text-sm font-mono tabular-nums ${
                                      val && RESULTADO_KEYS.has(col.key) ? 'text-emerald-700 font-semibold' :
                                      val && col.key === RL_KEY          ? 'text-sky-700 font-semibold' :
                                      isDateRO ? 'text-slate-600' :
                                      'text-slate-400'
                                    }`}>
                                      {col.type === 'currency' ? fmtCurrency(val) : col.type === 'date' ? fmtDate(val) : val || '—'}
                                    </span>
                                  ) : isSelector ? (
                                    <select
                                      aria-label={col.label}
                                      value={val}
                                      onChange={e => changeField(col.key, e.target.value)}
                                      className={`w-full bg-white border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                                        isMissing ? 'border-red-400' : 'border-indigo-300'
                                      }`}
                                    >
                                      <option value="">— selecione —</option>
                                      {col.key !== 'produto' && val && val === row[col.key] && !selectorOptions.includes(val) && (
                                        <option value={val} disabled>{val}</option>
                                      )}
                                      {selectorOptions.map(opt => (
                                        <option key={opt} value={opt}>{opt}</option>
                                      ))}
                                    </select>
                                  ) : col.type === 'currency' ? (
                                    <CurrencyCell value={val} onChange={v => changeField(col.key, v)} />
                                  ) : col.type === 'date' ? (
                                    <input
                                      type="date"
                                      value={val}
                                      onChange={e => changeField(col.key, e.target.value)}
                                      className="w-full border border-indigo-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
                                    />
                                  ) : (
                                    <input
                                      type="text"
                                      value={val}
                                      onChange={e => changeField(col.key, e.target.value)}
                                      className={`w-full bg-white border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 ${isMissing ? 'border-red-400' : 'border-indigo-300'}`}
                                      placeholder={isRequired ? '* obrigatório' : '—'}
                                    />
                                  )
                                ) : (
                                  col.type === 'currency' ? (
                                    <span className="font-mono tabular-nums">{fmtCurrency(val)}</span>
                                  ) : col.type === 'date' ? (
                                    <span>{fmtDate(val)}</span>
                                  ) : (
                                    val
                                      ? <span>{val}</span>
                                      : <span className="text-slate-300 select-none">—</span>
                                  )
                                )}
                              </td>
                              {col.key === 'lucroBruto' && (
                                <td className="border-r border-slate-100 px-2 py-2.5 text-sm text-right font-mono tabular-nums bg-violet-50 text-violet-800 font-semibold" style={{ verticalAlign: 'middle' }}>
                                  {pctDisplay}
                                </td>
                              )}
                              {col.key === 'situacao' && (() => {
                                const vPago = row.comissaoVendedorPagaEm;
                                const aPago = row.comissaoAcessoriosPagaEm;
                                const hasV = !!vPago;
                                const hasA = !!aPago;
                                if (!hasV && !hasA) return (
                                  <td key="pago" className="border-r border-slate-100 px-2 py-2.5 text-center text-slate-300 text-xs" style={{ verticalAlign: 'middle' }}>—</td>
                                );
                                if (hasV && hasA && vPago === aPago) return (
                                  <td key="pago" className="border-r border-slate-100 px-2 py-2.5 text-center text-emerald-700 text-xs font-semibold bg-emerald-50" style={{ verticalAlign: 'middle' }}>
                                    ✓ {fmtDate(vPago)}
                                  </td>
                                );
                                return (
                                  <td key="pago" className="border-r border-slate-100 px-2 py-2.5 text-center text-xs bg-emerald-50" style={{ verticalAlign: 'middle' }}>
                                    {hasV && <div className="text-emerald-700 font-semibold whitespace-nowrap">V: {fmtDate(vPago)}</div>}
                                    {hasA && <div className="text-emerald-700 font-semibold whitespace-nowrap">S: {fmtDate(aPago)}</div>}
                                  </td>
                                );
                              })()}
                              </Fragment>
                            );
                          })}

                          {/* Actions */}
                          <td className="sticky right-0 z-20 border-l border-slate-200 px-2 py-1.5" style={{ background: rowBg, minWidth: 110 }}>
                            {isDelete ? (
                              <div className="flex flex-col items-center gap-1.5 py-0.5">
                                <p className="text-xs text-red-600 font-semibold text-center leading-tight">Remover este<br />registro?</p>
                                <div className="flex gap-1 flex-wrap justify-center">
                                  <button onClick={() => { setDeletePasswordPromptId(row.id); setDeletePassword(''); setDeleteId(null); }} className="px-2.5 py-1 bg-red-600 text-white text-xs rounded-md hover:bg-red-700 font-semibold transition-colors">Excluir</button>
                                  {row.situacao !== 'Processo Finalizado' && (
                                    <button onClick={() => anularRow(row.id)} className="px-2.5 py-1 bg-orange-500 text-white text-xs rounded-md hover:bg-orange-600 font-semibold transition-colors">Anular</button>
                                  )}
                                  <button onClick={() => setDeleteId(null)} className="px-2.5 py-1 bg-slate-200 text-slate-600 text-xs rounded-md hover:bg-slate-300 font-semibold transition-colors">Cancelar</button>
                                </div>
                              </div>
                            ) : lockPromptId === row.id ? (
                              <div className="flex flex-col items-center gap-1.5 py-0.5">
                                <p className="text-xs text-amber-700 font-semibold text-center leading-tight"><LockOpen className="w-3 h-3 inline-block mb-0.5" /> Senha</p>
                                <input
                                  ref={lockInputRef}
                                  type="password"
                                  autoComplete="new-password"
                                  value={lockPassword}
                                  onChange={e => setLockPassword(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      if (lockPassword === '1985') {
                                        setUnlockedIds(prev => new Set([...prev, row.id])); startEdit(row);
                                        setLockPromptId(null); setLockPassword('');
                                      } else { toast.error('Senha incorreta'); setLockPassword(''); }
                                    }
                                    if (e.key === 'Escape') { setLockPromptId(null); setLockPassword(''); }
                                  }}
                                  placeholder="Senha"
                                  className="w-full border border-amber-300 rounded px-1.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                                />
                                <div className="flex gap-1">
                                  <button onClick={() => {
                                    if (lockPassword === '1985') {
                                      setUnlockedIds(prev => new Set([...prev, row.id])); startEdit(row);
                                      setLockPromptId(null); setLockPassword('');
                                    } else { toast.error('Senha incorreta'); setLockPassword(''); }
                                  }} className="px-2 py-0.5 bg-amber-600 text-white text-xs rounded-md hover:bg-amber-700 font-semibold transition-colors">OK</button>
                                  <button onClick={() => { setLockPromptId(null); setLockPassword(''); }} className="px-2 py-0.5 bg-slate-200 text-slate-600 text-xs rounded-md hover:bg-slate-300 font-semibold transition-colors">Cancelar</button>
                                </div>
                              </div>
                            ) : isEditing ? (
                              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                <button onClick={saveEdit} title="Salvar linha" className="flex items-center gap-1 px-2.5 py-1 bg-indigo-600 text-white text-xs rounded-md hover:bg-indigo-700 font-semibold transition-colors">
                                  <Check className="w-3 h-3" />
                                  Salvar
                                </button>
                                {(row.situacao === 'Encerrada' && !!(row.comissaoVendedorPagaEm?.trim() || row.comissaoAcessoriosPagaEm?.trim()) && !encerradaUnlockedIds.has(row.id)) && (
                                  showEncerradaLockPrompt ? (
                                    <div className="flex flex-col items-center gap-1 py-0.5">
                                      <p className="text-[10px] text-amber-700 font-semibold"><Lock className="w-3 h-3 inline-block mb-0.5" /> Senha para edição completa</p>
                                      <input
                                        type="password"
                                        autoComplete="new-password"
                                        value={encerradaLockPassword}
                                        onChange={e => setEncerradaLockPassword(e.target.value)}
                                        onKeyDown={e => {
                                          if (e.key === 'Enter') {
                                            if (encerradaLockPassword === '1985') {
                                              setEncerradaUnlockedIds(prev => new Set([...prev, row.id]));
                                              setShowEncerradaLockPrompt(false); setEncerradaLockPassword('');
                                            } else { toast.error('Senha incorreta'); setEncerradaLockPassword(''); }
                                          }
                                          if (e.key === 'Escape') { setShowEncerradaLockPrompt(false); setEncerradaLockPassword(''); }
                                        }}
                                        placeholder="Senha"
                                        className="w-full border border-amber-300 rounded px-1.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                                      />
                                      <div className="flex gap-1">
                                        <button onClick={() => {
                                          if (encerradaLockPassword === '1985') {
                                            setEncerradaUnlockedIds(prev => new Set([...prev, row.id]));
                                            setShowEncerradaLockPrompt(false); setEncerradaLockPassword('');
                                          } else { toast.error('Senha incorreta'); setEncerradaLockPassword(''); }
                                        }} className="px-2 py-0.5 bg-amber-600 text-white text-xs rounded-md hover:bg-amber-700 font-semibold">OK</button>
                                        <button onClick={() => { setShowEncerradaLockPrompt(false); setEncerradaLockPassword(''); }} className="px-2 py-0.5 bg-slate-200 text-slate-600 text-xs rounded-md hover:bg-slate-300 font-semibold">Cancelar</button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => { setShowEncerradaLockPrompt(true); setEncerradaLockPassword(''); }}
                                      title="Desbloquear edição completa (requer senha)"
                                      className="p-1.5 rounded-md text-amber-600 hover:bg-amber-50 transition-colors"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                    </button>
                                  )
                                )}
                                <button onClick={cancelEdit} title="Cancelar edição" className="p-1.5 rounded-md bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-0.5">
                                {row.situacao === 'Processo Finalizado' && !unlockedIds.has(row.id) ? (
                                  <>
                                    <button
                                      onClick={() => openObsPopover(row)}
                                      title="Observações"
                                      className={`relative p-1.5 rounded-md transition-colors ${row.observacao?.trim() ? 'text-indigo-500 hover:bg-indigo-50' : 'text-slate-300 hover:text-indigo-400 hover:bg-indigo-50'}`}
                                    >
                                      <NotebookPen className="w-3.5 h-3.5" />
                                      {row.observacao?.trim() && <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-indigo-500 rounded-full" />}
                                    </button>
                                    <button
                                      onClick={() => { setLockPromptId(row.id); setLockPassword(''); }}
                                      title="Desbloquear para edição"
                                      className="p-1.5 rounded-md text-amber-600 hover:bg-amber-50 transition-colors"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                    </button>
                                    <button onClick={() => { setEditingId(null); setEditDraft(null); setDeleteId(row.id); }} title="Excluir linha" className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      onClick={() => openObsPopover(row)}
                                      title="Observações"
                                      className={`relative p-1.5 rounded-md transition-colors ${row.observacao?.trim() ? 'text-indigo-500 hover:bg-indigo-50' : 'text-slate-300 hover:text-indigo-400 hover:bg-indigo-50'}`}
                                    >
                                      <NotebookPen className="w-3.5 h-3.5" />
                                      {row.observacao?.trim() && <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-indigo-500 rounded-full" />}
                                    </button>
                                    {row.situacao !== 'Cancelada' && (
                                      <button onClick={() => startEdit(row)} title="Editar linha" className="p-1.5 rounded-md text-indigo-600 hover:bg-indigo-50 transition-colors">
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button onClick={() => { setEditingId(null); setEditDraft(null); setDeleteId(row.id); }} title="Excluir linha" className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>

                        {!hasActiveFilters && (
                          <InsertZoneTr colSpan={totalCols} onInsert={() => insertAt(realIdx + 1)} />
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Banner modo Processos em Andamento ── */}
            {processosAndamento && (
              <div className="flex items-center justify-between px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-sm">
                <span className="text-amber-800 font-semibold flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  Modo: Processos em Andamento — {filteredRows.length} {filteredRows.length === 1 ? 'registro' : 'registros'}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => exportExcel(filteredRows)}
                    disabled={filteredRows.length === 0}
                    className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 border border-amber-400 bg-white hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1 rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Excel
                  </button>
                  <button onClick={() => setProcessosAndamento(false)} className="text-xs text-amber-700 underline hover:text-amber-900">Ver todos</button>
                </div>
              </div>
            )}
            {aguardandoFinalizado && (
              <div className="flex items-center justify-between px-3 py-2 bg-blue-50 border border-blue-200 rounded-lg text-sm">
                <span className="text-blue-800 font-semibold flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                  Modo: Aguardando ser Finalizado — {filteredRows.length} {filteredRows.length === 1 ? 'registro' : 'registros'} — somente Nº NF Prestador editável
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => exportExcel(filteredRows)}
                    disabled={filteredRows.length === 0}
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 border border-blue-400 bg-white hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1 rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Excel
                  </button>
                  <button onClick={() => setAguardandoFinalizado(false)} className="text-xs text-blue-700 underline hover:text-blue-900">Ver todos</button>
                </div>
              </div>
            )}

            {/* ── Footer bar ── */}
            <div className="flex items-center justify-between flex-shrink-0 px-1">
              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  onClick={() => { setRegisterDraft(EMPTY_REGISTER_DRAFT); setShowRegisterModal(true); }}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 font-medium"
                >
                  <FilePlus className="w-4 h-4" />
                  Registrar Venda
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => { setSimVenda(''); setSimCusto(''); setShowSimulador(true); }}
                  className="border-violet-400 text-violet-700 hover:bg-violet-50 gap-1.5 font-medium"
                >
                  <Calculator className="w-4 h-4" />
                  Simulador
                </Button>
                <Button
                  size="sm"
                  variant='outline'
                  onClick={() => { setProcessosAndamento(v => !v); setAguardandoFinalizado(false); clearFilters(); }}
                  className={processosAndamento ? 'border-amber-400 text-amber-700 bg-amber-50 hover:bg-amber-100 gap-1.5 font-medium' : 'border-amber-400 text-amber-700 hover:bg-amber-50 gap-1.5 font-medium'}
                >
                  <Search className="w-4 h-4" />
                  {processosAndamento ? 'Ver Todos' : 'Processos em Andamento'}
                </Button>
                <Button
                  size="sm"
                  variant='outline'
                  onClick={() => { setAguardandoFinalizado(v => !v); setProcessosAndamento(false); clearFilters(); }}
                  className={aguardandoFinalizado ? 'border-blue-400 text-blue-700 bg-blue-50 hover:bg-blue-100 gap-1.5 font-medium' : 'border-blue-400 text-blue-700 hover:bg-blue-50 gap-1.5 font-medium'}
                >
                  <Search className="w-4 h-4" />
                  {aguardandoFinalizado ? 'Ver Todos' : 'Aguardando ser Finalizado'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={openLiberarNFModal}
                  className="border-emerald-500 text-emerald-700 hover:bg-emerald-50 gap-1.5 font-medium"
                >
                  <Banknote className="w-4 h-4" />
                  Liberar PGTO da NF Prestador
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => insertAt(rows.length)}
                  disabled={hasActiveFilters}
                  title={hasActiveFilters ? 'Limpe os filtros para adicionar linhas' : ''}
                  className="text-indigo-700 border-indigo-300 hover:bg-indigo-50 gap-1.5 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                  Adicionar linha
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportExcel(filteredRows)}
                  className="text-emerald-700 border-emerald-300 hover:bg-emerald-50 gap-1.5 font-medium"
                >
                  <Download className="w-4 h-4" />
                  Exportar Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => importInputRef.current?.click()}
                  className="text-blue-700 border-blue-300 hover:bg-blue-50 gap-1.5 font-medium"
                >
                  <Upload className="w-4 h-4" />
                  Importar Excel
                </Button>
                <input ref={importInputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportFile} />
                {hasActiveFilters && (
                  <span className="text-xs text-indigo-600 flex items-center gap-1">
                    <Search className="w-3 h-3" />
                    {filteredRows.length === 0
                      ? 'Nenhum registro encontrado'
                      : `${filteredRows.length} de ${rows.length} registros`}
                    {' · '}
                    <button onClick={clearFilters} className="underline hover:text-indigo-800">Limpar filtros</button>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-1">
                <Pencil className="w-3 h-3 inline-block" />
                Clique para editar · Passe o cursor entre linhas para inserir
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Modal Registrar Venda ── */}
      {showRegisterModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-6 flex flex-col gap-5">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-indigo-100 rounded-xl flex-shrink-0">
                  <FilePlus className="w-5 h-5 text-indigo-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Registrar Venda</h3>
                  <p className="text-sm text-slate-500 mt-0.5">Preencha os dados da venda. A data de registro será definida automaticamente.</p>
                </div>
              </div>
              <button onClick={() => { setShowRegisterModal(false); setRegisterDraft(EMPTY_REGISTER_DRAFT); }} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Fields grid */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {/* Nº OS */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Nº Ordem de Serviço <span className="text-red-500">*</span></label>
                <input type="text" value={registerDraft.numeroOS} onChange={e => setRegisterDraft(p => ({ ...p, numeroOS: e.target.value }))} placeholder="Ex: 1234" className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              {/* Chassi */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Chassi <span className="text-red-500">*</span></label>
                <input type="text" value={registerDraft.chassi} onChange={e => setRegisterDraft(p => ({ ...p, chassi: e.target.value }))} placeholder="Ex: 9BWZZZ377VT004251" className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              {/* Código do Cliente */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Código do Cliente <span className="text-red-500">*</span></label>
                <input type="text" value={registerDraft.codigoCliente} onChange={e => setRegisterDraft(p => ({ ...p, codigoCliente: e.target.value }))} placeholder="Ex: 00123" className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              {/* Nome do Cliente */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Nome do Cliente <span className="text-red-500">*</span></label>
                <input type="text" value={registerDraft.nomeCliente} onChange={e => setRegisterDraft(p => ({ ...p, nomeCliente: e.target.value }))} placeholder="Nome completo" className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              {/* Produto */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Produto <span className="text-red-500">*</span></label>
                <select value={registerDraft.produto} onChange={e => {
                  const nome = e.target.value;
                  const custo = cadastroProdutosMap[nome] ?? '';
                  setRegisterDraft(p => ({ ...p, produto: nome, custoPrestador: custo ? toDisplayNumber(custo) : '' }));
                }} className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
                  <option value="">Selecione...</option>
                  {cadastroProdutos.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              {/* Valor da Venda */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Valor da Venda <span className="text-red-500">*</span></label>
                <input type="text" value={registerDraft.valorVenda} onChange={e => setRegisterDraft(p => ({ ...p, valorVenda: e.target.value }))} onBlur={e => { const v = parseBrazilianNumber(e.target.value); if (v) setRegisterDraft(p => ({ ...p, valorVenda: toDisplayNumber(v) })); }} placeholder="Ex: 1.500,00" className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              {/* Vendedor */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Vendedor <span className="text-red-500">*</span></label>
                <select aria-label="Vendedor" value={registerDraft.vendedor} onChange={e => setRegisterDraft(p => ({ ...p, vendedor: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
                  <option value="">Selecione...</option>
                  {cadastroVendedores.map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              {/* Vendedor de Acessórios */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Vendedor de Acessórios <span className="text-red-500">*</span></label>
                <select aria-label="Vendedor de Serviço de Estética" value={registerDraft.vendedorAcessorios} onChange={e => setRegisterDraft(p => ({ ...p, vendedorAcessorios: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
                  <option value="">Selecione...</option>
                  {cadastroVendedoresAcessorios.map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              {/* Custo Prestador */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">Custo do Prestador</label>
                <input type="text" value={registerDraft.custoPrestador} readOnly placeholder="—" className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-slate-50 text-slate-600 font-mono tabular-nums cursor-not-allowed" />
              </div>
            </div>

            {/* Footer buttons */}
            <div className="flex gap-3 justify-end pt-1 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => { setShowRegisterModal(false); setRegisterDraft(EMPTY_REGISTER_DRAFT); }} className="border-slate-300 text-slate-600">Cancelar</Button>
              <Button size="sm" onClick={registerVenda} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5">
                <FilePlus className="w-4 h-4" />
                Registrar Venda
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal senha exclusão ── */}
      {deletePasswordPromptId && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-red-100 rounded-xl flex-shrink-0">
                <Trash2 className="w-5 h-5 text-red-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">Confirmar Exclusão</h3>
                <p className="text-sm text-slate-500 mt-1">Digite a senha para excluir permanentemente este registro.</p>
              </div>
            </div>
            <input
              type="password"
              autoFocus
              autoComplete="new-password"
              value={deletePassword}
              onChange={e => setDeletePassword(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  if (deletePassword === '1985') {
                    deleteRow(deletePasswordPromptId!);
                  } else {
                    toast.error('Senha incorreta');
                    setDeletePassword('');
                  }
                }
                if (e.key === 'Escape') { setDeletePasswordPromptId(null); setDeletePassword(''); }
              }}
              placeholder="Senha"
              className="border rounded-lg px-3 py-2 text-sm w-full focus:outline-none focus:ring-2 focus:ring-red-400"
            />
            <div className="flex gap-3 justify-end">
              <Button variant="outline" size="sm" onClick={() => { setDeletePasswordPromptId(null); setDeletePassword(''); }} className="border-slate-300 text-slate-600">Cancelar</Button>
              <Button size="sm" onClick={() => {
                if (deletePassword === '1985') {
                  deleteRow(deletePasswordPromptId!);
                } else {
                  toast.error('Senha incorreta');
                  setDeletePassword('');
                }
              }} className="bg-red-600 hover:bg-red-700 text-white gap-1.5">
                <Trash2 className="w-4 h-4" />
                Excluir
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Observações ── */}
      {obsPopoverId && (() => {
        const row = rows.find(r => r.id === obsPopoverId);
        const label = row?.numeroOS?.trim() ? `OS ${row.numeroOS}` : row?.nomeCliente?.trim() ? row.nomeCliente : 'Registro';
        return (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setObsPopoverId(null)}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 flex flex-col gap-4" onClick={e => e.stopPropagation()}>
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-indigo-100 rounded-xl flex-shrink-0">
                  <NotebookPen className="w-5 h-5 text-indigo-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Observações</h3>
                  <p className="text-xs text-slate-400 mt-0.5">{label}</p>
                </div>
                <button onClick={() => setObsPopoverId(null)} className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                ref={obsTextareaRef}
                value={obsDraft}
                onChange={e => setObsDraft(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setObsPopoverId(null); }}
                rows={5}
                placeholder="Digite sua observação aqui..."
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none text-slate-700 placeholder:text-slate-300"
              />
              <div className="flex gap-3 justify-end">
                <Button variant="outline" size="sm" onClick={() => setObsPopoverId(null)} className="border-slate-300 text-slate-600">Cancelar</Button>
                <Button size="sm" onClick={() => saveObs(obsPopoverId!)} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5">
                  <Check className="w-4 h-4" />
                  Salvar
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Modal Simulador ── */}
      {showSimulador && (() => {
        const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        const fmtPctSim = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
        const venda = parseFloat(simVenda.replace(/\./g, '').replace(',', '.')) || 0;
        const custo = parseFloat(simCusto.replace(/\./g, '').replace(',', '.')) || 0;
        const impostos = venda * aliquotaTotal / 100;
        const rl = venda - impostos;
        const lb = rl - custo;
        const pctLB = rl > 0 ? (lb / rl) * 100 : 0;
        const pctLBStr = rl > 0 ? (lb / rl * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0';
        const comissaoVendedor = parseFloat(
          (() => {
            if (lb <= 0) return '0';
            const matched = regras.filter(r => r.cargo === 'Vendedor' && r.tipoPremio === 'faixas');
            if (!matched.length) return '0';
            const faixa = matched[0].faixas.find(f => {
              const de = parseFloat(f.de.replace(/\./g, '').replace(',', '.'));
              const ate = f.ate?.trim() ? parseFloat(f.ate.replace(/\./g, '').replace(',', '.')) : Infinity;
              return !isNaN(de) && pctLB >= de && pctLB <= ate;
            });
            if (!faixa) return '0';
            const pct = parseFloat(faixa.premio.replace(/\./g, '').replace(',', '.'));
            return isNaN(pct) ? '0' : String(lb * pct / 100);
          })()
        ) || 0;
        const comissaoAcessorios = parseFloat(
          (() => {
            if (lb <= 0) return '0';
            const matched = regras.filter(r => r.cargo === 'Vendedor de Acessórios' && r.tipoPremio === 'faixas');
            if (!matched.length) return '0';
            const faixa = matched[0].faixas.find(f => {
              const de = parseFloat(f.de.replace(/\./g, '').replace(',', '.'));
              const ate = f.ate?.trim() ? parseFloat(f.ate.replace(/\./g, '').replace(',', '.')) : Infinity;
              return !isNaN(de) && pctLB >= de && pctLB <= ate;
            });
            if (!faixa) return '0';
            const pct = parseFloat(faixa.premio.replace(/\./g, '').replace(',', '.'));
            return isNaN(pct) ? '0' : String(lb * pct / 100);
          })()
        ) || 0;

        const Row = ({ label, value, highlight }: { label: string; value: string; highlight?: string }) => (
          <div className={`flex items-center justify-between px-3 py-2 rounded-lg ${highlight ?? 'bg-slate-50'}`}>
            <span className="text-sm text-slate-600">{label}</span>
            <span className={`text-sm font-semibold tabular-nums ${highlight ? 'text-white' : 'text-slate-800'}`}>{value}</span>
          </div>
        );

        return (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 flex flex-col gap-5">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-violet-100 rounded-xl flex-shrink-0">
                    <Calculator className="w-5 h-5 text-violet-700" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Simulador de Venda</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Calcule o resultado antes de registrar</p>
                  </div>
                </div>
                <button onClick={() => setShowSimulador(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Inputs */}
              <div className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Valor da Venda (R$)</label>
                  <input
                    type="text"
                    value={simVenda}
                    onChange={e => setSimVenda(e.target.value)}
                    onBlur={e => { const v = parseBrazilianNumber(e.target.value); if (v) setSimVenda(toDisplayNumber(v)); }}
                    onFocus={e => e.target.select()}
                    placeholder="0,00"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 font-mono tabular-nums text-right"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Custo Prestador (R$)</label>
                  <input
                    type="text"
                    value={simCusto}
                    onChange={e => setSimCusto(e.target.value)}
                    onBlur={e => { const v = parseBrazilianNumber(e.target.value); if (v) setSimCusto(toDisplayNumber(v)); }}
                    onFocus={e => e.target.select()}
                    placeholder="0,00"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 font-mono tabular-nums text-right"
                  />
                </div>
              </div>

              {/* Resultados */}
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-0.5">Resultados calculados</p>
                <Row label={`Impostos (${aliquotaTotal.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}%)`} value={fmtBRL(impostos)} />
                <Row label="Receita Líquida" value={fmtBRL(rl)} />
                <Row label="Lucro Bruto" value={fmtBRL(lb)} />
                <Row label="% Lucro Bruto" value={venda > 0 ? fmtPctSim(pctLB) : '—'} highlight={lb > 0 ? 'bg-emerald-600' : lb < 0 ? 'bg-red-500' : undefined} />
                <div className="border-t border-slate-100 my-1" />
                <Row label="Comissão Vendedor" value={venda > 0 ? fmtBRL(comissaoVendedor) : '—'} />
                <Row label="Comissão Vend. Acessórios" value={venda > 0 ? fmtBRL(comissaoAcessorios) : '—'} />
              </div>

              <Button onClick={() => setShowSimulador(false)} variant="outline" className="border-slate-300 text-slate-600 w-full">Fechar</Button>
            </div>
          </div>
        );
      })()}

      {/* ── Modal confirmação importação ── */}
      {importPreview && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-blue-100 rounded-xl flex-shrink-0">
                <Upload className="w-5 h-5 text-blue-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">Confirmar Importação</h3>
                <p className="text-sm text-slate-500 mt-1">Esta ação substituirá todos os registros atuais.</p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Registros no arquivo:</span>
                <span className="font-bold text-blue-700">{importPreview.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Registros atuais (serão substituídos):</span>
                <span className="font-bold text-red-600">{rows.length}</span>
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" size="sm" onClick={() => setImportPreview(null)} className="border-slate-300 text-slate-600">Cancelar</Button>
              <Button size="sm" onClick={confirmImport} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                <Check className="w-4 h-4" />
                Confirmar Importação
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Liberar PGTO NF Prestador ── */}
      {showLiberarNFModal && (() => {
        const totalCusto = liberarNFRows.reduce((s, r) => s + (parseFloat(r.custoPrestador) || 0), 0);
        const rawValor = parseBrazilianNumber(liberarNFValorInformado);
        const valorNum = rawValor ? parseFloat(rawValor) : null;
        const valoresOK = valorNum !== null && Math.round(totalCusto * 100) === Math.round(valorNum * 100);
        const divergencia = valorNum !== null && !valoresOK;
        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col overflow-hidden" style={{ maxHeight: '90vh' }}>

              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-100 rounded-xl">
                    <Banknote className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Liberar Pagamento — NF do Prestador</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Estética Audi</p>
                  </div>
                </div>
                {!liberarNFLiberado && (
                  <div className="hidden sm:flex items-center gap-2">
                    <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                      liberarNFStep === 1 ? 'bg-emerald-500 text-white shadow-sm' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      <span className="w-4 h-4 rounded-full bg-white/40 flex items-center justify-center text-[10px] font-bold">1</span>
                      Identificar
                    </div>
                    <div className="w-6 h-px bg-slate-200" />
                    <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                      liberarNFStep === 2 ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-100 text-slate-400'
                    }`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        liberarNFStep === 2 ? 'bg-white/40' : 'bg-slate-200'
                      }`}>2</span>
                      Verificar &amp; Liberar
                    </div>
                  </div>
                )}
                <button
                  onClick={() => setShowLiberarNFModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors ml-2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-auto p-6">

                {/* SUCCESS */}
                {liberarNFLiberado ? (
                  <div className="flex flex-col gap-5">
                    {/* Banner */}
                    <div className="flex items-center gap-4 px-5 py-4 bg-gradient-to-r from-emerald-500 to-emerald-600 rounded-2xl shadow-sm">
                      <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 className="w-7 h-7 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-lg font-black text-white tracking-tight">PAGAMENTO LIBERADO</p>
                        <p className="text-emerald-100 text-xs mt-0.5">
                          NF Nº <span className="font-bold">{liberarNFInput}</span>
                          {' — '}{liberarNFRows.length} venda{liberarNFRows.length !== 1 ? 's' : ''} validada{liberarNFRows.length !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-[10px] text-emerald-200 uppercase tracking-wide font-semibold">Liberado em</p>
                        <p className="text-xs text-white font-bold mt-0.5">{liberarNFDataHora}</p>
                      </div>
                    </div>

                    {/* Tabela de registros */}
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-emerald-800">
                            <th className="text-left py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">Nº OS</th>
                            <th className="text-left py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">Nome do Cliente</th>
                            <th className="text-left py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">Produto</th>
                            <th className="text-right py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">Valor da Venda</th>
                            <th className="text-right py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">Custo Prestador</th>
                            <th className="text-right py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">Lucro Bruto</th>
                            <th className="text-right py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">% LB</th>
                            <th className="text-center py-2.5 px-3 text-emerald-100 font-semibold text-[10px] uppercase tracking-wide">NF Prestador</th>
                          </tr>
                        </thead>
                        <tbody>
                          {liberarNFRows.map((r, i) => {
                            const rl = parseFloat(r.receitaLiquida) || 0;
                            const lb = parseFloat(r.lucroBruto) || 0;
                            const pct = rl > 0
                              ? (lb / rl * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
                              : '—';
                            return (
                              <tr key={r.id} className={`border-b border-slate-50 ${i % 2 === 0 ? 'bg-white' : 'bg-emerald-50/30'}`}>
                                <td className="py-2.5 px-3 font-semibold text-indigo-700">{r.numeroOS || '—'}</td>
                                <td className="py-2.5 px-3 text-slate-700">{r.nomeCliente || '—'}</td>
                                <td className="py-2.5 px-3 text-slate-600">{r.produto || '—'}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{fmtCurrency(r.valorVenda)}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-600">{fmtCurrency(r.custoPrestador)}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">{fmtCurrency(r.lucroBruto)}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600">{pct}</td>
                                <td className="py-2.5 px-3 text-center">
                                  <span className="inline-flex items-center px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[11px] font-semibold">{r.nfPrestador}</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-emerald-200 bg-emerald-50">
                            <td colSpan={4} className="py-2.5 px-3 font-bold text-slate-600 text-xs">
                              Total ({liberarNFRows.length} registro{liberarNFRows.length !== 1 ? 's' : ''})
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold font-mono text-red-700 text-xs">
                              {liberarNFRows.reduce((s, r) => s + (parseFloat(r.custoPrestador) || 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold font-mono text-emerald-700 text-xs">
                              {liberarNFRows.reduce((s, r) => s + (parseFloat(r.lucroBruto) || 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Resumo validação */}
                    <div className="flex items-center gap-3 px-5 py-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-bold text-emerald-800">Valores conferem — pagamento autorizado</p>
                        <p className="text-xs text-emerald-600 font-mono mt-0.5">
                          Total validado: <span className="font-bold">{liberarNFRows.reduce((s, r) => s + (parseFloat(r.custoPrestador) || 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                        </p>
                      </div>
                    </div>

                    {/* Campos validador e assinatura */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                          Nome do Validador <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={liberarNFValidador}
                          readOnly
                          placeholder="Usuário logado"
                          className={`border-2 rounded-xl px-4 py-3 text-sm font-semibold focus:outline-none transition-all bg-slate-50 cursor-default ${
                            !liberarNFValidador.trim()
                              ? 'border-red-300'
                              : 'border-emerald-400'
                          }`}
                        />
                        {!liberarNFValidador.trim() && (
                          <p className="text-[11px] text-red-500 font-medium">Obrigatório para gerar o PDF</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">Assinatura</label>
                        <input
                          type="text"
                          value={liberarNFAssinatura}
                          onChange={e => setLiberarNFAssinatura(e.target.value)}
                          placeholder="Assinatura (texto)"
                          className="border-2 border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold italic focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 transition-all"
                        />
                      </div>
                    </div>
                  </div>

                ) : liberarNFStep === 1 ? (
                  /* STEP 1 — Identificar NF */
                  <div className="flex flex-col items-center gap-8 py-8 max-w-sm mx-auto">
                    <div className="text-center">
                      <div className="w-16 h-16 rounded-2xl bg-emerald-100 flex items-center justify-center mx-auto mb-4">
                        <Banknote className="w-8 h-8 text-emerald-600" />
                      </div>
                      <h4 className="text-lg font-bold text-slate-800">Informe o número da NF</h4>
                      <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                        O sistema irá localizar todos os registros vinculados a esta nota fiscal do prestador de serviço
                      </p>
                    </div>
                    <div className="w-full flex flex-col gap-3">
                      <input
                        type="text"
                        autoFocus
                        value={liberarNFInput}
                        onChange={e => { setLiberarNFInput(e.target.value); setLiberarNFNotFound(false); }}
                        onKeyDown={e => e.key === 'Enter' && buscarNFPrestador()}
                        placeholder="Ex: 00123"
                        className="w-full border-2 border-slate-200 rounded-xl px-5 py-4 text-2xl font-mono text-center tracking-widest focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 transition-all placeholder:text-slate-200 placeholder:text-base placeholder:tracking-normal"
                      />
                      {liberarNFNotFound && (
                        <div className="flex items-center gap-2 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                          <AlertCircle className="w-4 h-4 flex-shrink-0" />
                          Nenhum registro encontrado com a NF <strong className="mx-1">&ldquo;{liberarNFInput}&rdquo;</strong>. Verifique o número e tente novamente.
                        </div>
                      )}
                      <button
                        onClick={buscarNFPrestador}
                        disabled={!liberarNFInput.trim()}
                        className="w-full flex items-center justify-center gap-2 py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:cursor-not-allowed text-white disabled:text-slate-400 font-semibold rounded-xl text-sm transition-all active:scale-[0.98]"
                      >
                        <Search className="w-4 h-4" />
                        Buscar NF
                      </button>
                    </div>
                  </div>

                ) : (
                  /* STEP 2 — Verificar & Liberar */
                  <div className="flex flex-col gap-5">
                    {/* Badge NF */}
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-2 px-4 py-1.5 bg-emerald-100 text-emerald-800 rounded-full text-sm font-bold border border-emerald-200">
                        <Banknote className="w-4 h-4" />
                        NF Nº {liberarNFInput}
                      </span>
                      <span className="text-xs text-slate-400">
                        {liberarNFRows.length} registro{liberarNFRows.length !== 1 ? 's' : ''} vinculado{liberarNFRows.length !== 1 ? 's' : ''}
                      </span>
                    </div>

                    {/* Tabela de registros */}
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200">
                            <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Nº OS</th>
                            <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Nome do Cliente</th>
                            <th className="text-left py-2.5 px-3 text-slate-500 font-semibold">Produto</th>
                            <th className="text-right py-2.5 px-3 text-slate-500 font-semibold">Valor da Venda</th>
                            <th className="text-right py-2.5 px-3 text-slate-500 font-semibold">Custo Prestador</th>
                            <th className="text-right py-2.5 px-3 text-slate-500 font-semibold">Lucro Bruto</th>
                            <th className="text-right py-2.5 px-3 text-slate-500 font-semibold">% LB</th>
                            <th className="text-center py-2.5 px-3 text-slate-500 font-semibold">NF Prestador</th>
                          </tr>
                        </thead>
                        <tbody>
                          {liberarNFRows.map((r, i) => {
                            const rl = parseFloat(r.receitaLiquida) || 0;
                            const lb = parseFloat(r.lucroBruto) || 0;
                            const pct = rl > 0
                              ? (lb / rl * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
                              : '—';
                            return (
                              <tr key={r.id} className={`border-b border-slate-50 ${i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                                <td className="py-2.5 px-3 font-semibold text-indigo-700">{r.numeroOS || '—'}</td>
                                <td className="py-2.5 px-3 text-slate-700">{r.nomeCliente || '—'}</td>
                                <td className="py-2.5 px-3 text-slate-600">{r.produto || '—'}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{fmtCurrency(r.valorVenda)}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-600">{fmtCurrency(r.custoPrestador)}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">{fmtCurrency(r.lucroBruto)}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600">{pct}</td>
                                <td className="py-2.5 px-3 text-center">
                                  <span className="inline-flex items-center px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[11px] font-semibold">{r.nfPrestador}</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-slate-200 bg-slate-50">
                            <td colSpan={4} className="py-2.5 px-3 font-bold text-slate-600 text-xs">
                              Total ({liberarNFRows.length} registro{liberarNFRows.length !== 1 ? 's' : ''})
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold font-mono text-red-700 text-xs">
                              {totalCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold font-mono text-emerald-700 text-xs">
                              {liberarNFRows.reduce((s, r) => s + (parseFloat(r.lucroBruto) || 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Painel de validação */}
                    <div className={`rounded-2xl border-2 p-5 flex flex-col gap-4 transition-all ${
                      valoresOK ? 'border-emerald-300 bg-emerald-50'
                      : divergencia ? 'border-red-300 bg-red-50'
                      : 'border-slate-200 bg-slate-50'
                    }`}>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Validação do Valor da Nota Fiscal</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-500">Total Custo Prestador (sistema)</label>
                          <div className={`px-4 py-3 rounded-xl text-lg font-bold font-mono tabular-nums ${
                            valoresOK ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-slate-800 border border-slate-200'
                          }`}>
                            {totalCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </div>
                          <p className="text-[11px] text-slate-400">Soma dos custos registrados vinculados à NF</p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-500">
                            Valor total da NF <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={liberarNFValorInformado}
                            onChange={e => setLiberarNFValorInformado(e.target.value)}
                            placeholder="Ex: 1.500,00"
                            className={`px-4 py-3 rounded-xl text-lg font-mono border-2 focus:outline-none transition-all ${
                              valoresOK
                                ? 'border-emerald-400 bg-white focus:ring-4 focus:ring-emerald-100'
                                : divergencia
                                  ? 'border-red-400 bg-white focus:ring-4 focus:ring-red-100'
                                  : 'border-slate-200 bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'
                            }`}
                          />
                          <p className="text-[11px] text-slate-400">Informe o valor conforme consta na NF física</p>
                        </div>
                      </div>
                      {valoresOK && (
                        <div className="flex items-center gap-3 px-4 py-3 bg-emerald-100 rounded-xl border border-emerald-200">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-bold text-emerald-800">Valores conferem!</p>
                            <p className="text-xs text-emerald-600 font-mono">
                              {totalCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} = {totalCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} ✓
                            </p>
                          </div>
                        </div>
                      )}
                      {divergencia && (
                        <div className="flex items-center gap-3 px-4 py-3 bg-red-100 rounded-xl border border-red-200">
                          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-bold text-red-800">Divergência detectada — liberação bloqueada</p>
                            <p className="text-xs text-red-600 font-mono">
                              Sistema: {totalCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} ≠ NF: {valorNum!.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 flex-shrink-0 bg-slate-50/50">
                {liberarNFLiberado ? (
                  <>
                    <button
                      onClick={() => setShowLiberarNFModal(false)}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      Fechar
                    </button>
                    <button
                      onClick={abrirPDF}
                      disabled={!liberarNFValidador.trim()}
                      title={!liberarNFValidador.trim() ? 'Preencha o nome do validador para gerar o PDF' : ''}
                      className="flex items-center gap-2 px-6 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-200 disabled:cursor-not-allowed disabled:text-slate-400 text-white font-semibold rounded-xl text-sm transition-all active:scale-[0.98] shadow-sm"
                    >
                      <Printer className="w-4 h-4" />
                      Abrir em PDF
                    </button>
                  </>
                ) : liberarNFStep === 2 ? (
                  <>
                    <button
                      onClick={() => {
                        setLiberarNFStep(1);
                        setLiberarNFValorInformado('');
                        setLiberarNFRows([]);
                        setLiberarNFNotFound(false);
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      ← Voltar
                    </button>
                    <button
                      onClick={() => {
                        setLiberarNFDataHora(new Date().toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'medium' }));
                        setLiberarNFLiberado(true);
                      }}
                      disabled={!valoresOK}
                      className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:cursor-not-allowed disabled:text-slate-400 text-white font-semibold rounded-xl text-sm transition-all active:scale-[0.98] shadow-sm"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Confirmar Liberação
                    </button>
                  </>
                ) : (
                  <div />
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {showDemonstrativo && (
        <EsteticaDemonstrativo
          rows={rows}
          onPagar={handlePagarComissoes}
          onClose={() => setShowDemonstrativo(false)}
        />
      )}
    </div>
  );
}
