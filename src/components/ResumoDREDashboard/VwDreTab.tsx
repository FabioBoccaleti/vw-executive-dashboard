import { Fragment, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight, Save, Loader2, RefreshCw, Trash2, Plus, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ScrollProgressBar } from './ScrollProgressBar';
import { printWithAutoFit } from './printAutoFit';
import {
  loadDreVw,
  saveDreVw,
  createEmptyDreVwRow,
  migrateVwAjustes,
  DEFAULT_VW_AJUSTE_ROWS,
  type DreVwRow,
  type DreVwDept,
  type VwAjusteRow,
} from './dreVwStorage';
import { loadDREDataAsync } from '@/lib/dbStorage';
import type { Department } from '@/lib/dataStorage';
import { formatDreAmount } from './dreDisplayFormat';
import { loadCanonicalVwRow } from './canonicalDreSource';
import { ACCOUNT_BACKED_FIELDS, DepartmentAccountDetailsRows, type AudiDreAccountDetail } from './AudiDreTab';

// ─── Cor principal VW ─────────────────────────────────────────────────────────
const VW_COLOR     = '#001e50'; // azul VW
const VW_COLOR_DRK = '#001238'; // azul mais escuro (célula total)

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MONTHS = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro',
];

const MONTHS_SHORT = [
  'Jan','Fev','Mar','Abr','Mai','Jun',
  'Jul','Ago','Set','Out','Nov','Dez',
];

function fmtNum(v: string): string {
  const n = parseFloat(v.replace(/\./g, '').replace(',', '.'));
  if (isNaN(n)) return v;
  return formatDreAmount(n);
}

function sumDepts(depts: DreVwDept[], field: keyof DreVwDept): string {
  const total = depts.reduce((acc, d) => {
    const v = parseFloat(String(d[field]).replace(/\./g, '').replace(',', '.'));
    return acc + (isNaN(v) ? 0 : v);
  }, 0);
  if (total === 0) return '';
  return formatDreAmount(total);
}

function getPrevPeriods(year: number, month: number, count: number): { year: number; month: number }[] {
  const periods: { year: number; month: number }[] = [];
  let y = year, m = month;
  for (let i = 0; i < count; i++) {
    m--; if (m < 1) { m = 12; y--; }
    periods.unshift({ year: y, month: m });
  }
  return periods;
}

function getYtdPeriods(year: number, month: number): { year: number; month: number }[] {
  if (month <= 1) return [];
  return Array.from({ length: month - 1 }, (_, i) => ({ year, month: i + 1 }));
}

function parseVal(v: string | number): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  return v.includes(',') ? Number(v.replace(/\./g, '').replace(',', '.')) || 0 : Number(v) || 0;
}

