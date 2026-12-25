import { Fragment, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight, Save, Loader2, RefreshCw, Trash2, Plus, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ScrollProgressBar } from './ScrollProgressBar';
import { printWithAutoFit } from './printAutoFit';
import {
  loadDreAudi,
  saveDreAudi,
  createEmptyDreAudiRow,
  migrateAjustes,
  DEFAULT_AJUSTE_ROWS,
  type DreAudiRow,
  type DreAudiDept,
  type AjusteRow,
} from './dreAudiStorage';
import { loadDREDataAsync } from '@/lib/dbStorage';
import type { Department } from '@/lib/dataStorage';
import { formatDreAmount } from './dreDisplayFormat';
import { loadCanonicalAudiRow } from './canonicalDreSource';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MONTHS = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro',
];

const MONTHS_SHORT = [
  'Jan','Fev','Mar','Abr','Mai','Jun',
  'Jul','Ago','Set','Out','Nov','Dez',
];
const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1);

function fmtNum(v: string): string {
  const n = parseFloat(v.replace(/\./g, '').replace(',', '.'));
  if (isNaN(n)) return v;
  return formatDreAmount(n);
}

function sumDepts(depts: DreAudiDept[], field: keyof DreAudiDept): string {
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

const DEPT_FIELDS: (keyof DreAudiDept)[] = [
  'quant','receitaOperacionalLiquida','custoOperacionalReceita',
  'lucroPrejOperacionalBruto','outrasReceitasOperacionais','outrasDespesasOperacionais',
  'margemContribuicao','despPessoal','despServTerceiros','despOcupacao','despFuncionamento',
  'despVendas','lucroPrejOperacionalLiquido','amortizacoesDepreciacoes',
  'outrasReceitasFinanceiras','despFinanceirasNaoOperacional','despesasNaoOperacionais',
  'outrasRendasNaoOperacionais','lucroPrejAntesImpostos','provisoesIrpjCs',
  'participacoes','lucroLiquidoExercicio',
];

// ─── Linhas da tabela ──────────────────────────────────────────────────────────

interface DreLineConfig {
  label: string;
  field: keyof DreAudiDept;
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
  { label: 'Volume de Vendas',                           field: 'quant',                         isBold: false },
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

const GROSS_PROFIT_PCT_LINE: DreLineConfig = {
  label: '% Lucro Bruto',
  field: 'lucroPrejOperacionalBruto',
  isPct: true,
  isGrossProfitPct: true,
};

function getDreLines(showGrossProfitPct = false): DreLineConfig[] {
  if (!showGrossProfitPct) return DRE_LINES;
  const grossProfitIndex = DRE_LINES.findIndex(
    line => line.field === 'lucroPrejOperacionalBruto' && !line.isPct,
  );
  return [
    ...DRE_LINES.slice(0, grossProfitIndex + 1),
    GROSS_PROFIT_PCT_LINE,
    ...DRE_LINES.slice(grossProfitIndex + 1),
  ];
}

// ─── Departamentos ─────────────────────────────────────────────────────────────

type DeptKey = 'novos' | 'usados' | 'pecas' | 'oficina' | 'funilaria' | 'adm';

export interface AudiDreAccountDetail {
  account: string;
  value: number;
}

export interface AudiDreRevendaOption {
  id: string;
  name: string;
}

export type AudiDreAccountDetailsLoader = (
  year: number,
  month: number,
  department: DeptKey,
  field: keyof DreAudiDept,
) => Promise<AudiDreAccountDetail[]>;

const DEPTS: { key: DeptKey; label: string; color: string }[] = [
  { key: 'novos',    label: 'Veículos Novos',      color: '#1d4ed8' },
  { key: 'usados',   label: 'Veículos Usados',     color: '#7c3aed' },
  { key: 'pecas',    label: 'Peças e Acessórios',  color: '#059669' },
  { key: 'oficina',  label: 'Oficina / Assist. Técnica', color: '#d97706' },
  { key: 'funilaria',label: 'Funilaria',            color: '#db2777' },
  { key: 'adm',      label: 'Administração',        color: '#64748b' },
];

export const ACCOUNT_BACKED_FIELDS = new Set<keyof DreAudiDept>([
  'receitaOperacionalLiquida',
  'custoOperacionalReceita',
  'outrasReceitasOperacionais',
  'outrasDespesasOperacionais',
  'despPessoal',
  'despServTerceiros',
  'despOcupacao',
  'despFuncionamento',
  'despVendas',
  'amortizacoesDepreciacoes',
  'outrasReceitasFinanceiras',
  'despFinanceirasNaoOperacional',
  'despesasNaoOperacionais',
  'outrasRendasNaoOperacionais',
  'provisoesIrpjCs',
  'participacoes',
]);

// Mapeamento DeptKey → Department do Dashboard Executivo
const DEPT_KEY_TO_DEPT: Record<DeptKey, Department> = {
  novos:     'novos',
  usados:    'usados',
  pecas:     'pecas',
  oficina:   'oficina',
  funilaria: 'funilaria',
  adm:       'administracao',
};

// Mapeamento descricao → campo DreAudiDept
const DESCRICAO_TO_FIELD: Record<string, keyof DreAudiDept> = {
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

function buildDeptFromDREData(dreData: any[] | null, monthIndex: number): DreAudiDept {
  const dept = createEmptyDreAudiRow(0, 0).novos;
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

// ─── Componente ──────────────────────────────────────────────────────────────

interface AudiDreTabProps {
  year: number;
  month: number;
  diasUteis: number;
  hideAjustes?: boolean;
  readOnly?: boolean;
  overlay?: (row: DreAudiRow, year: number, month: number) => Promise<DreAudiRow>;
  ajustada?: boolean;
  sourceRows?: (year: number) => Promise<(DreAudiRow | null)[]>;
  sourceRowsVersion?: number;
  dataSourceLabel?: string;
  accountDetails?: AudiDreAccountDetailsLoader;
  showGrossProfitPct?: boolean;
  summaryOnly?: boolean;
  revendas?: AudiDreRevendaOption[];
  excludedRevendas?: string[];
  onExcludedRevendaChange?: (revendaId: string, excluded: boolean) => void;
  onSaveExcludedRevendas?: () => void;
  hasUnsavedExcludedRevendas?: boolean;
  savingExcludedRevendas?: boolean;
  resumoFooter?: (printTarget: HTMLElement | null, onLoadingChange: (loading: boolean) => void) => ReactNode;
  printTitle?: string;
}

export function AudiDreTab({
  year,
  month,
  hideAjustes,
  readOnly,
  overlay,
  ajustada,
  sourceRows,
  sourceRowsVersion,
  dataSourceLabel,
  accountDetails,
  showGrossProfitPct,
  summaryOnly,
  revendas,
  excludedRevendas = [],
  onExcludedRevendaChange,
  onSaveExcludedRevendas,
  hasUnsavedExcludedRevendas = false,
  savingExcludedRevendas = false,
  resumoFooter,
  printTitle,
}: AudiDreTabProps) {
  const [data, setData]       = useState<DreAudiRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [dirty, setDirty]     = useState(false);
  const [activeSection, setActiveSection] = useState<'resumo' | DeptKey>('resumo');
  const [prevData, setPrevData] = useState<DreAudiRow[]>([]);
  const [annualView, setAnnualView] = useState<'anual' | 'mensal'>('anual');
  const [printFooterTarget, setPrintFooterTarget] = useState<HTMLElement | null>(null);
  const [printFooterLoading, setPrintFooterLoading] = useState(true);
  const [allMonthRows, setAllMonthRows] = useState<DreAudiRow[]>(
    Array.from({ length: 12 }, (_, i) => createEmptyDreAudiRow(0, i + 1))
  );
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // ── Load ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    setDirty(false);

    if (sourceRows) {
      const loadRows = sourceRows;
      let active = true;
      async function loadSourceRows() {
        try {
          const loadedRows = await loadRows(year);
          if (!active) return;
          const rowForMonth = (monthNumber: number) =>
            loadedRows[monthNumber - 1] ?? createEmptyDreAudiRow(year, monthNumber);
          const overlayForMonth = (monthNumber: number) => {
            const row = loadedRows[monthNumber - 1];
            return overlay && row
              ? overlay(row, year, monthNumber)
              : Promise.resolve(row ?? createEmptyDreAudiRow(year, monthNumber));
          };

          if (month === 0) {
            const rawMonthRows = Array.from({ length: 12 }, (_, index) => rowForMonth(index + 1));
            const monthRows = overlay
              ? await Promise.all(rawMonthRows.map((_, index) => overlayForMonth(index + 1)))
              : rawMonthRows;
            if (!active) return;
            setAllMonthRows(monthRows);
            const summed = createEmptyDreAudiRow(year, 0);
            for (const row of monthRows) {
              for (const department of DEPTS) {
                for (const field of DEPT_FIELDS) {
                  const total = parseVal(summed[department.key][field]) + parseVal(row[department.key][field]);
                  if (total !== 0) summed[department.key][field] = total.toString();
                }
              }
              for (const adjustment of row.ajustes) {
                const existing = summed.ajustes.find(item => item.id === adjustment.id);
                if (existing) {
                  for (const department of DEPTS) {
                    const total = parseVal(existing.values[department.key]) + parseVal(adjustment.values[department.key]);
                    if (total !== 0) existing.values[department.key] = total.toString();
                  }
                } else {
                  summed.ajustes.push({ ...adjustment, values: { ...adjustment.values } });
                }
              }
            }
            setData(summed);
            setPrevData([]);
          } else {
            const previousPeriods = getYtdPeriods(year, month);
            const currentRow = rowForMonth(month);
            const previousRows = previousPeriods.map(period => rowForMonth(period.month));
            if (overlay) {
              const [adjustedCurrent, adjustedPrevious] = await Promise.all([
                overlayForMonth(month),
                Promise.all(previousRows.map((_, index) => overlayForMonth(previousPeriods[index].month))),
              ]);
              if (!active) return;
              setData(adjustedCurrent);
              setPrevData(adjustedPrevious);
            } else {
              setData(currentRow);
              setPrevData(previousRows);
            }
          }
        } catch (error) {
          if (!active) return;
          console.error('Erro ao carregar a DRE do Ebitda Simulado da Audi:', error);
          toast.error('Erro ao carregar dados da Simulação do Gerencial.');
          setData(null);
          setPrevData([]);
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
      Promise.all([
        Promise.all(Array.from({ length: 12 }, async (_, i) => loadCanonicalAudiRow(year, i + 1, await loadDreAudi(year, i + 1)))),
        Promise.all(DEPTS.map(d =>
          loadDREDataAsync(yr, DEPT_KEY_TO_DEPT[d.key], 'audi')
            .then(dre => ({ deptKey: d.key as DeptKey, dre }))
        )),
      ]).then(async ([kvResults, dreResults]) => {
        const dreLk: Record<string, any[] | null> = {};
        for (const { deptKey, dre } of dreResults) dreLk[deptKey] = dre;
        function hasData(dept: DreAudiDept) { return Object.values(dept).some(v => v !== ''); }
        function buildMRow(m: number, kv: DreAudiRow | null): DreAudiRow {
          const row = createEmptyDreAudiRow(year, m);
          for (const d of DEPTS) {
            row[d.key] = (kv && hasData(kv[d.key])) ? kv[d.key] : buildDeptFromDREData(dreLk[d.key] ?? null, m - 1);
          }
          if (kv) row.ajustes = migrateAjustes(kv.ajustes);
          return row;
        }
        const rawMonthRows = kvResults.map((kv, i) => buildMRow(i + 1, kv ?? null));
        const monthRows = overlay
          ? await Promise.all(rawMonthRows.map((r, i) => overlay(r, year, i + 1)))
          : rawMonthRows;
        setAllMonthRows(monthRows);
        const summed = createEmptyDreAudiRow(year, 0);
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
      });
      return;
    }

    // ── MODO MENSAL ───────────────────────────────────────────────────────────
    const periods = getYtdPeriods(year, month);
    const allPeriods = [...periods, { year, month }];
    const uniqueYears = [...new Set(allPeriods.map(p => p.year))] as Array<2024 | 2025 | 2026 | 2027 | 2028 | 2029>;

    // Busca DRE do Dashboard Executivo para cada dept × ano (em paralelo)
    const deptDrePromises = DEPTS.flatMap(d =>
      uniqueYears.map(y =>
        loadDREDataAsync(y, DEPT_KEY_TO_DEPT[d.key], 'audi')
          .then(dre => ({ deptKey: d.key as DeptKey, year: y, dre }))
      )
    );

    // Busca ajustes do KV (Resumo DRE)
    const ajustesPromises = [
      loadDreAudi(year, month).then(kv => loadCanonicalAudiRow(year, month, kv)),
      ...periods.map(p => loadDreAudi(p.year, p.month).then(kv => loadCanonicalAudiRow(p.year, p.month, kv))),
    ];

    Promise.all([
      Promise.all(ajustesPromises),
      Promise.all(deptDrePromises),
    ]).then(async ([ajustesResults, dreResults]) => {
      const [currentAjustes, ...prevAjustesArr] = ajustesResults;

      // Monta lookup: deptKey → year → DREData
      const dreLookup: Record<string, Record<number, any[] | null>> = {};
      for (const { deptKey, year: y, dre } of dreResults) {
        dreLookup[deptKey] ??= {};
        dreLookup[deptKey][y] = dre;
      }

      // Verifica se um DreAudiDept tem algum valor preenchido pelo usuário
      function hasDeptData(dept: DreAudiDept): boolean {
        return Object.values(dept).some(v => v !== '');
      }

      function buildRow(y: number, m: number, kvRow: DreAudiRow | null): DreAudiRow {
        const row = createEmptyDreAudiRow(y, m);
        for (const d of DEPTS) {
          if (kvRow && hasDeptData(kvRow[d.key])) {
            // Usuário já editou/salvou — usa dados do KV
            row[d.key] = kvRow[d.key];
          } else {
            // Pré-preenche do Dashboard Executivo como sugestão
            row[d.key] = buildDeptFromDREData(dreLookup[d.key]?.[y] ?? null, m - 1);
          }
        }
        if (kvRow) {
          row.ajustes = migrateAjustes(kvRow.ajustes);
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
      setLoading(false);
    });
  }, [year, month, overlay, sourceRows, sourceRowsVersion]);

  // ── Save ─────────────────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!data) return;
    setSaving(true);
    const ok = await saveDreAudi(data);
    setSaving(false);
    if (ok) {
      setDirty(false);
      toast.success('Dados salvos com sucesso!');
    } else {
      toast.error('Erro ao salvar. Tente novamente.');
    }
  }, [data]);

  // ── Edição de célula de departamento ────────────────────────────────────────────
  const handleCellChange = useCallback(
    (dept: DeptKey, field: keyof DreAudiDept, value: string) => {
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
    const newRow: AjusteRow = {
      id: `custom_${Date.now()}`,
      label: '',
      values: { novos: '', usados: '', pecas: '', oficina: '', funilaria: '', adm: '' },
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

  if (!data) return null;

  const deptList = DEPTS.map(d => data[d.key]);

  return (
    <div className="flex flex-col gap-0 flex-1 min-h-0">
      <ScrollProgressBar scrollRef={scrollContainerRef} color="#bb0a30" />

      {/* ── Sub-navegação de seções ─────────────────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center gap-1 overflow-x-auto">
        <button
          onClick={() => setActiveSection('resumo')}
          className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
            activeSection === 'resumo'
              ? 'border-[#bb0a30] text-[#bb0a30]'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Resumo Geral
        </button>
        {!summaryOnly && DEPTS.map(d => (
          <button
            key={d.key}
            onClick={() => setActiveSection(d.key)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeSection === d.key
                ? 'border-[#bb0a30] text-[#bb0a30]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {d.label}
          </button>
        ))}
        {!hideAjustes && (
          <button
            onClick={() => setActiveSection('ajustes' as any)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              (activeSection as string) === 'ajustes'
                ? 'border-[#bb0a30] text-[#bb0a30]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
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
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors my-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200 mr-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Printer className="w-3.5 h-3.5" />
          {resumoFooter && printFooterLoading ? 'Calculando P.E....' : 'Imprimir PDF'}
        </button>

        {/* Botão Salvar (apenas ajustes) */}
        {!readOnly && (
        <button
          disabled={!dirty || saving}
          onClick={handleSave}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors my-1.5 ${
            dirty
              ? 'bg-[#bb0a30] text-black hover:bg-[#990826]'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
          }`}
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
        )}
      </div>

      {onExcludedRevendaChange && (
        <fieldset
          disabled={savingExcludedRevendas}
          className="border-b border-slate-200 bg-slate-50 px-6 py-3"
        >
          <legend className="text-xs font-semibold text-slate-700">
            Desconsiderar revendas
          </legend>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {revendas && revendas.length > 0
              ? revendas.map(revenda => (
                  <label key={revenda.id} className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={excludedRevendas.includes(revenda.id)}
                      onChange={event => onExcludedRevendaChange(revenda.id, event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                    />
                    <span>{revenda.id} — {revenda.name}</span>
                  </label>
                ))
              : <span className="text-xs text-slate-500">Nenhuma revenda Audi classificada na Simulação.</span>}
            {savingExcludedRevendas && <span role="status" className="text-xs text-slate-500">Salvando...</span>}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              A seleção vale para todos os períodos. O volume e os ajustes manuais permanecem como cadastrados.
            </p>
            {onSaveExcludedRevendas && (
              <button
                type="button"
                disabled={!hasUnsavedExcludedRevendas || savingExcludedRevendas}
                onClick={onSaveExcludedRevendas}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  hasUnsavedExcludedRevendas
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                {savingExcludedRevendas
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <Save className="h-3.5 w-3.5" />}
                {savingExcludedRevendas ? 'Salvando...' : 'Salvar exclusões'}
              </button>
            )}
          </div>
        </fieldset>
      )}

      {/* ── Conteúdo ────────────────────────────────────────────────────── */}
      <div ref={scrollContainerRef} className="flex-1 overflow-auto p-6 min-h-0">

        {/* RESUMO GERAL */}
        {activeSection === 'resumo' && month !== 0 && (
          <>
            <ResumoTable data={data} deptList={deptList} year={year} month={month} ajustada={ajustada} accountDetails={accountDetails} showGrossProfitPct={showGrossProfitPct} />
          </>
        )}
        {activeSection === 'resumo' && month === 0 && (
          <div className="flex flex-col gap-4">
            <div className="flex gap-2">
              <button
                onClick={() => setAnnualView('anual')}
                className="px-4 py-2 rounded-lg text-xs font-semibold transition-colors"
                style={annualView === 'anual' ? { backgroundColor: '#bb0a30', color: 'white' } : { backgroundColor: '#f1f5f9', color: '#64748b' }}
              >Resultado Anual</button>
              <button
                onClick={() => setAnnualView('mensal')}
                className="px-4 py-2 rounded-lg text-xs font-semibold transition-colors"
                style={annualView === 'mensal' ? { backgroundColor: '#bb0a30', color: 'white' } : { backgroundColor: '#f1f5f9', color: '#64748b' }}
              >Evolução Mensal</button>
            </div>
            {annualView === 'anual' && (
              <>
                <ResumoTable data={data} deptList={deptList} year={year} month={0} ajustada={ajustada} accountDetails={accountDetails} showGrossProfitPct={showGrossProfitPct} />
              </>
            )}
            {annualView === 'mensal' && <AudiEvolucaoMensalTable allMonthRows={allMonthRows} year={year} ajustada={ajustada} showGrossProfitPct={showGrossProfitPct} />}
          </div>
        )}

        {resumoFooter && (
          <div hidden={activeSection !== 'resumo' || (month === 0 && annualView !== 'anual')}>
            {resumoFooter(printFooterTarget, setPrintFooterLoading)}
          </div>
        )}

        {/* DETALHE POR DEPARTAMENTO */}
        {DEPTS.map(d =>
          activeSection === d.key ? (
            month === 0
            ? <AudiDeptEvolucaoTable key={d.key} deptKey={d.key} deptLabel={d.label} allMonthRows={allMonthRows} year={year} ajustada={ajustada} showGrossProfitPct={showGrossProfitPct} accountDetails={accountDetails} />
            : <DeptTable key={d.key} deptKey={d.key} deptLabel={d.label} deptColor={d.color} dept={data[d.key]} prevDepts={prevData.map(row => row[d.key])} prevPeriods={getYtdPeriods(year, month)} year={year} month={month} onChange={(field, value) => handleCellChange(d.key, field, value)} readOnly={readOnly} ajustada={ajustada} showGrossProfitPct={showGrossProfitPct} accountDetails={accountDetails} />
          ) : null
        )}

        {/* AJUSTES */}
        {!hideAjustes && (activeSection as string) === 'ajustes' && (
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

      {/* ── Portal de Impressão ─────────────────────────────────────────── */}
      {typeof document !== 'undefined' && document.getElementById('print-root') &&
        createPortal(
          <PrintableReport
            data={data}
            prevData={prevData}
            year={year}
            month={month}
            ajustada={ajustada}
            showGrossProfitPct={showGrossProfitPct}
            printTitle={printTitle}
            onPrintFooterTarget={resumoFooter ? setPrintFooterTarget : undefined}
          />,
          document.getElementById('print-root')!
        )
      }
    </div>
  );
}

// ─── Tabela Resumo Geral ───────────────────────────────────────────────────────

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

function ResumoTable({
  data,
  deptList,
  year,
  month,
  ajustada,
  accountDetails,
  showGrossProfitPct,
}: {
  data: DreAudiRow;
  deptList: DreAudiDept[];
  year: number;
  month: number;
  ajustada?: boolean;
  accountDetails?: AudiDreAccountDetailsLoader;
  showGrossProfitPct?: boolean;
}) {
  const [expandedField, setExpandedField] = useState<keyof DreAudiDept | null>(null);
  const [detailsByDept, setDetailsByDept] = useState<Record<DeptKey, AudiDreAccountDetail[]>>({
    novos: [],
    usados: [],
    pecas: [],
    oficina: [],
    funilaria: [],
    adm: [],
  });
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState(false);
  const detailsRequest = useRef(0);

  useEffect(() => {
    detailsRequest.current += 1;
    setExpandedField(null);
    setDetailsByDept({ novos: [], usados: [], pecas: [], oficina: [], funilaria: [], adm: [] });
    setDetailsLoading(false);
    setDetailsError(false);
  }, [year, month, accountDetails]);

  async function toggleDetails(field: keyof DreAudiDept) {
    if (expandedField === field) {
      detailsRequest.current += 1;
      setExpandedField(null);
      setDetailsLoading(false);
      return;
    }

    if (!accountDetails) return;
    const requestId = ++detailsRequest.current;
    setExpandedField(field);
    setDetailsLoading(true);
    setDetailsError(false);
    try {
      const results = await Promise.all(
        DEPTS.map(async department => ({
          department: department.key,
          details: await accountDetails(year, month, department.key, field),
        })),
      );
      if (requestId !== detailsRequest.current) return;
      const nextDetails: Record<DeptKey, AudiDreAccountDetail[]> = {
        novos: [],
        usados: [],
        pecas: [],
        oficina: [],
        funilaria: [],
        adm: [],
      };
      for (const result of results) nextDetails[result.department] = result.details;
      setDetailsByDept(nextDetails);
    } catch (error) {
      console.error('Erro ao carregar contas do detalhamento da DRE:', error);
      if (requestId === detailsRequest.current) {
        setDetailsError(true);
        toast.error('Não foi possível carregar o detalhamento das contas.');
      }
    } finally {
      if (requestId === detailsRequest.current) setDetailsLoading(false);
    }
  }

  function renderDetails(details: AudiDreAccountDetail[]) {
    if (detailsLoading) return <span className="text-slate-500">Carregando contas...</span>;
    if (detailsError) return <span className="text-rose-700">Falha ao carregar.</span>;
    if (details.length === 0) return <span className="text-slate-500">Sem contas associadas.</span>;
    return (
      <div className="max-h-44 min-w-[9rem] space-y-1 overflow-y-auto">
        {details.map((detail, index) => (
          <div key={`${detail.account}-${index}`} className="flex items-start justify-between gap-2 text-left">
            <span className="break-all text-slate-700">{detail.account}</span>
            <span className="shrink-0 font-medium text-slate-800">{formatDreAmount(detail.value)}</span>
          </div>
        ))}
      </div>
    );
  }

  const totalDetails = new Map<string, number>();
  for (const department of DEPTS) {
    for (const detail of detailsByDept[department.key]) {
      totalDetails.set(detail.account, (totalDetails.get(detail.account) ?? 0) + detail.value);
    }
  }
  const mergedDetails = [...totalDetails].map(([account, value]) => ({ account, value }));

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Cabeçalho */}
      <div className="bg-[#bb0a30] text-black px-6 py-3">
        <h2 className="font-bold text-base">AUDI LAPA/PINHEIROS{ajustada && <AjustadaBadge />}</h2>
        <p className="text-xs mt-0.5">{month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Demonstrativo de Resultados</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200 border-b-2 border-[#bb0a30]">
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
                return <tr key={idx}><td colSpan={8} className="h-px bg-slate-100" /></tr>;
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
              const canExpand = !!accountDetails
                && ACCOUNT_BACKED_FIELDS.has(line.field)
                && !line.isTotal
                && !line.isSubtotal
                && !line.isPct;
              const rowClass = line.isTotal
                ? 'text-black font-bold'
                : line.isSubtotal
                ? 'bg-slate-100 font-semibold text-black'
                : 'hover:bg-slate-50 text-black';

              return (
                <Fragment key={idx}>
                  <tr className={`border-b border-slate-100 ${rowClass}`} style={line.isTotal ? {backgroundColor:'#bb0a30'} : undefined}>
                    <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>
                      <div className="flex items-center gap-1">
                        {canExpand && (
                          <button
                            type="button"
                            onClick={() => void toggleDetails(line.field)}
                            aria-expanded={expandedField === line.field}
                            aria-label={`${expandedField === line.field ? 'Recolher' : 'Expandir'} contas de ${line.label}`}
                            className="rounded p-0.5 text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-400"
                          >
                            {expandedField === line.field
                              ? <ChevronDown size={14} aria-hidden="true" />
                              : <ChevronRight size={14} aria-hidden="true" />}
                          </button>
                        )}
                        <span>{line.label}</span>
                      </div>
                    </td>
                    {DEPTS.map((d) => {
                      const isAdmROL = d.key === 'adm' && line.field === 'receitaOperacionalLiquida';
                      const val = data[d.key][line.field];
                      const display = isAdmROL
                        ? '0,00'
                        : isQuant
                        ? ((parseInt(String(val)) || 0) > 0 ? String(parseInt(String(val))) : '—')
                        : (parseVal(val) !== 0 ? formatDreAmount(parseVal(val)) : '—');
                      return (
                        <td key={d.key} className="px-3 py-1.5 text-center">
                          {display}
                        </td>
                      );
                    })}
                    <td className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? 'text-black' : 'bg-slate-50 text-black'}`} style={line.isTotal ? {backgroundColor:'#9a0827'} : undefined}>
                      {isQuant
                        ? (() => {
                            const t = deptList.reduce((s, dep) => s + (parseInt(dep.quant) || 0), 0);
                            return t > 0 ? t.toString() : '—';
                          })()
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
                      <td className="px-4 py-2 align-top text-left font-semibold text-slate-600">
                        Contas que compõem a linha
                      </td>
                      {DEPTS.map(department => (
                        <td key={department.key} className="px-3 py-2 align-top text-center">
                          {renderDetails(detailsByDept[department.key])}
                        </td>
                      ))}
                      <td className="bg-slate-100 px-3 py-2 align-top text-center">
                        {renderDetails(mergedDetails)}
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

// ─── Tabela por Departamento ───────────────────────────────────────────────────

function DeptTable({
  deptKey,
  deptLabel,
  deptColor,
  dept,
  prevDepts,
  prevPeriods,
  year,
  month,
  onChange,
  readOnly,
  ajustada,
  showGrossProfitPct,
  accountDetails,
}: {
  deptKey: DeptKey;
  deptLabel: string;
  deptColor: string;
  dept: DreAudiDept;
  prevDepts: DreAudiDept[];
  prevPeriods: { year: number; month: number }[];
  year: number;
  month: number;
  onChange: (field: keyof DreAudiDept, value: string) => void;
  readOnly?: boolean;
  ajustada?: boolean;
  showGrossProfitPct?: boolean;
  accountDetails?: AudiDreAccountDetailsLoader;
}) {
  const totalCols = 1 + prevPeriods.length + 1 + 1 + 1; // desc + prev + atual + total + %H
  const [expandedField, setExpandedField] = useState<keyof DreAudiDept | null>(null);
  const detailMonths = [...prevPeriods.map(period => period.month), month];

  useEffect(() => {
    setExpandedField(null);
  }, [year, month, deptKey]);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="px-6 py-3 text-black font-bold flex items-center gap-3 bg-[#bb0a30]">
        <span className="text-base">Audi Lapa/Pinheiros — {deptLabel}</span>
        <span className="text-xs opacity-75 font-normal">{MONTHS[month - 1]}/{year}</span>
        {ajustada && <AjustadaBadge />}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200 border-b-2 border-[#bb0a30]">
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
                    <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">{pctStr(_val, _rol)}</td>
                  </tr>
                );
              }
              const isQuant = line.field === 'quant' && idx === 0;
              const isAdmROL = deptKey === 'adm' && line.field === 'receitaOperacionalLiquida';
              const canExpand = !!accountDetails
                && ACCOUNT_BACKED_FIELDS.has(line.field)
                && !line.isTotal
                && !line.isSubtotal
                && !line.isPct;
              const rowClass = line.isTotal
                ? 'text-black font-bold'
                : line.isSubtotal
                ? 'bg-slate-100 font-semibold text-black'
                : 'hover:bg-slate-50 text-black';

              // Var. M/M: mês atual vs mês imediatamente anterior (prevDepts[2])
              const prevDept = prevDepts[prevDepts.length - 1];
              let varMM = '';
              if (prevDept) {
                if (isQuant) {
                  const cur = parseInt(String(dept[line.field])) || 0;
                  const prv = parseInt(String(prevDept[line.field])) || 0;
                  if (prv !== 0) {
                    const pct = ((cur - prv) / Math.abs(prv)) * 100;
                    varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
                  }
                } else if (!isAdmROL) {
                  const cur = parseVal(dept[line.field]);
                  const prv = parseVal(prevDept[line.field]);
                  if (prv !== 0) {
                    const pct = ((cur - prv) / Math.abs(prv)) * 100;
                    varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
                  }
                }
              }

              // Total = soma apenas dos meses do ano vigente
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
                  <tr className={`border-b border-slate-100 ${rowClass}`} style={line.isTotal ? {backgroundColor:'#bb0a30'} : undefined}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>
                    <div className="flex items-center gap-1">
                      {canExpand && (
                        <button
                          type="button"
                          onClick={() => setExpandedField(current => current === line.field ? null : line.field)}
                          aria-expanded={expandedField === line.field}
                          aria-label={`${expandedField === line.field ? 'Recolher' : 'Expandir'} contas de ${line.label}`}
                          className="rounded p-0.5 text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-400"
                        >
                          {expandedField === line.field
                            ? <ChevronDown size={14} aria-hidden="true" />
                            : <ChevronRight size={14} aria-hidden="true" />}
                        </button>
                      )}
                      <span>{line.label}</span>
                    </div>
                  </td>
                  {prevDepts.map((pd, pi) => {
                    const v = pd[line.field];
                    const num = isQuant ? (parseInt(String(v)) || 0) : parseVal(v);
                    const display = isAdmROL
                      ? '0,00'
                      : isQuant
                      ? (num > 0 ? num.toString() : '—')
                      : (num !== 0 ? formatDreAmount(num) : '—');
                    return (
                      <td key={pi} className={`px-3 py-1.5 text-center ${line.isTotal ? 'text-black' : 'text-black'}`}>
                        {display}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 text-center">
                    {isAdmROL
                      ? <span className="block w-full text-center px-1 py-0.5 min-w-[5rem]">0,00</span>
                      : <EditableCell
                          value={dept[line.field]}
                          onChange={v => onChange(line.field, v)}
                          isTotal={line.isTotal}
                          isNegative={line.isNegative}
                          isQuant={isQuant}
                          readOnly={readOnly}
                        />
                    }
                  </td>
                  <td className={`px-2 py-1.5 text-center text-[0.68rem] border-l border-slate-200 text-black`}>
                    {varMM || '—'}
                  </td>
                  <td className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? 'text-black' : 'bg-slate-50 text-black'}`} style={line.isTotal ? {backgroundColor:'#9a0827'} : undefined}>
                    {totalStr}
                  </td>
                  </tr>
                  {canExpand && expandedField === line.field && accountDetails && (
                    <DepartmentAccountDetailsRows
                      year={year}
                      months={detailMonths}
                      department={deptKey}
                      field={line.field}
                      accountDetails={accountDetails}
                    />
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

export function DepartmentAccountDetailsRows<Department extends string>({
  year,
  months,
  department,
  field,
  accountDetails,
}: {
  year: number;
  months: number[];
  department: Department;
  field: keyof DreAudiDept;
  accountDetails: (year: number, month: number, department: Department, field: keyof DreAudiDept) => Promise<AudiDreAccountDetail[]>;
}) {
  const [accounts, setAccounts] = useState<Array<{ account: string; values: number[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const monthsKey = months.join(',');

  useEffect(() => {
    let active = true;
    const selectedMonths = monthsKey.split(',').map(Number);
    setAccounts([]);
    setLoading(true);
    setError(false);

    Promise.all(selectedMonths.map(selectedMonth =>
      accountDetails(year, selectedMonth, department, field)
    ))
      .then(monthDetails => {
        if (!active) return;
        const valuesByAccount = new Map<string, number[]>();
        monthDetails.forEach((details, monthIndex) => {
          for (const detail of details) {
            const values = valuesByAccount.get(detail.account) ?? Array(selectedMonths.length).fill(0);
            values[monthIndex] += detail.value;
            valuesByAccount.set(detail.account, values);
          }
        });
        setAccounts([...valuesByAccount]
          .map(([account, values]) => ({ account, values }))
          .sort((a, b) => a.account.localeCompare(b.account)));
      })
      .catch(cause => {
        if (!active) return;
        console.error('Erro ao carregar contas do departamento da DRE:', cause);
        setError(true);
        toast.error('Não foi possível carregar o detalhamento das contas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [year, monthsKey, department, field, accountDetails]);

  const colSpan = months.length + 3;
  if (loading || error || accounts.length === 0) {
    return (
      <tr className="border-b border-slate-200 bg-slate-50">
        <td colSpan={colSpan} role={error ? 'alert' : loading ? 'status' : undefined} className="px-4 py-2 pl-8 text-sm text-slate-500">
          {loading ? 'Carregando contas...' : error ? 'Falha ao carregar as contas.' : 'Sem contas associadas.'}
        </td>
      </tr>
    );
  }

  return (
    <>
      {accounts.map(({ account, values }) => {
        const previousValue = values[values.length - 2] ?? 0;
        const currentValue = values[values.length - 1] ?? 0;
        const variation = previousValue === 0
          ? '—'
          : `${((currentValue - previousValue) / Math.abs(previousValue) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'always' })}%`;
        const total = values.reduce((sum, value) => sum + value, 0);
        const displayAmount = (value: number) => value === 0 ? '0,00' : formatDreAmount(value);

        return (
          <tr key={account} className="border-b border-slate-200 bg-slate-50 text-slate-700">
            <td className="px-4 py-1.5 pl-8 text-left">{account}</td>
            {values.map((value, index) => (
              <td key={months[index]} className="px-3 py-1.5 text-center">{displayAmount(value)}</td>
            ))}
            <td className="px-2 py-1.5 text-center text-[0.68rem] border-l border-slate-200">{variation}</td>
            <td className="px-3 py-1.5 text-center font-medium bg-slate-100">{displayAmount(total)}</td>
          </tr>
        );
      })}
    </>
  );
}

// ─── Tabela de Ajustes ────────────────────────────────────────────────────────

function AjustesTable({
  ajustes,
  onChange,
  onLabelChange,
  onAdd,
  onDelete,
  data,
  year,
  month,
}: {
  ajustes: AjusteRow[];
  onChange: (rowId: string, dept: DeptKey, value: string) => void;
  onLabelChange: (rowId: string, label: string) => void;
  onAdd: () => void;
  onDelete: (rowId: string) => void;
  data: DreAudiRow;
  year: number;
  month: number;
}) {
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const prevLen = useRef(ajustes.length);

  // Ao adicionar nova linha com label vazio, inicia edição automaticamente
  useEffect(() => {
    if (ajustes.length > prevLen.current) {
      const last = ajustes[ajustes.length - 1];
      if (!last.label) {
        setEditingLabelId(last.id);
        setLabelDraft('');
      }
    }
    prevLen.current = ajustes.length;
  }, [ajustes]);

  function startEditLabel(row: AjusteRow) {
    setEditingLabelId(row.id);
    setLabelDraft(row.label);
  }

  function confirmLabel() {
    if (editingLabelId !== null) {
      onLabelChange(editingLabelId, labelDraft);
      setEditingLabelId(null);
    }
  }

  const deptList = DEPTS.map(d => data[d.key]);
  const totalLiquido = sumDepts(deptList, 'lucroLiquidoExercicio');
  const totalLiqNum = deptList.reduce((sum, dept) => sum + parseVal(dept.lucroLiquidoExercicio), 0);

  // Total de cada linha de ajuste
  const rowTotals = ajustes.map(row => ({
    id: row.id,
    total: DEPTS.reduce((s, d) => s + parseVal(row.values[d.key]), 0),
  }));
  const totalAjustes = rowTotals.reduce((s, r) => s + r.total, 0);
  const totalAjustado = totalLiqNum + totalAjustes;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-[#bb0a30] text-black px-6 py-3">
        <h2 className="font-bold text-base">AUDI LAPA/PINHEIROS</h2>
        <p className="text-xs mt-0.5">{month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Ajustes</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="w-7 px-1" />
              <th className="text-left px-4 py-2.5 font-semibold text-slate-600 w-52 min-w-[13rem]">Descrição</th>
              {DEPTS.map(d => (
                <th key={d.key} className="text-center px-3 py-2.5 font-semibold min-w-[8rem] text-[#bb0a30]">
                  {d.label}
                </th>
              ))}
              <th className="text-center px-3 py-2.5 font-bold text-slate-700 min-w-[8rem] bg-slate-100">Total</th>
            </tr>
          </thead>
          <tbody>
            {/* Lucro Líquido do Exercício (fixo, sem excluir) */}
            <tr className="border-b border-red-900 text-black font-bold" style={{backgroundColor:'#bb0a30'}}>
              <td className="w-7" />
              <td className="px-4 py-1.5">Lucro Líquido do Exercício</td>
              {DEPTS.map(d => {
                const raw = data[d.key].lucroLiquidoExercicio;
                const display = month === 0
                  ? (parseVal(raw) !== 0 ? formatDreAmount(parseVal(raw)) : '—')
                  : (raw ? fmtNum(raw) : '—');
                return (
                  <td key={d.key} className="px-3 py-1.5 text-center">
                    {display}
                  </td>
                );
              })}
              <td className="px-3 py-1.5 text-center" style={{backgroundColor:'#9a0827'}}>
                {month === 0
                  ? (totalLiqNum !== 0 ? formatDreAmount(totalLiqNum) : '—')
                  : (totalLiquido ? fmtNum(totalLiquido) : '—')}
              </td>
            </tr>

            {/* Linhas dinâmicas de ajuste */}
            {ajustes.map((row) => {
              const rowTotal = rowTotals.find(r => r.id === row.id)?.total ?? 0;
              return (
                <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50 text-slate-600 group">
                  {/* Botão excluir */}
                  <td className="w-7 px-1 text-center">
                    <button
                      onClick={() => onDelete(row.id)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-red-600 p-0.5 rounded"
                      title="Excluir linha"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </td>
                  {/* Descrição editável */}
                  <td className="px-4 py-1 pl-7">
                    {editingLabelId === row.id ? (
                      <input
                        autoFocus
                        className="w-full border border-[#bb0a30] rounded px-2 py-0.5 text-xs outline-none"
                        value={labelDraft}
                        onChange={e => setLabelDraft(e.target.value)}
                        onBlur={confirmLabel}
                        onKeyDown={e => { if (e.key === 'Enter') confirmLabel(); if (e.key === 'Escape') setEditingLabelId(null); }}
                        placeholder="Descrição da linha..."
                      />
                    ) : (
                      <span
                        className="cursor-text hover:text-slate-800 transition-colors"
                        title="Clique para editar descrição"
                        onClick={() => startEditLabel(row)}
                      >
                        {row.label || <span className="text-slate-300 italic">Clique para editar...</span>}
                      </span>
                    )}
                  </td>
                  {/* Valores por departamento */}
                  {DEPTS.map(d => (
                    <td key={d.key} className="px-2 py-1 text-center">
                      <EditableCell
                        value={row.values[d.key]}
                        onChange={v => onChange(row.id, d.key, v)}
                      />
                    </td>
                  ))}
                  {/* Total da linha */}
                  <td className="px-3 py-1.5 text-center bg-slate-50 text-slate-700 font-semibold">
                    {rowTotal !== 0 ? formatDreAmount(rowTotal) : '—'}
                  </td>
                </tr>
              );
            })}

            {/* Resultado Ajustado (calculado) */}
            <tr className="text-black font-bold" style={{backgroundColor:'#bb0a30'}}>
              <td className="w-7" />
              <td className="px-4 py-2">RESULTADO DO PERÍODO AJUSTADO</td>
              {DEPTS.map(d => {
                const liq = parseVal(data[d.key].lucroLiquidoExercicio);
                const adj = ajustes.reduce((s, r) => s + parseVal(r.values[d.key]), 0);
                const total = liq + adj;
                return (
                  <td key={d.key} className="px-3 py-2 text-center">
                    {total !== 0 ? formatDreAmount(total) : '—'}
                  </td>
                );
              })}
              <td className="px-3 py-2 text-center" style={{backgroundColor:'#9a0827'}}>
                {totalAjustado !== 0 ? formatDreAmount(totalAjustado) : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Botão Adicionar linha */}
      <div className="px-4 py-2 border-t border-slate-100">
        <button
          onClick={onAdd}
          className="flex items-center gap-1.5 text-xs text-[#bb0a30] hover:text-[#9a0827] font-medium transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Adicionar linha
        </button>
      </div>
    </div>
  );
}

// ─── Evolução Mensal (Anual) ─────────────────────────────────────────────────

function AudiEvolucaoMensalTable({
  allMonthRows,
  year,
  ajustada,
  showGrossProfitPct,
}: {
  allMonthRows: DreAudiRow[];
  year: number;
  ajustada?: boolean;
  showGrossProfitPct?: boolean;
}) {
  const monthlyTotals = allMonthRows.map(row =>
    Object.fromEntries(DEPT_FIELDS.map(f => [
      f, DEPTS.reduce((s, d) => s + parseVal(row[d.key][f]), 0)
    ])) as Record<keyof DreAudiDept, number>
  );
  const annualTotal = Object.fromEntries(DEPT_FIELDS.map(f => [
    f, monthlyTotals.reduce((s, mt) => s + (mt[f] ?? 0), 0)
  ])) as Record<keyof DreAudiDept, number>;
  const sumAcrossRevenueDepartments = (row: DreAudiRow, field: keyof DreAudiDept) =>
    DEPTS.reduce((sum, department) =>
      department.key === 'adm' ? sum : sum + parseVal(row[department.key][field]),
    0);
  const NCOLS = 14;
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-[#bb0a30] text-white px-6 py-3">
        <h2 className="font-bold text-base">AUDI LAPA/PINHEIROS{ajustada && <AjustadaBadge />}</h2>
        <p className="text-xs mt-0.5 opacity-80">Ano {year} — Evolução Mensal (todos os departamentos)</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200 border-b-2 border-[#bb0a30]">
              <th className="text-left px-4 py-3 font-bold text-slate-800 text-sm w-44 min-w-[11rem]">Descrição</th>
              {MONTHS.map((m, i) => <th key={i} className="text-center px-2 py-3 font-bold text-sm text-slate-800 min-w-[5.5rem]">{m.slice(0,3)}</th>)}
              <th className="text-center px-3 py-3 font-bold text-sm text-slate-800 min-w-[7rem] bg-slate-300">Total Acum.</th>
            </tr>
          </thead>
          <tbody>
            {getDreLines(showGrossProfitPct).map((line, idx) => {
              if (line.separator) return <tr key={idx}><td colSpan={NCOLS} className="h-px bg-slate-100" /></tr>;
              if (line.isPct && line.isGrossProfitPct) return (
                <tr key={idx} className="border-b border-slate-100 bg-slate-50/50 text-slate-500">
                  <td className="px-4 py-0.5 pl-7 text-[0.68rem] italic">{line.label}</td>
                  {allMonthRows.map((row, mi) => (
                    <td key={mi} className="px-2 py-0.5 text-center text-[0.68rem] italic">
                      {pctStr(
                        sumAcrossRevenueDepartments(row, 'lucroPrejOperacionalBruto'),
                        sumAcrossRevenueDepartments(row, 'receitaOperacionalLiquida'),
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">
                    {pctStr(
                      allMonthRows.reduce((sum, row) => sum + sumAcrossRevenueDepartments(row, 'lucroPrejOperacionalBruto'), 0),
                      allMonthRows.reduce((sum, row) => sum + sumAcrossRevenueDepartments(row, 'receitaOperacionalLiquida'), 0),
                    )}
                  </td>
                </tr>
              );
              if (line.isPct) return (
                <tr key={idx} className="border-b border-slate-100 bg-slate-50/50 text-slate-500">
                  <td className="px-4 py-0.5 pl-7 text-[0.68rem] italic">{line.label}</td>
                  {monthlyTotals.map((mt, mi) => <td key={mi} className="px-2 py-0.5 text-center text-[0.68rem] italic">{pctStr(mt[line.field] ?? 0, mt.receitaOperacionalLiquida ?? 0)}</td>)}
                  <td className="px-3 py-0.5 text-center bg-slate-50 text-[0.68rem] italic font-medium">{pctStr(annualTotal[line.field] ?? 0, annualTotal.receitaOperacionalLiquida ?? 0)}</td>
                </tr>
              );
              const isQuant = line.field === 'quant' && idx === 0;
              const rowClass = line.isTotal ? 'text-black font-bold' : line.isSubtotal ? 'bg-slate-100 font-semibold text-black' : 'hover:bg-slate-50 text-black';
              return (
                <tr key={idx} className={`border-b border-slate-100 ${rowClass}`} style={line.isTotal ? { backgroundColor: '#bb0a30', color: 'white' } : undefined}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>{line.label}</td>
                  {monthlyTotals.map((mt, mi) => {
                    const val = mt[line.field] ?? 0;
                    const display = isQuant ? (Math.round(val) > 0 ? Math.round(val).toString() : '—') : (val !== 0 ? formatDreAmount(val) : '—');
                    return <td key={mi} className="px-2 py-1.5 text-center">{display}</td>;
                  })}
                  <td className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? '' : 'bg-slate-50 text-black'}`} style={line.isTotal ? { backgroundColor: '#9a0827' } : undefined}>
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

function AudiDeptEvolucaoTable({ deptKey, deptLabel, allMonthRows, year, ajustada, showGrossProfitPct, accountDetails }: {
  deptKey: DeptKey; deptLabel: string; allMonthRows: DreAudiRow[]; year: number; ajustada?: boolean; showGrossProfitPct?: boolean; accountDetails?: AudiDreAccountDetailsLoader;
}) {
  const isAdm = deptKey === 'adm';
  const [expandedField, setExpandedField] = useState<keyof DreAudiDept | null>(null);
  const annualTotals = Object.fromEntries(DEPT_FIELDS.map(f => [
    f, allMonthRows.reduce((s, row) => s + parseVal(row[deptKey][f]), 0)
  ])) as Record<keyof DreAudiDept, number>;
  const NCOLS = 15;

  useEffect(() => {
    setExpandedField(null);
  }, [year, deptKey, allMonthRows, accountDetails]);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-[#bb0a30] text-white px-6 py-3">
        <h2 className="font-bold text-base">Audi Lapa/Pinheiros — {deptLabel}{ajustada && <AjustadaBadge />}</h2>
        <p className="text-xs mt-0.5 opacity-80">Ano {year} — Evolução Mensal</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-200 border-b-2 border-[#bb0a30]">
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
              const canExpand = !!accountDetails
                && ACCOUNT_BACKED_FIELDS.has(line.field)
                && !line.isTotal
                && !line.isSubtotal
                && !line.isPct;
              const rowClass = line.isTotal ? 'text-black font-bold' : line.isSubtotal ? 'bg-slate-100 font-semibold text-black' : 'hover:bg-slate-50 text-black';
              const lastVal = parseVal(allMonthRows[allMonthRows.length - 1]?.[deptKey]?.[line.field]);
              const prevVal = parseVal(allMonthRows[allMonthRows.length - 2]?.[deptKey]?.[line.field]);
              let varMM = '';
              if (prevVal !== 0 && !isAdmROL) { const pct = ((lastVal - prevVal) / Math.abs(prevVal)) * 100; varMM = (pct >= 0 ? '+' : '') + pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; }
              return (
                <Fragment key={idx}>
                  <tr className={`border-b border-slate-100 ${rowClass}`} style={line.isTotal ? { backgroundColor: '#bb0a30', color: 'white' } : undefined}>
                  <td className={`px-4 py-1.5 ${line.indent ? 'pl-7' : ''}`}>
                    <div className="flex items-center gap-1">
                      {canExpand && (
                        <button
                          type="button"
                          onClick={() => setExpandedField(current => current === line.field ? null : line.field)}
                          aria-expanded={expandedField === line.field}
                          aria-label={`${expandedField === line.field ? 'Recolher' : 'Expandir'} contas de ${line.label}`}
                          className="rounded p-0.5 text-slate-600 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-400"
                        >
                          {expandedField === line.field
                            ? <ChevronDown size={14} aria-hidden="true" />
                            : <ChevronRight size={14} aria-hidden="true" />}
                        </button>
                      )}
                      <span>{line.label}</span>
                    </div>
                  </td>
                  {allMonthRows.map((row, mi) => {
                    const v = isAdmROL ? 0 : isQuant ? (parseInt(String(row[deptKey][line.field])) || 0) : parseVal(row[deptKey][line.field]);
                    return <td key={mi} className="px-2 py-1.5 text-center">{isAdmROL ? '0,00' : isQuant ? (v > 0 ? v.toString() : '—') : (v !== 0 ? formatDreAmount(v) : '—')}</td>;
                  })}
                  <td className="px-2 py-1.5 text-center text-[0.68rem] border-l border-slate-200">{varMM || '—'}</td>
                  <td className={`px-3 py-1.5 text-center font-semibold ${line.isTotal ? '' : 'bg-slate-50 text-black'}`} style={line.isTotal ? { backgroundColor: '#9a0827' } : undefined}>
                    {(() => { const v = isAdmROL ? 0 : annualTotals[line.field] ?? 0; return isQuant ? (Math.round(v) > 0 ? Math.round(v).toString() : '—') : (v !== 0 ? formatDreAmount(v) : '—'); })()}
                  </td>
                  </tr>
                  {canExpand && expandedField === line.field && accountDetails && (
                    <DepartmentAccountDetailsRows
                      year={year}
                      months={MONTH_NUMBERS}
                      department={deptKey}
                      field={line.field}
                      accountDetails={accountDetails}
                    />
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

// ─── Célula Editável ──────────────────────────────────────────────────────────

// ─── Relatório Imprimível ─────────────────────────────────────────────────────

function PrintableReport({
  data,
  prevData,
  year,
  month,
  ajustada,
  showGrossProfitPct,
  printTitle,
  onPrintFooterTarget,
}: {
  data: DreAudiRow;
  prevData: DreAudiRow[];
  year: number;
  month: number;
  ajustada?: boolean;
  showGrossProfitPct?: boolean;
  printTitle?: string;
  onPrintFooterTarget?: (element: HTMLDivElement | null) => void;
}) {
  const deptList = DEPTS.map(d => data[d.key]);
  const prevPeriods = getYtdPeriods(year, month);
  const totalPages = onPrintFooterTarget ? 9 : 8;
  const reportTitle = printTitle && <div style={{ fontSize: '10pt', fontWeight: 700, marginBottom: '4px' }}>{printTitle}</div>;

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', colorScheme: 'only light' as any }}>
      {/* Injeta regras de cor diretamente no conteúdo imprimível */}
      <style>{`
        #print-root, #print-root * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
          forced-color-adjust: none !important;
          color-scheme: light !important;
        }
        .dre-header-red { background-color: #bb0a30 !important; color: black !important; }
        .dre-row-total   { background-color: #bb0a30 !important; color: black !important; }
        .dre-cell-total  { background-color: #9a0827 !important; color: black !important; }
      `}</style>

      {/* ── Página 1: Resumo Geral ── */}
      <div className="print-page">
        {reportTitle}
        <PrintResumoTable data={data} deptList={deptList} year={year} month={month} ajustada={ajustada} showGrossProfitPct={showGrossProfitPct} />
        <PrintFooter label="Resumo Geral" page={1} total={totalPages} />
      </div>

      {/* ── Páginas 2–7: Departamentos ── */}
      {DEPTS.map((d, i) => {
        const prevDepts = prevData.map(row => row[d.key]);
        return (
          <div key={d.key} className="print-page">
            {reportTitle}
            <PrintDeptTable
              deptLabel={d.label}
              deptKey={d.key}
              dept={data[d.key]}
              prevDepts={prevDepts}
              prevPeriods={prevPeriods}
              year={year}
              month={month}
              ajustada={ajustada}
              showGrossProfitPct={showGrossProfitPct}
            />
            <PrintFooter label={d.label} page={i + 2} total={totalPages} />
          </div>
        );
      })}

      {/* ── Página 8: Ajustes ── */}
      <div className="print-page">
        {reportTitle}
        <PrintAjustesTable data={data} year={year} month={month} />
        <PrintFooter label="Ajustes" page={8} total={totalPages} />
      </div>
      {onPrintFooterTarget && (
        <div className="print-page">
          {reportTitle}
          <PrintHeader title="Ponto de Equilíbrio" subtitle={month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} />
          <div ref={onPrintFooterTarget} />
          <PrintFooter label="Ponto de Equilíbrio" page={9} total={totalPages} />
        </div>
      )}
    </div>
  );
}

// ── Cabeçalho padrão de cada página ─────────────────────────────────────────
function PrintHeader({ title, subtitle, ajustada }: { title: string; subtitle: string; ajustada?: boolean }) {
  return (
    <div className="dre-header-red" style={{ backgroundImage: 'linear-gradient(to bottom, #bb0a30 0%, #bb0a30 100%)', backgroundColor: '#bb0a30', color: 'black', padding: '6px 12px', marginBottom: '0' } as React.CSSProperties}>
      <div style={{ fontWeight: 700, fontSize: '10pt' }}>{title}{ajustada && <PrintAjustadaBadge />}</div>
      <div style={{ fontSize: '7.5pt', opacity: 0.8 }}>{subtitle}</div>
    </div>
  );
}

// ── Rodapé com número de página ───────────────────────────────────────────────
function PrintFooter({ label, page, total }: { label: string; page: number; total: number }) {
  return (
    <div className="print-footer" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '7pt', color: '#64748b' }}>
      <span>{label}</span>
      <span>Página {page} de {total}</span>
    </div>
  );
}

// ── Tabela Resumo Geral (impressão) ──────────────────────────────────────────
function PrintResumoTable({ data, deptList, year, month, ajustada, showGrossProfitPct }: { data: DreAudiRow; deptList: DreAudiDept[]; year: number; month: number; ajustada?: boolean; showGrossProfitPct?: boolean }) {
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
      <PrintHeader title="AUDI LAPA/PINHEIROS" subtitle={`${month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Demonstrativo de Resultados`} ajustada={ajustada} />
      <table className="print-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt' }}>
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0', borderBottom: '2px solid #bb0a30' }}>
            <th style={{ textAlign: 'left', padding: '4px 6px', fontWeight: 700, color: '#111111', fontSize: '9pt', width: '18%' }}>Descrição</th>
            {DEPTS.map(d => (
              <th key={d.key} style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111111', fontSize: '9pt', width: '11%' }}>{d.label}</th>
            ))}
            <th style={{ textAlign: 'center', padding: '4px 6px', fontWeight: 700, color: '#111111', fontSize: '9pt', backgroundColor: '#cbd5e1', width: '10%' }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {getDreLines(showGrossProfitPct).map((line, idx) => {
            if (line.separator) return <tr key={idx}><td colSpan={8} style={{ height: '2px', backgroundColor: '#f1f5f9' }} /></tr>;
            if (line.isPct) {
              const _rT = DEPTS.reduce((s, d) => d.key === 'adm' ? s : s + parseVal(data[d.key].receitaOperacionalLiquida), 0);
              const _vT = DEPTS.reduce((s, d) => d.key === 'adm' ? s : s + parseVal(data[d.key][line.field]), 0);
              return (
                <tr key={idx} style={{ backgroundColor: '#f8fafc', color: '#64748b', borderBottom: '1px solid #f1f5f9', fontStyle: 'italic' }}>
                  <td style={{ padding: '2px 16px', fontSize: '6.5pt' }}>{line.label}</td>
                  {DEPTS.map(d => <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontSize: '6.5pt' }}>{line.isGrossProfitPct && d.key === 'adm' ? '—' : pctStr(parseVal(data[d.key][line.field]), parseVal(data[d.key].receitaOperacionalLiquida))}</td>)}
                  <td style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#374151', fontSize: '6.5pt' }}>{pctStr(_vT, _rT)}</td>
                </tr>
              );
            }
            const isQuant = line.field === 'quant' && idx === 0;
            const rowBg = line.isTotal ? '#bb0a30' : line.isSubtotal ? '#f1f5f9' : 'transparent';
            const rowColor = line.isTotal ? 'black' : '#111111';
            const totalVal = isQuant
              ? (() => { const t = deptList.reduce((s, dep) => s + (parseInt(dep.quant) || 0), 0); return t > 0 ? t.toString() : '—'; })()
              : (() => {
                  const s = DEPTS.reduce((acc, d) => {
                    if (d.key === 'adm' && line.field === 'receitaOperacionalLiquida') return acc;
                    return acc + parseVal(data[d.key][line.field]);
                  }, 0);
                  return s !== 0 ? formatDreAmount(s) : '—';
                })();
            const rowStyle: React.CSSProperties = line.isTotal
              ? { backgroundImage: 'linear-gradient(to bottom, #bb0a30 0%, #bb0a30 100%)', backgroundColor: '#bb0a30', color: 'black', borderBottom: '1px solid #f1f5f9' }
              : { backgroundColor: rowBg, color: rowColor, borderBottom: '1px solid #f1f5f9' };
            const totalCellStyle: React.CSSProperties = line.isTotal
              ? { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: 'linear-gradient(to bottom, #9a0827 0%, #9a0827 100%)', backgroundColor: '#9a0827', color: 'black' }
              : { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#111111' };
            return (
              <tr key={idx} className={line.isTotal ? 'dre-row-total' : ''} style={rowStyle}>
                <td style={{ padding: `2px ${line.indent ? '16px' : '6px'}`, fontWeight: line.isTotal || line.isSubtotal ? 700 : 400 }}>{line.label}</td>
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
                <td className={line.isTotal ? 'dre-cell-total' : ''} style={totalCellStyle}>{totalVal}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Tabela por Departamento (impressão) ──────────────────────────────────────
function PrintDeptTable({
  deptLabel, deptKey, dept, prevDepts, prevPeriods, year, month, ajustada, showGrossProfitPct,
}: {
  deptLabel: string;
  deptKey: DeptKey;
  dept: DreAudiDept;
  prevDepts: DreAudiDept[];
  prevPeriods: { year: number; month: number }[];
  year: number;
  month: number;
  ajustada?: boolean;
  showGrossProfitPct?: boolean;
}) {
  const totalCols = 1 + prevPeriods.length + 1 + 1 + 1;
  const nMonths = prevPeriods.length + 1;
  const DESC_PCT = 16, VAR_PCT = 6, TOTAL_PCT = 12;
  const monthPct = (100 - DESC_PCT - VAR_PCT - TOTAL_PCT) / nMonths;
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
      <PrintHeader title={`Audi Lapa/Pinheiros — ${deptLabel}`} subtitle={month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} ajustada={ajustada} />
      <table className="print-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt', tableLayout: 'fixed' }}>
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0', borderBottom: '2px solid #bb0a30' }}>
            <th style={{ textAlign: 'left', padding: '4px 6px', fontWeight: 700, color: '#111111', width: `${DESC_PCT}%` }}>Descrição</th>
            {prevPeriods.map(p => (
              <th key={`${p.year}-${p.month}`} style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111111', width: `${monthPct}%` }}>
                {MONTHS_SHORT[p.month - 1]}/{String(p.year).slice(-2)}
              </th>
            ))}
            <th style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111111', width: `${monthPct}%` }}>{month === 0 ? `Ano ${year}` : `${MONTHS_SHORT[month - 1]}/${String(year).slice(-2)}`}</th>
            <th style={{ textAlign: 'center', padding: '4px 4px', fontWeight: 700, color: '#111111', width: `${VAR_PCT}%`, borderLeft: '1px solid #94a3b8' }}>Var. M/M</th>
            <th style={{ textAlign: 'center', padding: '4px 6px', fontWeight: 700, color: '#111111', backgroundColor: '#cbd5e1', width: `${TOTAL_PCT}%` }}>Total</th>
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
            const rowBg = line.isTotal ? '#bb0a30' : line.isSubtotal ? '#f1f5f9' : 'transparent';
            const rowColor = line.isTotal ? 'black' : '#111111';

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
            const totalStr = isQuant
              ? (() => { const t = allDepts.reduce((s, d) => s + (parseInt(String(d.quant)) || 0), 0); return t > 0 ? t.toString() : '—'; })()
              : isAdmROL
              ? '0,00'
              : (() => { const t = allDepts.reduce((s, d) => s + parseVal(d[line.field]), 0); return t !== 0 ? formatDreAmount(t) : '—'; })();

            const deptRowStyle: React.CSSProperties = line.isTotal
              ? { backgroundImage: 'linear-gradient(to bottom, #bb0a30 0%, #bb0a30 100%)', backgroundColor: '#bb0a30', color: 'black', borderBottom: '1px solid #f1f5f9' }
              : { backgroundColor: rowBg, color: rowColor, borderBottom: '1px solid #f1f5f9' };
            const deptTotalCellStyle: React.CSSProperties = line.isTotal
              ? { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: 'linear-gradient(to bottom, #9a0827 0%, #9a0827 100%)', backgroundColor: '#9a0827', color: 'black' }
              : { textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#111111' };
            return (
              <tr key={idx} className={line.isTotal ? 'dre-row-total' : ''} style={deptRowStyle}>
                <td style={{ padding: `2px ${line.indent ? '14px' : '6px'}`, fontWeight: line.isTotal || line.isSubtotal ? 700 : 400 }}>{line.label}</td>
                {prevDepts.map((pd, pi) => {
                  const v = pd[line.field]; const num = isQuant ? (parseInt(String(v)) || 0) : parseVal(v);
                  const display = isAdmROL
                    ? '0,00'
                    : isQuant ? (num > 0 ? num.toString() : '—') : (num !== 0 ? formatDreAmount(num) : '—');
                  return <td key={pi} style={{ textAlign: 'center', padding: '2px 4px', color: '#111111', fontWeight: (line.isTotal || line.field === 'lucroPrejOperacionalBruto') ? 700 : 400 }}>{display}</td>;
                })}
                <td style={{ textAlign: 'center', padding: '2px 4px', fontWeight: (line.isTotal || line.field === 'lucroPrejOperacionalBruto') ? 700 : 400 }}>
                  {isAdmROL
                    ? '0,00'
                    : isQuant
                    ? ((parseInt(String(dept[line.field])) || 0) > 0 ? String(parseInt(String(dept[line.field]))) : '—')
                    : (parseVal(dept[line.field]) !== 0 ? formatDreAmount(parseVal(dept[line.field])) : '—')}
                </td>
                <td style={{ textAlign: 'center', padding: '2px 4px', borderLeft: '1px solid #e2e8f0', color: '#111111', fontSize: '6.5pt' }}>{varMM || '—'}</td>
                <td className={line.isTotal ? 'dre-cell-total' : ''} style={deptTotalCellStyle}>{totalStr}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Tabela de Ajustes (impressão) ─────────────────────────────────────────────
function PrintAjustesTable({ data, year, month }: { data: DreAudiRow; year: number; month: number }) {
  const deptList = DEPTS.map(d => data[d.key]);
  const totalLiquido = sumDepts(deptList, 'lucroLiquidoExercicio');
  const totalLiqNum = deptList.reduce((sum, dept) => sum + parseVal(dept.lucroLiquidoExercicio), 0);
  const rowTotals = data.ajustes.map(row => DEPTS.reduce((s, d) => s + parseVal(row.values[d.key]), 0));
  const totalAjustes = rowTotals.reduce((s, v) => s + v, 0);
  const totalAjustado = totalLiqNum + totalAjustes;

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
      <PrintHeader title="AUDI LAPA/PINHEIROS" subtitle={`${month === 0 ? `Ano ${year}` : `${MONTHS[month - 1]} de ${year}`} — Ajustes`} />
      <table className="print-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt' }}>
        <thead>
          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            <th style={{ textAlign: 'left', padding: '3px 6px', fontWeight: 600, color: '#111111', width: '22%' }}>Descrição</th>
            {DEPTS.map(d => (
              <th key={d.key} style={{ textAlign: 'center', padding: '3px 4px', fontWeight: 600, color: '#111111', width: '11%' }}>{d.label}</th>
            ))}
            <th style={{ textAlign: 'center', padding: '3px 6px', fontWeight: 700, color: '#111111', backgroundColor: '#f1f5f9', width: '10%' }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {/* Lucro Líquido */}
          <tr className="dre-row-total" style={{ backgroundImage: 'linear-gradient(to bottom, #bb0a30 0%, #bb0a30 100%)', backgroundColor: '#bb0a30', color: 'black', borderBottom: '1px solid #9a0827' }}>
            <td style={{ padding: '2px 6px', fontWeight: 700 }}>Lucro Líquido do Exercício</td>
            {DEPTS.map(d => {
              const raw = data[d.key].lucroLiquidoExercicio;
              const display = month === 0
                ? (parseVal(raw) !== 0 ? formatDreAmount(parseVal(raw)) : '—')
                : (raw ? fmtNum(raw) : '—');
              return <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontWeight: 700 }}>{display}</td>;
            })}
            <td className="dre-cell-total" style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: 'linear-gradient(to bottom, #9a0827 0%, #9a0827 100%)', backgroundColor: '#9a0827' }}>{month === 0 ? (totalLiqNum !== 0 ? formatDreAmount(totalLiqNum) : '—') : (totalLiquido ? fmtNum(totalLiquido) : '—')}</td>
          </tr>
          {/* Linhas dinâmicas */}
          {data.ajustes.map((row, i) => {
            const rTotal = rowTotals[i];
            return (
              <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9', color: '#111111' }}>
                <td style={{ padding: '2px 14px' }}>{row.label || '—'}</td>
                {DEPTS.map(d => (
                  <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px' }}>
                    {parseVal(row.values[d.key]) !== 0 ? formatDreAmount(parseVal(row.values[d.key])) : '—'}
                  </td>
                ))}
                <td style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundColor: '#f8fafc', color: '#111111' }}>
                  {rTotal !== 0 ? formatDreAmount(rTotal) : '—'}
                </td>
              </tr>
            );
          })}
          {/* Resultado Ajustado */}
          <tr className="dre-row-total" style={{ backgroundImage: 'linear-gradient(to bottom, #bb0a30 0%, #bb0a30 100%)', backgroundColor: '#bb0a30', color: 'black' }}>
            <td style={{ padding: '3px 6px', fontWeight: 700 }}>RESULTADO DO PERÍODO AJUSTADO</td>
            {DEPTS.map(d => {
              const liq = parseVal(data[d.key].lucroLiquidoExercicio);
              const adj = data.ajustes.reduce((s, r) => s + parseVal(r.values[d.key]), 0);
              const total = liq + adj;
              return <td key={d.key} style={{ textAlign: 'center', padding: '2px 4px', fontWeight: 700 }}>{total !== 0 ? formatDreAmount(total) : '—'}</td>;
            })}
            <td className="dre-cell-total" style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700, backgroundImage: 'linear-gradient(to bottom, #9a0827 0%, #9a0827 100%)', backgroundColor: '#9a0827' }}>
              {totalAjustado !== 0 ? formatDreAmount(totalAjustado) : '—'}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ─── Célula Editável ──────────────────────────────────────────────────────────

function EditableCell({
  value,
  onChange,
  isTotal = false,
  isNegative = false,
  isQuant = false,
  readOnly = false,
}: {
  value: string;
  onChange: (v: string) => void;
  isTotal?: boolean;
  isNegative?: boolean;
  isQuant?: boolean;
  readOnly?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft]     = useState('');

  const numVal = parseFloat(value.replace(/\./g, '').replace(',', '.'));
  const isNeg  = !isNaN(numVal) && numVal < 0;
  const display = value ? fmtNum(value) : '';

  function startEdit() {
    setDraft(value);
    setEditing(true);
  }

  function commitEdit() {
    onChange(draft);
    setEditing(false);
  }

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
        autoFocus
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commitEdit}
        onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditing(false); }}
        className={`w-full text-center bg-yellow-50 border border-yellow-300 rounded px-1 py-0.5 outline-none text-xs ${isTotal ? 'text-slate-800' : ''}`}
      />
    );
  }

  return (
    <span
      onClick={startEdit}
      title="Clique para editar"
      className={`block w-full text-center cursor-pointer rounded px-1 py-0.5 hover:bg-yellow-50 hover:ring-1 hover:ring-yellow-200 transition-colors min-w-[5rem] ${
        isTotal ? 'text-black' : ''
      } ${!value ? 'text-slate-300' : ''}`}
    >
      {display || (isQuant ? '—' : '—')}
    </span>
  );
}