function pctStr(val: number, rol: number): string {
  if (!rol) return '—';
  return ((val / rol) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
}

// ─── Linhas da tabela (idênticas à Audi) ─────────────────────────────────────

interface DreLineConfig {
  label: string;
  field: keyof DreVwDept;
  isBold?: boolean;
  isSubtotal?: boolean;
  isTotal?: boolean;
  indent?: boolean;
  isNegative?: boolean;
  isPct?: boolean;
  isGrossProfitPct?: boolean;
  separator?: boolean;
}

const DRE_LINES: DreLineConfig[] = [
  { label: 'Volume de Vendas',                           field: 'quant' },
  { label: '',                                            field: 'quant',                         separator: true },
  { label: 'Receita Operacional Líquida',                field: 'receitaOperacionalLiquida',      isBold: true },
  { label: '(-) Custo Operacional da Receita',           field: 'custoOperacionalReceita',        indent: true, isNegative: true },
  { label: 'Lucro (Prejuízo) Operacional Bruto',         field: 'lucroPrejOperacionalBruto',      isSubtotal: true },
  { label: 'Outras Receitas Operacionais',               field: 'outrasReceitasOperacionais',     indent: true },
  { label: '(-) Outras Despesas Operacionais',           field: 'outrasDespesasOperacionais',     indent: true, isNegative: true },
  { label: 'MARGEM DE CONTRIBUIÇÃO',                     field: 'margemContribuicao',             isTotal: true },
  { label: '% MARGEM DE CONTRIBUIÇÃO',                   field: 'margemContribuicao',             isPct: true },
  { label: '',                                            field: 'margemContribuicao',             separator: true },
  { label: '(-) Despesas c/ Pessoal',                    field: 'despPessoal',                    indent: true, isNegative: true },
  { label: '(-) Despesas c/ Serv. de Terceiros',         field: 'despServTerceiros',              indent: true, isNegative: true },
  { label: '(-) Despesas c/ Ocupação',                   field: 'despOcupacao',                   indent: true, isNegative: true },
  { label: '(-) Despesas c/ Funcionamento',              field: 'despFuncionamento',              indent: true, isNegative: true },
  { label: '(-) Despesas c/ Vendas',                     field: 'despVendas',                     indent: true, isNegative: true },
  { label: 'LUCRO (PREJUÍZO) OPERACIONAL LÍQUIDO',       field: 'lucroPrejOperacionalLiquido',    isTotal: true },
  { label: '% LUCRO (PREJUÍZO) OPERACIONAL LÍQUIDO',     field: 'lucroPrejOperacionalLiquido',    isPct: true },
  { label: '',                                            field: 'lucroPrejOperacionalLiquido',    separator: true },
  { label: 'Amortizações e Depreciações',                field: 'amortizacoesDepreciacoes',       indent: true, isNegative: true },
  { label: 'Outras Receitas Financeiras',                field: 'outrasReceitasFinanceiras',      indent: true },
  { label: '(-) Despesas Financeiras Não Operacional',   field: 'despFinanceirasNaoOperacional',  indent: true, isNegative: true },
  { label: '(-) Despesas Não Operacionais',              field: 'despesasNaoOperacionais',        indent: true, isNegative: true },
  { label: 'Outras Rendas Não Operacionais',             field: 'outrasRendasNaoOperacionais',    indent: true },
  { label: 'Lucro (Prejuízo) Antes dos Impostos',        field: 'lucroPrejAntesImpostos',         isSubtotal: true },
  { label: '(-) Provisões IRPJ e C.S.',                  field: 'provisoesIrpjCs',                indent: true, isNegative: true },
  { label: '(-) Participações',                          field: 'participacoes',                  indent: true, isNegative: true },
  { label: 'LUCRO LÍQUIDO DO EXERCÍCIO',                 field: 'lucroLiquidoExercicio',          isTotal: true },
  { label: '% LUCRO LÍQUIDO DO EXERCÍCIO',               field: 'lucroLiquidoExercicio',          isPct: true },
];

function getDreLines(showGrossProfitPct = false): DreLineConfig[] {
  if (!showGrossProfitPct) return DRE_LINES;
  const index = DRE_LINES.findIndex(line => line.field === 'lucroPrejOperacionalBruto');
  return [
    ...DRE_LINES.slice(0, index + 1),
    { label: '% Lucro Bruto', field: 'lucroPrejOperacionalBruto', isPct: true, isGrossProfitPct: true },
    ...DRE_LINES.slice(index + 1),
  ];
}

// ─── Campos de departamento (para somar no modo anual) ───────────────────────

const DEPT_FIELDS: (keyof DreVwDept)[] = [
  'quant','receitaOperacionalLiquida','custoOperacionalReceita',
  'lucroPrejOperacionalBruto','outrasReceitasOperacionais','outrasDespesasOperacionais',
  'margemContribuicao','despPessoal','despServTerceiros','despOcupacao','despFuncionamento',
  'despVendas','lucroPrejOperacionalLiquido','amortizacoesDepreciacoes',
  'outrasReceitasFinanceiras','despFinanceirasNaoOperacional','despesasNaoOperacionais',
  'outrasRendasNaoOperacionais','lucroPrejAntesImpostos','provisoesIrpjCs',
  'participacoes','lucroLiquidoExercicio',
];

// ─── Departamentos VW ─────────────────────────────────────────────────────────

type DeptKey = 'novos' | 'usados' | 'direta' | 'pecas' | 'oficina' | 'funilaria' | 'adm';
export type VwDreAccountDetailsLoader = (
  year: number, month: number, department: DeptKey, field: keyof DreVwDept,
) => Promise<AudiDreAccountDetail[]>;

const DEPTS: { key: DeptKey; label: string; color: string }[] = [
  { key: 'novos',     label: 'Veículos Novos',         color: '#1d4ed8' },
  { key: 'direta',    label: 'Venda Direta',           color: '#0891b2' },
  { key: 'usados',    label: 'Veículos Usados',        color: '#7c3aed' },
  { key: 'pecas',     label: 'Peças e Acessórios',     color: '#059669' },
  { key: 'oficina',   label: 'Oficina / Assist. Técnica', color: '#d97706' },
  { key: 'funilaria', label: 'Funilaria',              color: '#db2777' },
  { key: 'adm',       label: 'Administração',          color: '#64748b' },
];

// Mapeamento DeptKey → Department do Dashboard Executivo
const DEPT_KEY_TO_DEPT: Partial<Record<DeptKey, Department>> = {
  novos:     'novos',
  direta:    'vendaDireta',
  usados:    'usados',
  pecas:     'pecas',
  oficina:   'oficina',
  funilaria: 'funilaria',
  adm:       'administracao',
};

// Mapeamento descricao → campo DreVwDept
const DESCRICAO_TO_FIELD: Record<string, keyof DreVwDept> = {
  'VOLUME DE VENDAS':                      'quant',
  'RECEITA OPERACIONAL LIQUIDA':           'receitaOperacionalLiquida',
  'CUSTO OPERACIONAL DA RECEITA':          'custoOperacionalReceita',
  'LUCRO (PREJUIZO) OPERACIONAL BRUTO':   'lucroPrejOperacionalBruto',
  'OUTRAS RECEITAS OPERACIONAIS':          'outrasReceitasOperacionais',
  'OUTRAS DESPESAS OPERACIONAIS':          'outrasDespesasOperacionais',
  'MARGEM DE CONTRIBUIÇÃO':               'margemContribuicao',
  'MARGEM DE CONTRIBUICAO':               'margemContribuicao',
  'DESPESAS C/ PESSOAL':                  'despPessoal',
  'DESPESAS C/ SERV. DE TERCEIROS':       'despServTerceiros',
  'DESPESAS C/ OCUPAÇÃO':                 'despOcupacao',
  'DESPESAS C/ OCUPACAO':                 'despOcupacao',
  'DESPESAS C/ FUNCIONAMENTO':            'despFuncionamento',
  'DESPESAS C/ VENDAS':                   'despVendas',
  'LUCRO (PREJUIZO) OPERACIONAL LIQUIDO': 'lucroPrejOperacionalLiquido',
  'AMORTIZAÇÕES E DEPRECIAÇÕES':          'amortizacoesDepreciacoes',
  'AMORTIZACOES E DEPRECIACOES':          'amortizacoesDepreciacoes',
  'OUTRAS RECEITAS FINANCEIRAS':          'outrasReceitasFinanceiras',
  'DESPESAS FINANCEIRAS NÃO OPERACIONAL': 'despFinanceirasNaoOperacional',
  'DESPESAS FINANCEIRAS NAO OPERACIONAL': 'despFinanceirasNaoOperacional',
  'DESPESAS NÃO OPERACIONAIS':            'despesasNaoOperacionais',
  'DESPESAS NAO OPERACIONAIS':            'despesasNaoOperacionais',
  'OUTRAS RENDAS NÃO OPERACIONAIS':       'outrasRendasNaoOperacionais',
  'OUTRAS RENDAS NAO OPERACIONAIS':       'outrasRendasNaoOperacionais',
  'LUCRO (PREJUIZO) ANTES IMPOSTOS':      'lucroPrejAntesImpostos',
  'PROVISÕES IRPJ E C.S.':               'provisoesIrpjCs',
  'PROVISOES IRPJ E C.S.':               'provisoesIrpjCs',
  'PARTICIPAÇÕES':                        'participacoes',
  'PARTICIPACOES':                        'participacoes',
  'LUCRO LIQUIDO DO EXERCICIO':           'lucroLiquidoExercicio',
};

function buildDeptFromDREData(dreData: any[] | null, monthIndex: number): DreVwDept {
  const dept = createEmptyDreVwRow(0, 0).novos;
  if (!dreData) return dept;
  for (const line of dreData) {
    const descKey = ((line.descricao as string) || (line.label as string) || '').toUpperCase().trim();
    const field = DESCRICAO_TO_FIELD[descKey];
    if (field) {
      const meses: number[] = line.meses || line.values || [];
      const val = meses[monthIndex];
      if (val !== undefined && val !== null && val !== 0) {
        dept[field] = val.toString();
      }
    }
  }
  return dept;
}

// ─── Componente Principal ────────────────────────────────────────────────────

interface VwDreTabProps {
  year: number;
  month: number;
  diasUteis: number;
  hideAjustes?: boolean;
  readOnly?: boolean;
  overlay?: (row: DreVwRow, year: number, month: number) => Promise<DreVwRow>;
  ajustada?: boolean;
  sourceRows?: (year: number) => Promise<(DreVwRow | null)[]>;
  sourceRowsVersion?: number;
  dataSourceLabel?: string;
  printTitle?: string;
  resumoFooter?: (printTarget: HTMLElement | null, onLoadingChange: (loading: boolean) => void) => ReactNode;
  accountDetails?: VwDreAccountDetailsLoader;
  showGrossProfitPct?: boolean;
}

export function VwDreTab({ year, month, hideAjustes, readOnly, overlay, ajustada, sourceRows, sourceRowsVersion, dataSourceLabel, printTitle, resumoFooter, accountDetails, showGrossProfitPct }: VwDreTabProps) {
  const [data, setData]       = useState<DreVwRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [sourceError, setSourceError] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [dirty, setDirty]     = useState(false);
  const [activeSection, setActiveSection] = useState<'resumo' | DeptKey | 'ajustes'>('resumo');
  const [prevData, setPrevData] = useState<DreVwRow[]>([]);
  const [annualView, setAnnualView] = useState<'anual' | 'mensal'>('anual');
  const [allMonthRows, setAllMonthRows] = useState<DreVwRow[]>(
    Array.from({ length: 12 }, (_, i) => createEmptyDreVwRow(0, i + 1))
  );
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [printFooterTarget, setPrintFooterTarget] = useState<HTMLElement | null>(null);
  const [printFooterLoading, setPrintFooterLoading] = useState(true);

  // ── Load ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    setDirty(false);
    setSourceError(false);

    if (sourceRows) {
      const loadRows = sourceRows;
      let active = true;
      async function loadSourceRows() {
        try {
          const loaded = await loadRows(year);
          const monthRows = await Promise.all(Array.from({ length: 12 }, async (_, index) => {
            const row = loaded[index] ?? createEmptyDreVwRow(year, index + 1);
            return overlay && loaded[index] ? overlay(row, year, index + 1) : row;
          }));
          if (!active) return;
          setAllMonthRows(monthRows);
          if (month === 0) {
            const summed = createEmptyDreVwRow(year, 0);
            for (const row of monthRows) {
              for (const department of DEPTS) {
                for (const field of DEPT_FIELDS) {
                  const total = parseVal(summed[department.key][field]) + parseVal(row[department.key][field]);
                  if (total !== 0) summed[department.key][field] = String(total);
                }
              }
            }
            setData(summed);
            setPrevData([]);
          } else {
            setData(monthRows[month - 1]);
            setPrevData(monthRows.slice(0, month - 1));
          }
        } catch (error) {
          console.error('Erro ao carregar a DRE VW da Simulação do Gerencial:', error);
          if (active) setSourceError(true);
        } finally {
          if (active) setLoading(false);
        }
      }
      void loadSourceRows();
      return () => { active = false; };
    }

    // ── MODO ANUAL ────────────────────────────────────────────────────────────
    if (month === 0) {
      const yr = year as 2024 | 2025 | 2026 | 2027 | 2028 | 2029;
      const syncable = DEPTS.filter(d => DEPT_KEY_TO_DEPT[d.key]);
      Promise.all([
        Promise.all(Array.from({ length: 12 }, async (_, i) => loadCanonicalVwRow(year, i + 1, await loadDreVw(year, i + 1)))),
        Promise.all(syncable.map(d =>
          loadDREDataAsync(yr, DEPT_KEY_TO_DEPT[d.key]!, 'vw')
            .then(dre => ({ deptKey: d.key as DeptKey, dre }))
        )),
      ]).then(async ([kvResults, dreResults]) => {
        const dreLk: Record<string, any[] | null> = {};
        for (const { deptKey, dre } of dreResults) dreLk[deptKey] = dre;
        function hasData(dept: DreVwDept) { return Object.values(dept).some(v => v !== ''); }
        function buildMRow(m: number, kv: DreVwRow | null): DreVwRow {
          const row = createEmptyDreVwRow(year, m);
          for (const d of DEPTS) {
            if (kv && hasData(kv[d.key])) row[d.key] = kv[d.key];
            else if (dreLk[d.key]) row[d.key] = buildDeptFromDREData(dreLk[d.key], m - 1);
          }
          if (kv) row.ajustes = migrateVwAjustes(kv.ajustes);
          return row;
        }
        const rawMonthRows = kvResults.map((kv, i) => buildMRow(i + 1, kv ?? null));
        const monthRows = overlay
          ? await Promise.all(rawMonthRows.map((r, i) => overlay(r, year, i + 1)))
          : rawMonthRows;
        setAllMonthRows(monthRows);
        const summed = createEmptyDreVwRow(year, 0);
        for (const row of monthRows) {
          for (const d of DEPTS) {
            for (const f of DEPT_FIELDS) {
              const t = parseVal(summed[d.key][f]) + parseVal(row[d.key][f]);
              if (t !== 0) summed[d.key][f] = t.toString();
            }
          }
          for (const adj of row.ajustes) {
            const ex = summed.ajustes.find(a => a.id === adj.id);
            if (ex) { for (const d of DEPTS) { const t = parseVal(ex.values[d.key]) + parseVal(adj.values[d.key]); if (t !== 0) ex.values[d.key] = t.toString(); } }
            else summed.ajustes.push({ ...adj, values: { ...adj.values } });
          }
        }
        setData(summed);
        setLoading(false);
      }).catch(error => {
        console.error('Erro ao carregar DRE VW anual:', error);
        setData(createEmptyDreVwRow(year, 0));
        setAllMonthRows(Array.from({ length: 12 }, (_, i) => createEmptyDreVwRow(year, i + 1)));
      }).finally(() => setLoading(false));
      return;
    }

    // ── MODO MENSAL ───────────────────────────────────────────────────────────
    const periods = getYtdPeriods(year, month);
    const allPeriods = [...periods, { year, month }];
    const uniqueYears = [...new Set(allPeriods.map(p => p.year))] as Array<2024 | 2025 | 2026 | 2027 | 2028 | 2029>;

    // Depts que têm equivalente no Dashboard Executivo VW
    const syncableDepts = DEPTS.filter(d => DEPT_KEY_TO_DEPT[d.key]);

    const deptDrePromises = syncableDepts.flatMap(d =>
      uniqueYears.map(y =>
        loadDREDataAsync(y, DEPT_KEY_TO_DEPT[d.key]!, 'vw')
          .then(dre => ({ deptKey: d.key as DeptKey, year: y, dre }))
      )
    );

    const ajustesPromises = [
      loadDreVw(year, month).then(kv => loadCanonicalVwRow(year, month, kv)),
      ...periods.map(p => loadDreVw(p.year, p.month).then(kv => loadCanonicalVwRow(p.year, p.month, kv))),
    ];

    Promise.all([
      Promise.all(ajustesPromises),
      Promise.all(deptDrePromises),
    ]).then(async ([ajustesResults, dreResults]) => {
      const [currentAjustes, ...prevAjustesArr] = ajustesResults;

      const dreLookup: Record<string, Record<number, any[] | null>> = {};
      for (const { deptKey, year: y, dre } of dreResults) {
        dreLookup[deptKey] ??= {};
        dreLookup[deptKey][y] = dre;
      }

      function hasDeptData(dept: DreVwDept): boolean {
        return Object.values(dept).some(v => v !== '');
      }

      function buildRow(y: number, m: number, kvRow: DreVwRow | null): DreVwRow {
        const row = createEmptyDreVwRow(y, m);
        for (const d of DEPTS) {
          if (kvRow && hasDeptData(kvRow[d.key])) {
            row[d.key] = kvRow[d.key];
          } else if (dreLookup[d.key]?.[y]) {
            row[d.key] = buildDeptFromDREData(dreLookup[d.key][y], m - 1);
          }
        }
        if (kvRow) {
          row.ajustes = migrateVwAjustes(kvRow.ajustes);
        }
        return row;
      }

      const baseData = buildRow(year, month, currentAjustes ?? null);
      const basePrev = periods.map((p, i) => buildRow(p.year, p.month, prevAjustesArr[i] ?? null));
      if (overlay) {
        const [adjData, adjPrev] = await Promise.all([
          overlay(baseData, year, month),
          Promise.all(basePrev.map((r, i) => overlay(r, periods[i].year, periods[i].month))),
        ]);
        setData(adjData);
        setPrevData(adjPrev);
      } else {
        setData(baseData);
        setPrevData(basePrev);
      }
    }).catch(error => {
      console.error('Erro ao carregar DRE VW:', error);
      setData(createEmptyDreVwRow(year, month));
      setPrevData([]);
    }).finally(() => setLoading(false));
  }, [year, month, overlay, sourceRows, sourceRowsVersion]);

  // ── Save ──────────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!data) return;
    setSaving(true);
    const ok = await saveDreVw(data);
    setSaving(false);
    if (ok) {
      setDirty(false);
      toast.success('Dados salvos com sucesso!');
    } else {
      toast.error('Erro ao salvar. Tente novamente.');
    }
  }, [data]);

  const handleCellChange = useCallback(
    (dept: DeptKey, field: keyof DreVwDept, value: string) => {
      setData(prev => {
        if (!prev) return prev;
        return { ...prev, [dept]: { ...prev[dept], [field]: value } };
      });
      setDirty(true);
    },
    []
  );

  const handleAjusteChange = useCallback(
    (rowId: string, dept: DeptKey, value: string) => {
      setData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          ajustes: prev.ajustes.map(r =>
            r.id === rowId ? { ...r, values: { ...r.values, [dept]: value } } : r
          ),
        };
      });
      setDirty(true);
    },
    []
  );

  const handleAjusteLabel = useCallback(
    (rowId: string, label: string) => {
      setData(prev => {
        if (!prev) return prev;
        return { ...prev, ajustes: prev.ajustes.map(r => r.id === rowId ? { ...r, label } : r) };
      });
      setDirty(true);
    },
    []
  );

  const handleAddAjusteRow = useCallback(() => {
    const newRow: VwAjusteRow = {
      id: `custom_${Date.now()}`,
      label: '',
      values: { novos: '', usados: '', direta: '', pecas: '', oficina: '', funilaria: '', adm: '' },
    };
    setData(prev => {
      if (!prev) return prev;
      return { ...prev, ajustes: [...prev.ajustes, newRow] };
    });
    setDirty(true);
  }, []);

  const handleDeleteAjusteRow = useCallback(
    (rowId: string) => {
      setData(prev => {
        if (!prev) return prev;
        return { ...prev, ajustes: prev.ajustes.filter(r => r.id !== rowId) };
      });
      setDirty(true);
    },
    []
  );

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin" />
          <span className="text-sm">Carregando dados...</span>
        </div>
      </div>
    );
  }

  if (sourceError) {
    return <p role="alert" className="p-4 text-sm text-red-700">Não foi possível carregar a DRE VW da Simulação do Gerencial.</p>;
  }
  if (!data) return null;

  const deptList = DEPTS.map(d => data[d.key]);

  return (
    <div className="flex flex-col gap-0 flex-1 min-h-0">
      <ScrollProgressBar scrollRef={scrollContainerRef} color={VW_COLOR} />

      {/* ── Sub-navegação de seções ─────────────────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center gap-1 overflow-x-auto">
        <button
          onClick={() => setActiveSection('resumo')}
          className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
            activeSection === 'resumo'
              ? `border-[${VW_COLOR}] text-[${VW_COLOR}]`
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
          style={activeSection === 'resumo' ? { borderBottomColor: VW_COLOR, color: VW_COLOR } : {}}
        >
          Resumo Geral
        </button>
        {DEPTS.map(d => (
          <button
            key={d.key}
            onClick={() => setActiveSection(d.key)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeSection === d.key
                ? 'border-transparent'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
            style={activeSection === d.key ? { borderBottomColor: VW_COLOR, color: VW_COLOR } : {}}
          >
            {d.label}
          </button>
        ))}
        {!hideAjustes && (
          <button
            onClick={() => setActiveSection('ajustes')}
            className="px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors border-transparent text-slate-500 hover:text-slate-700"
            style={activeSection === 'ajustes' ? { borderBottomColor: VW_COLOR, color: VW_COLOR } : {}}
          >
            Ajustes
          </button>
        )}

        <div className="flex-1" />

        {/* Badge de sincronização */}
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[0.65rem] font-medium mr-2">
          <RefreshCw className="w-3 h-3" />
          {dataSourceLabel ?? 'Sincronizado com Dashboard Executivo'}
        </div>

        {/* Botão Imprimir PDF */}
        <button
          onClick={() => printWithAutoFit()}
          disabled={!!resumoFooter && printFooterLoading}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors my-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200 mr-1"
        >
          <Printer className="w-3.5 h-3.5" />
          {resumoFooter && printFooterLoading ? 'Calculando P.E....' : 'Imprimir PDF'}
        </button>

        {/* Botão Salvar */}
        {!readOnly && (
        <button
          disabled={!dirty || saving}
          onClick={handleSave}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors my-1.5"
          style={dirty
            ? { backgroundColor: VW_COLOR, color: 'white' }
            : { backgroundColor: '#f1f5f9', color: '#94a3b8', cursor: 'not-allowed' }
          }
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
        )}
      </div>

      {/* ── Conteúdo ─────────────────────────────────────────────────────── */}
      <div ref={scrollContainerRef} className="flex-1 overflow-auto p-6 min-h-0">

        {activeSection === 'resumo' && month !== 0 && (
          <ResumoTable data={data} deptList={deptList} year={year} month={month} ajustada={ajustada} accountDetails={accountDetails} showGrossProfitPct={showGrossProfitPct} />
        )}
        {activeSection === 'resumo' && month === 0 && (
          <div className="flex flex-col gap-4">
            <div className="flex gap-2">
              <button
                onClick={() => setAnnualView('anual')}
                className="px-4 py-2 rounded-lg text-xs font-semibold transition-colors"
                style={annualView === 'anual' ? { backgroundColor: VW_COLOR, color: 'white' } : { backgroundColor: '#f1f5f9', color: '#64748b' }}
              >Resultado Anual</button>
              <button
                onClick={() => setAnnualView('mensal')}
                className="px-4 py-2 rounded-lg text-xs font-semibold transition-colors"
                style={annualView === 'mensal' ? { backgroundColor: VW_COLOR, color: 'white' } : { backgroundColor: '#f1f5f9', color: '#64748b' }}
              >Evolução Mensal</button>
            </div>
            {annualView === 'anual' && <ResumoTable data={data} deptList={deptList} year={year} month={0} ajustada={ajustada} accountDetails={accountDetails} showGrossProfitPct={showGrossProfitPct} />}
            {annualView === 'mensal' && <VwEvolucaoMensalTable allMonthRows={allMonthRows} year={year} ajustada={ajustada} showGrossProfitPct={showGrossProfitPct} />}
          </div>
        )}

        {resumoFooter && (
          <div hidden={activeSection !== 'resumo' || (month === 0 && annualView !== 'anual')}>
            {resumoFooter(printFooterTarget, setPrintFooterLoading)}
          </div>
        )}

        {DEPTS.map(d =>
          activeSection === d.key ? (
            month === 0
              ? <VwDeptEvolucaoTable key={d.key} deptKey={d.key} deptLabel={d.label} allMonthRows={allMonthRows} year={year} ajustada={ajustada} accountDetails={accountDetails} showGrossProfitPct={showGrossProfitPct} />
              : <DeptTable key={d.key} deptKey={d.key} deptLabel={d.label} dept={data[d.key]} prevDepts={prevData.map(row => row[d.key])} prevPeriods={getYtdPeriods(year, month)} year={year} month={month} onChange={(field, value) => handleCellChange(d.key, field, value)} readOnly={readOnly} ajustada={ajustada} accountDetails={accountDetails} showGrossProfitPct={showGrossProfitPct} />
          ) : null
        )}

        {!hideAjustes && activeSection === 'ajustes' && (
          <AjustesTable
            ajustes={data.ajustes}
            onChange={handleAjusteChange}
            onLabelChange={handleAjusteLabel}
            onAdd={handleAddAjusteRow}
            onDelete={handleDeleteAjusteRow}
            data={data}
            year={year}
            month={month}
          />
        )}
      </div>

      {/* ── Portal de Impressão ──────────────────────────────────────────── */}
      {typeof document !== 'undefined' && document.getElementById('print-root') &&
        createPortal(
          <PrintableReport data={data} prevData={prevData} year={year} month={month} ajustada={ajustada} printTitle={printTitle} showGrossProfitPct={showGrossProfitPct} onPrintFooterTarget={resumoFooter ? setPrintFooterTarget : undefined} />,
          document.getElementById('print-root')!
        )
      }
    </div>
  );
}

// ─── Selo "DRE Ajustada" ──────────────────────────────────────────────────────

function AjustadaBadge() {
  return (
    <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-400 text-amber-950 align-middle">
      DRE Ajustada
    </span>
  );
}

function PrintAjustadaBadge() {
  return (
    <span style={{ marginLeft: '6px', padding: '1px 5px', borderRadius: '8px', fontSize: '6.5pt', fontWeight: 700, backgroundColor: '#fbbf24', color: '#451a03' }}>
      DRE Ajustada
    </span>
  );
}

// ─── Tabela Resumo Geral ──────────────────────────────────────────────────────

function ResumoTable({ data, deptList, year, month, ajustada, accountDetails, showGrossProfitPct }: {
  data: DreVwRow; deptList: DreVwDept[]; year: number; month: number; ajustada?: boolean; accountDetails?: VwDreAccountDetailsLoader; showGrossProfitPct?: boolean;
}) {
  const NCOLS = DEPTS.length + 2; // desc + depts + total
  const [expandedField, setExpandedField] = useState<keyof DreVwDept | null>(null);
  const [details, setDetails] = useState<Partial<Record<DeptKey, AudiDreAccountDetail[]>>>({});
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    request.current += 1;
    setExpandedField(null);
    setDetails({});
    setDetailsLoading(false);
    setDetailsError(false);
    return () => { request.current += 1; };
  }, [year, month, accountDetails]);

  async function toggleDetails(field: keyof DreVwDept) {
    if (expandedField === field) {
      request.current += 1;
      setExpandedField(null);
      setDetailsLoading(false);
      return;
    }
    if (!accountDetails) return;
    const requestId = ++request.current;
    setExpandedField(field);
    setDetailsLoading(true);
    setDetailsError(false);
    try {
      const entries = await Promise.all(DEPTS.map(async department =>
        [department.key, await accountDetails(year, month, department.key, field)] as const
      ));
      if (requestId === request.current) setDetails(Object.fromEntries(entries));
    } catch (cause) {
      console.error('Erro ao carregar contas do detalhamento da DRE VW:', cause);
      if (requestId === request.current) {
        setDetailsError(true);
        toast.error('Não foi possível carregar o detalhamento das contas.');
      }
    } finally {
      if (requestId === request.current) setDetailsLoading(false);
    }
  }

  function renderDetails(accounts: AudiDreAccountDetail[]) {
    if (detailsLoading) return <span className="text-slate-500">Carregando contas...</span>;
    if (detailsError) return <span className="text-rose-700">Falha ao carregar.</span>;
    if (!accounts.length) return <span className="text-slate-500">Sem contas associadas.</span>;
    return <div className="max-h-44 min-w-[9rem] space-y-1 overflow-y-auto">
      {accounts.map((detail, index) => (
        <div key={`${detail.account}-${index}`} className="flex items-start justify-between gap-2 text-left">
          <span className="break-all text-slate-700">{detail.account}</span>
          <span className="shrink-0 font-medium text-slate-800">{formatDreAmount(detail.value)}</span>
        </div>
      ))}
    </div>;
  }
  const totalDetails = new Map<string, number>();
  for (const department of DEPTS) {
    for (const detail of details[department.key] ?? []) {
      totalDetails.set(detail.account, (totalDetails.get(detail.account) ?? 0) + detail.value);
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="text-white px-6 py-3" style={{ backgroundColor: VW_COLOR }}>
        <h2 className="font-bold text-base">VW NORTE{ajustada && <AjustadaBadge />}</h2>
        <p className="text-xs mt-0.5 opacity-80">{month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Demonstrativo de Resultados</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200" style={{ borderBottom: `2px solid ${VW_COLOR}` }}>
              <th className="text-left px-4 py-3 font-bold text-slate-800 text-sm w-52 min-w-[13rem]">Descrição</th>
              {DEPTS.map(d => (
                <th key={d.key} className="text-center px-3 py-3 font-bold text-sm min-w-[8rem] text-slate-800">
                  {d.label}
                </th>
              ))}
              <th className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[8rem] bg-slate-300">Total</th>
            </tr>
          </thead>
          <tbody>
            {getDreLines(showGrossProfitPct).map((line, idx) => {
              if (line.separator) {
                return <tr key={idx}><td colSpan={NCOLS} className="h-px bg-slate-100" /></tr>;
              }
              if (line.isPct) {
                const _rT = DEPTS.reduce((s, d) => d.key === 'adm' ? s : s + parseVal(data[d.key].receitaOperacionalLiquida), 0);
                const _vT = DEPTS.reduce((s, d) => d.key === 'adm' ? s : s + parseVal(data[d.key][line.field]), 0);
                return (
                  <tr key={idx} className="border-b border-slate-100 bg-slate-50/50 text-slate-500">
                    <td className="px-4 py-0.5 pl-7 text-[0.68rem] italic">{line.label}</td>
                    {DEPTS.map(d => <td key={d.key} className="px-3 py-0.5 text-center text-[0.68rem] italic">{line.isGrossProfitPct && d.key === 'adm' ? '—' : pctStr(parseVal(data[d.key][line.field]), parseVal(data[d.key].receitaOperacionalLiquida))}</td>)}
                    <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">{pctStr(_vT, _rT)}</td>
                  </tr>
                );
              }
              const isQuant = line.field === 'quant' && idx === 0;
              const canExpand = !!accountDetails && ACCOUNT_BACKED_FIELDS.has(line.field)
                && !line.isTotal && !line.isSubtotal && !line.isPct;
              const rowStyle = line.isTotal ? { backgroundColor: VW_COLOR } : undefined;
              const rowClass = line.isTotal
                ? 'text-white font-bold'
                : line.isSubtotal
                ? 'bg-slate-100 font-semibold text-black'
                : 'hover:bg-slate-50 text-black';

              return (
                <Fragment key={idx}>
                <tr className={`border-b border-slate-100 ${rowClass}`} style={rowStyle}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>
                    <div className="flex items-center gap-1">
                      {canExpand && <button type="button" onClick={() => void toggleDetails(line.field)}
                        aria-expanded={expandedField === line.field}
                        aria-label={`${expandedField === line.field ? 'Recolher' : 'Expandir'} contas de ${line.label}`}
                        className="rounded p-0.5 text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-400">
                        {expandedField === line.field ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                      </button>}
                      <span>{line.label}</span>
                    </div>
                  </td>
                  {DEPTS.map(d => {
                    const isAdmROL = d.key === 'adm' && line.field === 'receitaOperacionalLiquida';
                    const val = data[d.key][line.field];
                    const display = isAdmROL
                      ? '0,00'
                      : isQuant
                      ? ((parseInt(String(val)) || 0) > 0 ? String(parseInt(String(val))) : '—')
                      : (parseVal(val) !== 0 ? formatDreAmount(parseVal(val)) : '—');
                    return <td key={d.key} className="px-3 py-1.5 text-center">{display}</td>;
                  })}
                  <td
                    className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? 'text-white' : 'bg-slate-50 text-black'}`}
                    style={line.isTotal ? { backgroundColor: VW_COLOR_DRK } : undefined}
                  >
                    {isQuant
                      ? (() => { const t = deptList.reduce((s, dep) => s + (parseInt(dep.quant) || 0), 0); return t > 0 ? t.toString() : '—'; })()
                      : (() => {
                          const t = DEPTS.reduce((s, d) => {
                            if (d.key === 'adm' && line.field === 'receitaOperacionalLiquida') return s;
                            return s + parseVal(data[d.key][line.field]);
                          }, 0);
                          return t !== 0 ? formatDreAmount(t) : '—';
                        })()
                    }
                  </td>
                </tr>
                {canExpand && expandedField === line.field && (
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <td className="px-4 py-2 align-top text-left font-semibold text-slate-600">Contas que compõem a linha</td>
                    {DEPTS.map(department => <td key={department.key} className="px-3 py-2 align-top text-center">{renderDetails(details[department.key] ?? [])}</td>)}
                    <td className="bg-slate-100 px-3 py-2 align-top text-center">
                      {renderDetails([...totalDetails].map(([account, value]) => ({ account, value })))}
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Tabela por Departamento ──────────────────────────────────────────────────

function DeptTable({ deptKey, deptLabel, dept, prevDepts, prevPeriods, year, month, onChange, readOnly, ajustada, accountDetails, showGrossProfitPct }: {
  deptKey: DeptKey; deptLabel: string;
  dept: DreVwDept; prevDepts: DreVwDept[];
  prevPeriods: { year: number; month: number }[];
  year: number; month: number;
  onChange: (field: keyof DreVwDept, value: string) => void;
  readOnly?: boolean;
  ajustada?: boolean;
  accountDetails?: VwDreAccountDetailsLoader;
  showGrossProfitPct?: boolean;
}) {
  const totalCols = 1 + prevPeriods.length + 1 + 1 + 1;
  const [expandedField, setExpandedField] = useState<keyof DreVwDept | null>(null);
  useEffect(() => { setExpandedField(null); }, [year, month, deptKey, accountDetails]);
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="px-6 py-3 text-white font-bold flex items-center gap-3" style={{ backgroundColor: VW_COLOR }}>
        <span className="text-base">VW Norte — {deptLabel}</span>
        <span className="text-xs opacity-75 font-normal">{month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]}/${year}`}</span>
        {ajustada && <AjustadaBadge />}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200" style={{ borderBottom: `2px solid ${VW_COLOR}` }}>
              <th className="text-left px-4 py-3 font-bold text-sm text-slate-800 w-52 min-w-[13rem]">Descrição</th>
              {prevPeriods.map(p => (
                <th key={`${p.year}-${p.month}`} className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[8rem]">
                  {MONTHS[p.month - 1]}/{p.year}
                </th>
              ))}
              <th className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[8rem]">
                {MONTHS[month - 1]}/{year}
              </th>
              <th className="text-center px-2 py-3 font-bold text-sm text-slate-800 min-w-[5.5rem] bg-slate-300 border-l border-slate-400">Var. M/M</th>
              <th className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[8rem] bg-slate-300">Total {year}</th>
            </tr>
          </thead>
          <tbody>
            {getDreLines(showGrossProfitPct).map((line, idx) => {
              if (line.separator) {
                return <tr key={idx}><td colSpan={totalCols} className="h-px bg-slate-100" /></tr>;
              }
              if (line.isPct) {
                const _allD = [...prevDepts, dept];
                const _allP = [...prevPeriods, { year, month }];
                const _yrD = _allD.filter((_, i) => _allP[i].year === year);
                const _val = _yrD.reduce((s, d) => s + parseVal(d[line.field]), 0);
                const _rol = _yrD.reduce((s, d) => s + parseVal(d.receitaOperacionalLiquida), 0);
                return (
                  <tr key={idx} className="border-b border-slate-100 bg-slate-50/50 text-slate-500">
                    <td className="px-4 py-0.5 pl-7 text-[0.68rem] italic">{line.label}</td>
                    {prevDepts.map((pd, pi) => <td key={pi} className="px-3 py-0.5 text-center text-[0.68rem] italic">{line.isGrossProfitPct && deptKey === 'adm' ? '—' : pctStr(parseVal(pd[line.field]), parseVal(pd.receitaOperacionalLiquida))}</td>)}
                    <td className="px-2 py-0.5 text-center text-[0.68rem] italic">{line.isGrossProfitPct && deptKey === 'adm' ? '—' : pctStr(parseVal(dept[line.field]), parseVal(dept.receitaOperacionalLiquida))}</td>
                    <td className="px-2 py-0.5 text-center text-[0.68rem] border-l border-slate-200">—</td>
                    <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">{line.isGrossProfitPct && deptKey === 'adm' ? '—' : pctStr(_val, _rol)}</td>
                  </tr>
                );
              }
              const isQuant = line.field === 'quant' && idx === 0;
              const isAdmROL = deptKey === 'adm' && line.field === 'receitaOperacionalLiquida';
              const canExpand = !!accountDetails && ACCOUNT_BACKED_FIELDS.has(line.field)
                && !line.isTotal && !line.isSubtotal && !line.isPct;
              const rowStyle = line.isTotal ? { backgroundColor: VW_COLOR } : undefined;
              const rowClass = line.isTotal
                ? 'text-white font-bold'
                : line.isSubtotal
                ? 'bg-slate-100 font-semibold text-black'
                : 'hover:bg-slate-50 text-black';

              const prevDept = prevDepts[prevDepts.length - 1];
              let varMM = '';
              if (prevDept) {
                if (isQuant) {
                  const cur = parseInt(String(dept[line.field])) || 0;
                  const prv = parseInt(String(prevDept[line.field])) || 0;
                  if (prv !== 0) { const pct = ((cur - prv) / Math.abs(prv)) * 100; varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; }
                } else if (!isAdmROL) {
                  const cur = parseVal(dept[line.field]); const prv = parseVal(prevDept[line.field]);
                  if (prv !== 0) { const pct = ((cur - prv) / Math.abs(prv)) * 100; varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; }
                }
              }

              const allDepts = [...prevDepts, dept];
              const allPeriodsWithCurrent = [...prevPeriods, { year, month }];
              const yearDepts = allDepts.filter((_, i) => allPeriodsWithCurrent[i].year === year);
              let totalStr: string;
              if (isQuant) {
                const t = yearDepts.reduce((s, d) => s + (parseInt(String(d.quant)) || 0), 0);
                totalStr = t > 0 ? t.toString() : '—';
              } else if (isAdmROL) {
                totalStr = '0,00';
              } else {
                const t = yearDepts.reduce((s, d) => s + parseVal(d[line.field]), 0);
                totalStr = t !== 0 ? formatDreAmount(t) : '—';
              }

              return (
                <Fragment key={idx}>
                <tr className={`border-b border-slate-100 ${rowClass}`} style={rowStyle}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>
                    <div className="flex items-center gap-1">
                      {canExpand && <button type="button" onClick={() => setExpandedField(current => current === line.field ? null : line.field)}
                        aria-expanded={expandedField === line.field}
                        aria-label={`${expandedField === line.field ? 'Recolher' : 'Expandir'} contas de ${line.label}`}
                        className="rounded p-0.5 text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-400">
                        {expandedField === line.field ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                      </button>}
                      <span>{line.label}</span>
                    </div>
                  </td>
                  {prevDepts.map((pd, pi) => {
                    const v = pd[line.field];
                    const num = isQuant ? (parseInt(String(v)) || 0) : parseVal(v);
                    const display = isAdmROL ? '0,00' : isQuant ? (num > 0 ? num.toString() : '—') : (num !== 0 ? formatDreAmount(num) : '—');
                    return <td key={pi} className="px-3 py-1.5 text-center">{display}</td>;
                  })}
                  <td className="px-2 py-1 text-center">
                    {isAdmROL
                      ? <span className="block w-full text-center px-1 py-0.5 min-w-[5rem]">0,00</span>
                      : <EditableCell value={dept[line.field]} onChange={v => onChange(line.field, v)} isTotal={line.isTotal} isNegative={line.isNegative} isQuant={isQuant} readOnly={readOnly} />
                    }
                  </td>
                  <td className="px-2 py-1.5 text-center text-[0.68rem] border-l border-slate-200">{varMM || '—'}</td>
                  <td
                    className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? 'text-white' : 'bg-slate-50 text-black'}`}
                    style={line.isTotal ? { backgroundColor: VW_COLOR_DRK } : undefined}
                  >
                    {totalStr}
                  </td>
                </tr>
                {canExpand && expandedField === line.field && accountDetails && (
                  <DepartmentAccountDetailsRows year={year} months={[...prevPeriods.map(period => period.month), month]}
                    department={deptKey} field={line.field} accountDetails={accountDetails} />
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Tabela de Ajustes ────────────────────────────────────────────────────────

function AjustesTable({ ajustes, onChange, onLabelChange, onAdd, onDelete, data, year, month }: {
  ajustes: VwAjusteRow[];
  onChange: (rowId: string, dept: DeptKey, value: string) => void;
  onLabelChange: (rowId: string, label: string) => void;
  onAdd: () => void;
  onDelete: (rowId: string) => void;
  data: DreVwRow;
  year: number; month: number;
}) {
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const prevLen = useRef(ajustes.length);

  useEffect(() => {
    if (ajustes.length > prevLen.current) {
      const last = ajustes[ajustes.length - 1];
      if (!last.label) { setEditingLabelId(last.id); setLabelDraft(''); }
    }
    prevLen.current = ajustes.length;
  }, [ajustes]);

  function startEditLabel(row: VwAjusteRow) { setEditingLabelId(row.id); setLabelDraft(row.label); }
  function confirmLabel() { if (editingLabelId !== null) { onLabelChange(editingLabelId, labelDraft); setEditingLabelId(null); } }

  const deptList = DEPTS.map(d => data[d.key]);
  const totalLiquido = sumDepts(deptList, 'lucroLiquidoExercicio');
  const totalLiqNum = deptList.reduce((sum, dept) => sum + parseVal(dept.lucroLiquidoExercicio), 0);
  const rowTotals = ajustes.map(row => ({ id: row.id, total: DEPTS.reduce((s, d) => s + parseVal(row.values[d.key]), 0) }));
  const totalAjustes = rowTotals.reduce((s, r) => s + r.total, 0);
  const totalAjustado = totalLiqNum + totalAjustes;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="text-white px-6 py-3" style={{ backgroundColor: VW_COLOR }}>
        <h2 className="font-bold text-base">VW NORTE</h2>
        <p className="text-xs mt-0.5 opacity-80">{month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Ajustes</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="w-7 px-1" />
              <th className="text-left px-4 py-2.5 font-semibold text-slate-600 w-52 min-w-[13rem]">Descrição</th>
              {DEPTS.map(d => (
                <th key={d.key} className="text-center px-3 py-2.5 font-semibold min-w-[8rem]" style={{ color: VW_COLOR }}>
                  {d.label}
                </th>
              ))}
              <th className="text-center px-3 py-2.5 font-bold text-slate-700 min-w-[8rem] bg-slate-100">Total</th>
            </tr>
          </thead>
          <tbody>
            {/* Lucro Líquido do Exercício */}
            <tr className="text-white font-bold" style={{ backgroundColor: VW_COLOR }}>
              <td className="w-7" />
              <td className="px-4 py-1.5">Lucro Líquido do Exercício</td>
              {DEPTS.map(d => {
                const raw = data[d.key].lucroLiquidoExercicio;
                const display = month === 0
                  ? (parseVal(raw) !== 0 ? formatDreAmount(parseVal(raw)) : '—')
                  : (raw ? fmtNum(raw) : '—');
                return <td key={d.key} className="px-3 py-1.5 text-center">{display}</td>;
              })}
              <td className="px-3 py-1.5 text-center text-white" style={{ backgroundColor: VW_COLOR_DRK }}>
                {month === 0
                  ? (totalLiqNum !== 0 ? formatDreAmount(totalLiqNum) : '—')
                  : (totalLiquido ? fmtNum(totalLiquido) : '—')}
              </td>
            </tr>

            {/* Linhas dinâmicas */}
            {ajustes.map(row => {
              const rowTotal = rowTotals.find(r => r.id === row.id)?.total ?? 0;
              return (
                <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50 text-slate-600 group">
                  <td className="w-7 px-1 text-center">
                    <button onClick={() => onDelete(row.id)} className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-red-600 p-0.5 rounded" title="Excluir linha">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </td>
                  <td className="px-4 py-1 pl-7">
                    {editingLabelId === row.id ? (
                      <input
                        autoFocus
                        className="w-full border rounded px-2 py-0.5 text-xs outline-none"
                        style={{ borderColor: VW_COLOR }}
                        value={labelDraft}
                        onChange={e => setLabelDraft(e.target.value)}
                        onBlur={confirmLabel}
                        onKeyDown={e => { if (e.key === 'Enter') confirmLabel(); if (e.key === 'Escape') setEditingLabelId(null); }}
                        placeholder="Descrição da linha..."
                      />
                    ) : (
                      <span className="cursor-text hover:text-slate-800 transition-colors" title="Clique para editar" onClick={() => startEditLabel(row)}>
                        {row.label || <span className="text-slate-300 italic">Clique para editar...</span>}
                      </span>
                    )}
                  </td>
                  {DEPTS.map(d => (
                    <td key={d.key} className="px-2 py-1 text-center">
                      <EditableCell value={row.values[d.key]} onChange={v => onChange(row.id, d.key, v)} />
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-center bg-slate-50 text-slate-700 font-semibold">
                    {rowTotal !== 0 ? formatDreAmount(rowTotal) : '—'}
                  </td>
                </tr>
              );
            })}

            {/* Resultado Ajustado */}
            <tr className="text-white font-bold" style={{ backgroundColor: VW_COLOR }}>
              <td className="w-7" />
              <td className="px-4 py-2">RESULTADO DO PERÍODO AJUSTADO</td>
              {DEPTS.map(d => {
                const liq = parseVal(data[d.key].lucroLiquidoExercicio);
                const adj = ajustes.reduce((s, r) => s + parseVal(r.values[d.key]), 0);
                return <td key={d.key} className="px-3 py-2 text-center">{(liq + adj) !== 0 ? formatDreAmount(liq + adj) : '—'}</td>;
              })}
              <td className="px-3 py-2 text-center text-white" style={{ backgroundColor: VW_COLOR_DRK }}>
                {totalAjustado !== 0 ? formatDreAmount(totalAjustado) : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="px-4 py-2 border-t border-slate-100">
        <button onClick={onAdd} className="flex items-center gap-1.5 text-xs font-medium transition-colors" style={{ color: VW_COLOR }}>
          <Plus className="w-3.5 h-3.5" />
          Adicionar linha
        </button>
      </div>
    </div>
  );
}

// ─── Célula Editável ──────────────────────────────────────────────────────────

function EditableCell({ value, onChange, isTotal = false, isNegative = false, isQuant = false, readOnly = false }: {
  value: string; onChange: (v: string) => void;
  isTotal?: boolean; isNegative?: boolean; isQuant?: boolean; readOnly?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const numVal = parseFloat(value.replace(/\./g, '').replace(',', '.'));
  const isNeg = !isNaN(numVal) && numVal < 0;
  const display = value ? fmtNum(value) : '';

  function commitEdit() { onChange(draft); setEditing(false); }

  if (readOnly) {
    return (
      <span className={`block w-full text-center px-1 py-0.5 min-w-[5rem] ${!value ? 'text-slate-300' : ''}`}>
        {display || '—'}
      </span>
    );
  }

  if (editing) {
    return (
      <input
        autoFocus value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commitEdit}
        onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditing(false); }}
        className={`w-full text-center bg-yellow-50 border border-yellow-300 rounded px-1 py-0.5 outline-none text-xs ${isTotal ? 'text-slate-800' : ''}`}
      />
    );
  }

  return (
    <span
      onClick={() => { setDraft(value); setEditing(true); }}
      title="Clique para editar"
      className={`block w-full text-center cursor-pointer rounded px-1 py-0.5 hover:bg-yellow-50 hover:ring-1 hover:ring-yellow-200 transition-colors min-w-[5rem] ${!value ? 'text-slate-300' : ''}`}
    >
      {display || '—'}
    </span>
  );
}

// ─── Evolução Mensal (Anual) ─────────────────────────────────────────────────

function VwEvolucaoMensalTable({ allMonthRows, year, ajustada, showGrossProfitPct }: { allMonthRows: DreVwRow[]; year: number; ajustada?: boolean; showGrossProfitPct?: boolean }) {
  const monthlyTotals = allMonthRows.map(row =>
    Object.fromEntries(DEPT_FIELDS.map(f => [
      f, DEPTS.reduce((s, d) => s + parseVal(row[d.key][f]), 0)
    ])) as Record<keyof DreVwDept, number>
  );
  const annualTotal = Object.fromEntries(DEPT_FIELDS.map(f => [
    f, monthlyTotals.reduce((s, mt) => s + (mt[f] ?? 0), 0)
  ])) as Record<keyof DreVwDept, number>;
  const NCOLS = 14;
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="text-white px-6 py-3" style={{ backgroundColor: VW_COLOR }}>
        <h2 className="font-bold text-base">VW NORTE{ajustada && <AjustadaBadge />}</h2>
        <p className="text-xs mt-0.5 opacity-80">Ano {year} — Evolução Mensal (todos os departamentos)</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200" style={{ borderBottom: `2px solid ${VW_COLOR}` }}>
              <th className="text-left px-4 py-3 font-bold text-slate-800 text-sm w-44 min-w-[11rem]">Descrição</th>
              {MONTHS.map((m, i) => <th key={i} className="text-center px-2 py-3 font-bold text-sm text-slate-800 min-w-[5.5rem]">{m.slice(0,3)}</th>)}
              <th className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[7rem] bg-slate-300">Total Acum.</th>
            </tr>
          </thead>
          <tbody>
            {getDreLines(showGrossProfitPct).map((line, idx) => {
              if (line.separator) return <tr key={idx}><td colSpan={NCOLS} className="h-px bg-slate-100" /></tr>;
              if (line.isPct) return (
                <tr key={idx} className="border-b border-slate-100 bg-slate-50/50 text-slate-500">
                  <td className="px-4 py-0.5 pl-7 text-[0.68rem] italic">{line.label}</td>
                  {monthlyTotals.map((mt, mi) => <td key={mi} className="px-2 py-0.5 text-center text-[0.68rem] italic">{pctStr(mt[line.field] ?? 0, mt.receitaOperacionalLiquida ?? 0)}</td>)}
                  <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">{pctStr(annualTotal[line.field] ?? 0, annualTotal.receitaOperacionalLiquida ?? 0)}</td>
                </tr>
              );
              const isQuant = line.field === 'quant' && idx === 0;
              const rowClass = line.isTotal ? 'text-white font-bold' : line.isSubtotal ? 'bg-slate-100 font-semibold text-black' : 'hover:bg-slate-50 text-black';
              return (
                <tr key={idx} className={`border-b border-slate-100 ${rowClass}`} style={line.isTotal ? { backgroundColor: VW_COLOR } : undefined}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>{line.label}</td>
                  {monthlyTotals.map((mt, mi) => {
                    const val = mt[line.field] ?? 0;
                    return <td key={mi} className="px-2 py-1.5 text-center">{isQuant ? (Math.round(val) > 0 ? Math.round(val).toString() : '—') : (val !== 0 ? formatDreAmount(val) : '—')}</td>;
                  })}
                  <td className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? 'text-white' : 'bg-slate-50 text-black'}`} style={line.isTotal ? { backgroundColor: VW_COLOR_DRK } : undefined}>
                    {(() => { const v = annualTotal[line.field] ?? 0; return isQuant ? (Math.round(v) > 0 ? Math.round(v).toString() : '—') : (v !== 0 ? formatDreAmount(v) : '—'); })()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VwDeptEvolucaoTable({ deptKey, deptLabel, allMonthRows, year, ajustada, accountDetails, showGrossProfitPct }: {
  deptKey: DeptKey; deptLabel: string; allMonthRows: DreVwRow[]; year: number; ajustada?: boolean; accountDetails?: VwDreAccountDetailsLoader; showGrossProfitPct?: boolean;
}) {
  const isAdm = deptKey === 'adm';
  const [expandedField, setExpandedField] = useState<keyof DreVwDept | null>(null);
  useEffect(() => { setExpandedField(null); }, [year, deptKey, accountDetails]);
  const annualTotals = Object.fromEntries(DEPT_FIELDS.map(f => [
    f, allMonthRows.reduce((s, row) => s + parseVal(row[deptKey][f]), 0)
  ])) as Record<keyof DreVwDept, number>;
  const NCOLS = 15;
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="text-white px-6 py-3" style={{ backgroundColor: VW_COLOR }}>
        <h2 className="font-bold text-base">VW Norte — {deptLabel}{ajustada && <AjustadaBadge />}</h2>
        <p className="text-xs mt-0.5 opacity-80">Ano {year} — Evolução Mensal</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200" style={{ borderBottom: `2px solid ${VW_COLOR}` }}>
              <th className="text-left px-4 py-3 font-bold text-slate-800 text-sm w-44 min-w-[11rem]">Descrição</th>
              {MONTHS.map((m, i) => <th key={i} className="text-center px-2 py-3 font-bold text-sm text-slate-800 min-w-[5.5rem]">{m.slice(0,3)}</th>)}
              <th className="text-center px-2 py-3 font-bold text-sm text-slate-800 min-w-[5.5rem] bg-slate-300 border-l border-slate-400">Var. M/M</th>
              <th className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[7rem] bg-slate-300">Total Anual</th>
            </tr>
          </thead>
          <tbody>
            {getDreLines(showGrossProfitPct).map((line, idx) => {
              if (line.separator) return <tr key={idx}><td colSpan={NCOLS} className="h-px bg-slate-100" /></tr>;
              if (line.isPct) return (
                <tr key={idx} className="border-b border-slate-100 bg-slate-50/50 text-slate-500">
                  <td className="px-4 py-0.5 pl-7 text-[0.68rem] italic">{line.label}</td>
                  {allMonthRows.map((row, mi) => <td key={mi} className="px-2 py-0.5 text-center text-[0.68rem] italic">{isAdm ? '—' : pctStr(parseVal(row[deptKey][line.field]), parseVal(row[deptKey].receitaOperacionalLiquida))}</td>)}
                  <td className="px-2 py-0.5 text-center text-[0.68rem] border-l border-slate-200">—</td>
                  <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">{isAdm ? '—' : pctStr(annualTotals[line.field] ?? 0, annualTotals.receitaOperacionalLiquida ?? 0)}</td>
                </tr>
              );
              const isQuant = line.field === 'quant' && idx === 0;
              const isAdmROL = isAdm && line.field === 'receitaOperacionalLiquida';
              const canExpand = !!accountDetails && ACCOUNT_BACKED_FIELDS.has(line.field)
                && !line.isTotal && !line.isSubtotal && !line.isPct;
              const rowClass = line.isTotal ? 'text-white font-bold' : line.isSubtotal ? 'bg-slate-100 font-semibold text-black' : 'hover:bg-slate-50 text-black';
              const lastVal = parseVal(allMonthRows[allMonthRows.length - 1]?.[deptKey]?.[line.field]);
              const prevVal = parseVal(allMonthRows[allMonthRows.length - 2]?.[deptKey]?.[line.field]);
              let varMM = '';
              if (prevVal !== 0 && !isAdmROL) { const pct = ((lastVal - prevVal) / Math.abs(prevVal)) * 100; varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; }
              return (
                <Fragment key={idx}>
                <tr className={`border-b border-slate-100 ${rowClass}`} style={line.isTotal ? { backgroundColor: VW_COLOR } : undefined}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>
                    <div className="flex items-center gap-1">
                      {canExpand && <button type="button" onClick={() => setExpandedField(current => current === line.field ? null : line.field)}
                        aria-expanded={expandedField === line.field}
                        aria-label={`${expandedField === line.field ? 'Recolher' : 'Expandir'} contas de ${line.label}`}
                        className="rounded p-0.5 text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-400">
                        {expandedField === line.field ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                      </button>}
                      <span>{line.label}</span>
                    </div>
                  </td>
                  {allMonthRows.map((row, mi) => {
                    const v = isAdmROL ? 0 : isQuant ? (parseInt(String(row[deptKey][line.field])) || 0) : parseVal(row[deptKey][line.field]);
                    return <td key={mi} className="px-2 py-1.5 text-center">{isAdmROL ? '0,00' : isQuant ? (v > 0 ? v.toString() : '—') : (v !== 0 ? formatDreAmount(v) : '—')}</td>;
                  })}
                  <td className="px-2 py-1.5 text-center text-[0.68rem] border-l border-slate-200">{varMM || '—'}</td>
                  <td className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? 'text-white' : 'bg-slate-50 text-black'}`} style={line.isTotal ? { backgroundColor: VW_COLOR_DRK } : undefined}>
                    {(() => { const v = isAdmROL ? 0 : annualTotals[line.field] ?? 0; return isQuant ? (Math.round(v) > 0 ? Math.round(v).toString() : '—') : (v !== 0 ? formatDreAmount(v) : '—'); })()}
                  </td>
                </tr>
                {canExpand && expandedField === line.field && accountDetails && (
                  <DepartmentAccountDetailsRows year={year} months={MONTHS.map((_, index) => index + 1)}
                    department={deptKey} field={line.field} accountDetails={accountDetails} />
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Relatório Imprimível ─────────────────────────────────────────────────────

function PrintableReport({ data, prevData, year, month, ajustada, printTitle, showGrossProfitPct, onPrintFooterTarget }: {
  data: DreVwRow; prevData: DreVwRow[]; year: number; month: number; ajustada?: boolean; printTitle?: string; showGrossProfitPct?: boolean;
  onPrintFooterTarget?: (element: HTMLDivElement | null) => void;
}) {
  const deptList = DEPTS.map(d => data[d.key]);
  const prevPeriods = getYtdPeriods(year, month);
  const adjustmentsPage = DEPTS.length + 2;
  const totalPages = adjustmentsPage + (onPrintFooterTarget ? 1 : 0);

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', colorScheme: 'only light' as any }}>
      <style>{`
        #print-root, #print-root * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
          forced-color-adjust: none !important;
          color-scheme: light !important;
        }
        .vw-header   { background-color: ${VW_COLOR} !important; color: white !important; }
        .vw-row-total { background-color: ${VW_COLOR} !important; color: white !important; }
        .vw-cell-total { background-color: ${VW_COLOR_DRK} !important; color: white !important; }
      `}</style>

      {/* Página 1: Resumo */}
      <div className="print-page">
        {printTitle && <div style={{ fontSize: '10pt', fontWeight: 700, marginBottom: '4px' }}>{printTitle}</div>}
        <PrintResumoTable data={data} deptList={deptList} year={year} month={month} ajustada={ajustada} showGrossProfitPct={showGrossProfitPct} />
        <PrintFooter label="Resumo Geral" page={1} total={totalPages} />
      </div>

      {/* Páginas 2…N: Departamentos */}
      {DEPTS.map((d, i) => (
        <div key={d.key} className="print-page">
          {printTitle && <div style={{ fontSize: '10pt', fontWeight: 700, marginBottom: '4px' }}>{printTitle}</div>}
          <PrintDeptTable
            deptLabel={d.label}
            deptKey={d.key}
            dept={data[d.key]}
            prevDepts={prevData.map(row => row[d.key])}
            prevPeriods={prevPeriods}
            year={year}
            month={month}
            ajustada={ajustada}
            showGrossProfitPct={showGrossProfitPct}
          />
          <PrintFooter label={d.label} page={i + 2} total={totalPages} />
        </div>
      ))}

      {/* Última página: Ajustes */}
      <div className="print-page">
        {printTitle && <div style={{ fontSize: '10pt', fontWeight: 700, marginBottom: '4px' }}>{printTitle}</div>}
        <PrintAjustesTable data={data} year={year} month={month} />
        <PrintFooter label="Ajustes" page={adjustmentsPage} total={totalPages} />
      </div>
      {onPrintFooterTarget && (
        <div className="print-page">
          {printTitle && <div style={{ fontSize: '10pt', fontWeight: 700, marginBottom: '4px' }}>{printTitle}</div>}
          <PrintHeader title="Ponto de Equilíbrio" subtitle={month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} />
          <div ref={onPrintFooterTarget} />
          <PrintFooter label="Ponto de Equilíbrio" page={totalPages} total={totalPages} />
        </div>
      )}
    </div>
  );
}

function PrintHeader({ title, subtitle, ajustada }: { title: string; subtitle: string; ajustada?: boolean }) {
  return (
    <div className="vw-header" style={{ backgroundImage: `linear-gradient(to bottom, ${VW_COLOR} 0%, ${VW_COLOR} 100%)`, backgroundColor: VW_COLOR, color: 'white', padding: '6px 12px', marginBottom: '0' } as React.CSSProperties}>
      <div style={{ fontWeight: 700, fontSize: '10pt' }}>{title}{ajustada && <PrintAjustadaBadge />}</div>
      <div style={{ fontSize: '7.5pt', opacity: 0.8 }}>{subtitle}</div>
    </div>
  );
}

function PrintFooter({ label, page, total }: { label: string; page: number; total: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '7pt', color: '#64748b' }}>
      <span>{label}</span>
      <span>Página {page} de {total}</span>
    </div>
  );
}

function PrintResumoTable({ data, deptList, year, month, ajustada, showGrossProfitPct }: { data: DreVwRow; deptList: DreVwDept[]; year: number; month: number; ajustada?: boolean; showGrossProfitPct?: boolean }) {
  const NCOLS = DEPTS.length + 2;
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
      <PrintHeader title="VW NORTE" subtitle={`${month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Demonstrativo de Resultados`} ajustada={ajustada} />
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt' }}>
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0', borderBottom: `2px solid ${VW_COLOR}` }}>
            <th style={{ textAlign: 'left', padding: '4px 6px', fontWeight: 700, color: '#111', width: '18%' }}>Descrição</th>
            {DEPTS.map(d => (
              <th key={d.key} style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111', width: '11%' }}>{d.label}</th>
            ))}
            <th style={{ textAlign: 'center', padding: '4px 6px', fontWeight: 700, color: '#111', backgroundColor: '#cbd5e1', width: '11%' }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {getDreLines(showGrossProfitPct).map((line, idx) => {
            if (line.separator) return <tr key={idx}><td colSpan={NCOLS} style={{ height: '2px', backgroundColor: '#f1f5f9' }} /></tr>;
            if (line.isPct) {
              const _rT = DEPTS.reduce((s, d) => d.key === 'adm' ? s : s + parseVal(data[d.key].receitaOperacionalLiquida), 0);
              const _vT = DEPTS.reduce((s, d) => d.key === 'adm' ? s : s + parseVal(data[d.key][line.field]), 0);
              return (
                <tr key={idx} style={{ backgroundColor: '#f8fafc', color: '#64748b', borderBottom: '1px solid #f1f5f9', fontStyle: 'italic' }}>
                  <td style={{ padding: '2px 14px', fontSize: '6.5pt' }}>{line.label}</td>
                  {DEPTS.map(d => <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontSize: '6.5pt' }}>{line.isGrossProfitPct && d.key === 'adm' ? '—' : pctStr(parseVal(data[d.key][line.field]), parseVal(data[d.key].receitaOperacionalLiquida))}</td>)}
                  <td style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#374151', fontSize: '6.5pt' }}>{pctStr(_vT, _rT)}</td>
                </tr>
              );
            }
            const isQuant = line.field === 'quant' && idx === 0;
            const rowStyle: React.CSSProperties = line.isTotal
              ? { backgroundImage: `linear-gradient(to bottom, ${VW_COLOR} 0%, ${VW_COLOR} 100%)`, backgroundColor: VW_COLOR, color: 'white', borderBottom: '1px solid #f1f5f9' }
              : { backgroundColor: line.isSubtotal ? '#f1f5f9' : 'transparent', color: '#111', borderBottom: '1px solid #f1f5f9' };
            return (
              <tr key={idx} className={line.isTotal ? 'vw-row-total' : ''} style={rowStyle}>
                <td style={{ padding: `2px ${line.indent ? '14px' : '6px'}`, fontWeight: line.isTotal || line.isSubtotal ? 700 : 400 }}>{line.label}</td>
                {DEPTS.map(d => {
                  const isAdmROL = d.key === 'adm' && line.field === 'receitaOperacionalLiquida';
                  const val = data[d.key][line.field];
                  const display = isAdmROL
                    ? '0,00'
                    : isQuant
                      ? ((parseInt(String(val)) || 0) > 0 ? String(parseInt(String(val))) : '—')
                      : (parseVal(val) !== 0 ? formatDreAmount(parseVal(val)) : '—');
                  return <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontWeight: (line.isTotal || line.field === 'lucroPrejOperacionalBruto') ? 700 : 400 }}>{display}</td>;
                })}
                <td className={line.isTotal ? 'vw-cell-total' : ''}
                  style={line.isTotal
                    ? { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: `linear-gradient(to bottom, ${VW_COLOR_DRK} 0%, ${VW_COLOR_DRK} 100%)`, backgroundColor: VW_COLOR_DRK, color: 'white' }
                    : { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#111' }
                  }
                >
                  {isQuant
                    ? (() => { const t = deptList.reduce((s, dep) => s + (parseInt(dep.quant) || 0), 0); return t > 0 ? t.toString() : '—'; })()
                    : (() => {
                        const s = DEPTS.reduce((acc, d) => {
                          if (d.key === 'adm' && line.field === 'receitaOperacionalLiquida') return acc;
                          return acc + parseVal(data[d.key][line.field]);
                        }, 0);
                        return s !== 0 ? formatDreAmount(s) : '—';
                      })()
                  }
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PrintDeptTable({ deptLabel, deptKey, dept, prevDepts, prevPeriods, year, month, ajustada, showGrossProfitPct }: {
  deptLabel: string; deptKey: DeptKey;
  dept: DreVwDept; prevDepts: DreVwDept[];
  prevPeriods: { year: number; month: number }[];
  year: number; month: number;
  ajustada?: boolean;
  showGrossProfitPct?: boolean;
}) {
  const totalCols = 1 + prevPeriods.length + 1 + 1 + 1;
  const nMonths = prevPeriods.length + 1;
  const DESC_PCT = 16, VAR_PCT = 6, TOTAL_PCT = 12;
  const monthPct = (100 - DESC_PCT - VAR_PCT - TOTAL_PCT) / nMonths;
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
      <PrintHeader title={`VW NORTE — ${deptLabel}`} subtitle={`${month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Demonstrativo de Resultados`} ajustada={ajustada} />
      <table className="vw-print-dept" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt', tableLayout: 'fixed' }}>
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0', borderBottom: `2px solid ${VW_COLOR}` }}>
            <th style={{ textAlign: 'left', padding: '4px 6px', fontWeight: 700, color: '#111', width: `${DESC_PCT}%` }}>Descrição</th>
            {prevPeriods.map(p => (
              <th key={`${p.year}-${p.month}`} style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111', width: `${monthPct}%` }}>
                {MONTHS_SHORT[p.month - 1]}/{String(p.year).slice(-2)}
              </th>
            ))}
            <th style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111', width: `${monthPct}%` }}>{month === 0 ? `Ano ${year}` : `${MONTHS_SHORT[month - 1]}/${String(year).slice(-2)}`}</th>
            <th style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111', backgroundColor: '#cbd5e1', width: `${VAR_PCT}%` }}>Var. M/M</th>
            <th style={{ textAlign: 'center', padding: '4px 6px', fontWeight: 700, color: '#111', backgroundColor: '#cbd5e1', width: `${TOTAL_PCT}%` }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {getDreLines(showGrossProfitPct).map((line, idx) => {
            if (line.separator) return <tr key={idx}><td colSpan={totalCols} style={{ height: '2px', backgroundColor: '#f1f5f9' }} /></tr>;
            if (line.isPct) {
              const _isAdm = deptKey === 'adm';
              return (
                <tr key={idx} style={{ backgroundColor: '#f8fafc', color: '#64748b', borderBottom: '1px solid #f1f5f9', fontStyle: 'italic' }}>
                  <td style={{ padding: '2px 14px', fontSize: '6.5pt' }}>{line.label}</td>
                  {prevDepts.map((pd, pi) => <td key={pi} style={{ textAlign: 'center', padding: '2px 4px', fontSize: '6.5pt' }}>{_isAdm ? '—' : pctStr(parseVal(pd[line.field]), parseVal(pd.receitaOperacionalLiquida))}</td>)}
                  <td style={{ textAlign: 'center', padding: '2px 4px', fontSize: '6.5pt' }}>{_isAdm ? '—' : pctStr(parseVal(dept[line.field]), parseVal(dept.receitaOperacionalLiquida))}</td>
                  <td style={{ textAlign: 'center', padding: '2px 4px', borderLeft: '1px solid #e2e8f0', fontSize: '6.5pt' }}>—</td>
                  <td style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#374151', fontSize: '6.5pt' }}>—</td>
                </tr>
              );
            }
            const isQuant = line.field === 'quant' && idx === 0;
            const isAdmROL = deptKey === 'adm' && line.field === 'receitaOperacionalLiquida';
            const rowStyle: React.CSSProperties = line.isTotal
              ? { backgroundImage: `linear-gradient(to bottom, ${VW_COLOR} 0%, ${VW_COLOR} 100%)`, backgroundColor: VW_COLOR, color: 'white', borderBottom: '1px solid #f1f5f9' }
              : { backgroundColor: line.isSubtotal ? '#f1f5f9' : 'transparent', color: '#111', borderBottom: '1px solid #f1f5f9' };

            const prevDept = prevDepts[prevDepts.length - 1];
            let varMM = '';
            if (prevDept) {
              if (isQuant) {
                const cur = parseInt(String(dept[line.field])) || 0, prv = parseInt(String(prevDept[line.field])) || 0;
                if (prv !== 0) { const pct = ((cur - prv) / Math.abs(prv)) * 100; varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; }
              } else if (!isAdmROL) {
                const cur = parseVal(dept[line.field]), prv = parseVal(prevDept[line.field]);
                if (prv !== 0) { const pct = ((cur - prv) / Math.abs(prv)) * 100; varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; }
              }
            }

            const allDepts = [...prevDepts, dept];
            const totalStr = isQuant
              ? (() => { const t = allDepts.reduce((s, d) => s + (parseInt(String(d.quant)) || 0), 0); return t > 0 ? t.toString() : '—'; })()
              : isAdmROL ? '0,00'
              : (() => { const t = allDepts.reduce((s, d) => s + parseVal(d[line.field]), 0); return t !== 0 ? formatDreAmount(t) : '—'; })();

            const totalCellStyle: React.CSSProperties = line.isTotal
              ? { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: `linear-gradient(to bottom, ${VW_COLOR_DRK} 0%, ${VW_COLOR_DRK} 100%)`, backgroundColor: VW_COLOR_DRK, color: 'white' }
              : { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#111' };

            return (
              <tr key={idx} className={line.isTotal ? 'vw-row-total' : ''} style={rowStyle}>
                <td style={{ padding: `2px ${line.indent ? '14px' : '6px'}`, fontWeight: line.isTotal || line.isSubtotal ? 700 : 400 }}>{line.label}</td>
                {prevDepts.map((pd, pi) => {
                  const v = pd[line.field], num = isQuant ? (parseInt(String(v)) || 0) : parseVal(v);
                  const display = isAdmROL ? '0,00' : isQuant ? (num > 0 ? num.toString() : '—') : (num !== 0 ? formatDreAmount(num) : '—');
                  return <td key={pi} style={{ textAlign: 'center', padding: '2px 4px', color: line.isTotal ? 'white' : '#111', fontWeight: (line.isTotal || line.field === 'lucroPrejOperacionalBruto') ? 700 : 400 }}>{display}</td>;
                })}
                <td style={{ textAlign: 'center', padding: '2px 4px', fontWeight: (line.isTotal || line.field === 'lucroPrejOperacionalBruto') ? 700 : 400 }}>
                  {isAdmROL ? '0,00' : isQuant ? ((parseInt(String(dept[line.field])) || 0) > 0 ? String(parseInt(String(dept[line.field]))) : '—') : (parseVal(dept[line.field]) !== 0 ? formatDreAmount(parseVal(dept[line.field])) : '—')}
                </td>
                <td style={{ textAlign: 'center', padding: '2px 4px', borderLeft: '1px solid #e2e8f0', color: line.isTotal ? 'white' : '#111', fontSize: '6.5pt' }}>{varMM || '—'}</td>
                <td className={line.isTotal ? 'vw-cell-total' : ''} style={totalCellStyle}>{totalStr}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PrintAjustesTable({ data, year, month }: { data: DreVwRow; year: number; month: number }) {
  const deptList = DEPTS.map(d => data[d.key]);
  const totalLiquido = sumDepts(deptList, 'lucroLiquidoExercicio');
  const totalLiqNum = deptList.reduce((sum, dept) => sum + parseVal(dept.lucroLiquidoExercicio), 0);
  const rowTotals = data.ajustes.map(row => DEPTS.reduce((s, d) => s + parseVal(row.values[d.key]), 0));
  const totalAjustes = rowTotals.reduce((s, v) => s + v, 0);
  const totalAjustado = totalLiqNum + totalAjustes;

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
      <PrintHeader title="VW NORTE" subtitle={`${month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Ajustes`} />
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt' }}>
        <thead>
          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            <th style={{ textAlign: 'left', padding: '3px 6px', fontWeight: 600, color: '#111', width: '22%' }}>Descrição</th>
            {DEPTS.map(d => (
              <th key={d.key} style={{ textAlign: 'center', padding: '3px 4px', fontWeight: 600, color: '#111', width: '10%' }}>{d.label}</th>
            ))}
            <th style={{ textAlign: 'center', padding: '3px 6px', fontWeight: 700, color: '#111', backgroundColor: '#f1f5f9', width: '8%' }}>Total</th>
          </tr>
        </thead>
        <tbody>
          <tr className="vw-row-total" style={{ backgroundImage: `linear-gradient(to bottom, ${VW_COLOR} 0%, ${VW_COLOR} 100%)`, backgroundColor: VW_COLOR, color: 'white', borderBottom: `1px solid ${VW_COLOR_DRK}` }}>
            <td style={{ padding: '2px 6px', fontWeight: 700 }}>Lucro Líquido do Exercício</td>
            {DEPTS.map(d => {
              const raw = data[d.key].lucroLiquidoExercicio;
              const display = month === 0
                ? (parseVal(raw) !== 0 ? formatDreAmount(parseVal(raw)) : '—')
                : (raw ? fmtNum(raw) : '—');
              return <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontWeight: 700 }}>{display}</td>;
            })}
            <td className="vw-cell-total" style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: `linear-gradient(to bottom, ${VW_COLOR_DRK} 0%, ${VW_COLOR_DRK} 100%)`, backgroundColor: VW_COLOR_DRK }}>{month === 0 ? (totalLiqNum !== 0 ? formatDreAmount(totalLiqNum) : '—') : (totalLiquido ? fmtNum(totalLiquido) : '—')}</td>
          </tr>
          {data.ajustes.map((row, i) => {
            const rTotal = rowTotals[i];
            return (
              <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', color: '#111' }}>
                <td style={{ padding: '2px 14px' }}>{row.label || '—'}</td>
                {DEPTS.map(d => (
                  <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px' }}>{parseVal(row.values[d.key]) !== 0 ? formatDreAmount(parseVal(row.values[d.key])) : '—'}</td>
                ))}
                <td style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#111' }}>{rTotal !== 0 ? formatDreAmount(rTotal) : '—'}</td>
              </tr>
            );
          })}
          <tr className="vw-row-total" style={{ backgroundImage: `linear-gradient(to bottom, ${VW_COLOR} 0%, ${VW_COLOR} 100%)`, backgroundColor: VW_COLOR, color: 'white' }}>
            <td style={{ padding: '3px 6px', fontWeight: 700 }}>RESULTADO DO PERÍODO AJUSTADO</td>
            {DEPTS.map(d => {
              const liq = parseVal(data[d.key].lucroLiquidoExercicio);
              const adj = data.ajustes.reduce((s, r) => s + parseVal(r.values[d.key]), 0);
              return <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontWeight: 700 }}>{(liq + adj) !== 0 ? formatDreAmount(liq + adj) : '—'}</td>;
            })}
            <td className="vw-cell-total" style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: `linear-gradient(to bottom, ${VW_COLOR_DRK} 0%, ${VW_COLOR_DRK} 100%)`, backgroundColor: VW_COLOR_DRK }}>
              {totalAjustado !== 0 ? formatDreAmount(totalAjustado) : '—'}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
