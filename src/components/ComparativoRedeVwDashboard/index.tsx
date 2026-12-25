import { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, Trash2, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { incluirAnosDemonstrativo } from '@/lib/anosDemonstrativo';
import {
  deleteComparativoRedeVwMonth,
  deleteComparativoRedeVwConcessionarias,
  getLatestComparativoRedeVwMonth,
  getComparativoRedeVwMonth,
  getComparativoRedeVwConcessionarias,
  setComparativoRedeVwMonth,
  setComparativoRedeVwConcessionarias,
  type ComparativoRedeVwConcessionarias,
  type ComparativoRedeVwMonthData,
} from './comparativoRedeVwStorage';

interface Props { onChangeBrand: () => void; }

const EXPECTED_SHEETS = [
  'Indicadores Econômico-Financeiro',
  'Demonstração Resultado Geral',
  'Veículos Novos - VL',
  'Veículos Seminovos',
  'P&A',
  'Assistência Técnica',
];
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const YEARS = incluirAnosDemonstrativo(Array.from({ length: 8 }, (_, index) => new Date().getFullYear() - 3 + index));
const EMPTY_CONCESSIONARIAS: ComparativoRedeVwConcessionarias = {
  regiaoTotal: 0,
  regiaoSemSorana: 0,
  sateliteTotal: 0,
  sateliteSemSorana: 0,
};

function normalizeName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function formatCell(value: unknown) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(value);
  return String(value);
}

function previousPeriod(year: number, month: number) {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

function numericCell(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = value.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function isVendasLiquidas(label: string) {
  return normalizeName(label).includes('vendasliquidas');
}

function isPercentageUnit(unit: string) {
  return normalizeName(unit).includes('s/vl') || unit.includes('%');
}

function formatNumber(value: number | null, isPercent = false) {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value)}${isPercent ? '%' : ''}`;
}

function formatDemonstrativoValue(value: number | null) {
  if (value === null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.round(value));
}

function difference(value: number | null, reference: number | null) {
  return value === null || reference === null ? null : value - reference;
}

function adjustedAverage(average: number | null, sorana: number | null, total: number, totalWithoutSorana: number) {
  if (average === null || sorana === null || total <= 0 || totalWithoutSorana <= 0) return null;
  return (average * total - sorana) / totalWithoutSorana;
}

function parseWorkbook(buffer: ArrayBuffer, fileName: string, year: number, month: number): ComparativoRedeVwMonthData {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const available = new Map(workbook.SheetNames.map(name => [normalizeName(name), name]));
  const missing = EXPECTED_SHEETS.filter(name => !available.has(normalizeName(name)));
  if (missing.length > 0) {
    throw new Error(`Abas não encontradas: ${missing.join(', ')}`);
  }

  const sheets = EXPECTED_SHEETS.map(expectedName => {
    const actualName = available.get(normalizeName(expectedName)) as string;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[actualName], {
      header: 1,
      defval: '',
      raw: true,
    }) as unknown[][];
    return { name: expectedName, rows };
  });

  return { year, month, fileName, importedAt: new Date().toISOString(), sheets };
}

export function ComparativoRedeVwDashboard({ onChangeBrand }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [data, setData] = useState<ComparativoRedeVwMonthData | null>(null);
  const [activeTab, setActiveTab] = useState<'importar' | 'dados' | 'concessionarias' | 'comparativo' | 'ajustado' | 'demonstrativo'>('importar');
  const [comparativoSheetIndex, setComparativoSheetIndex] = useState(1);
  const [concessionarias, setConcessionarias] = useState<ComparativoRedeVwConcessionarias>(EMPTY_CONCESSIONARIAS);
  const [hasSavedConcessionarias, setHasSavedConcessionarias] = useState(false);
  const [concessionariasSaving, setConcessionariasSaving] = useState(false);
  const [activeSheet, setActiveSheet] = useState(0);
  const [loading, setLoading] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const selectedSheet = data?.sheets[activeSheet];
  const periodLabel = `${MONTHS[month - 1]} de ${year}`;

  async function loadMonth() {
    setLoading(true);
    try {
      const [monthData, savedConcessionarias] = await Promise.all([
        getComparativoRedeVwMonth(year, month),
        getComparativoRedeVwConcessionarias(year, month),
      ]);
      setData(monthData);

      if (savedConcessionarias) {
        setConcessionarias(savedConcessionarias);
        setHasSavedConcessionarias(true);
      } else {
        const previous = previousPeriod(year, month);
        const previousConcessionarias = await getComparativoRedeVwConcessionarias(previous.year, previous.month);
        setConcessionarias(previousConcessionarias ?? EMPTY_CONCESSIONARIAS);
        setHasSavedConcessionarias(false);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      setLoading(true);
      try {
        const latest = await getLatestComparativoRedeVwMonth();
        if (cancelled) return;
        if (latest) {
          setYear(latest.year);
          setMonth(latest.month);
        }
        setActiveTab('demonstrativo');
        setInitialized(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void initialize();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (initialized) void loadMonth();
  }, [initialized, year, month]);

  async function importFile(file: File) {
    setLoading(true);
    try {
      const parsed = parseWorkbook(await file.arrayBuffer(), file.name, year, month);
      await setComparativoRedeVwMonth(parsed);
      setData(parsed);
      setActiveTab('dados');
      toast.success(`Arquivo importado para ${periodLabel}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível ler o arquivo Excel.');
    } finally {
      setLoading(false);
      setPendingFile(null);
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (data) {
      setPendingFile(file);
      setConfirmReplace(true);
      return;
    }
    await importFile(file);
  }

  async function handleDelete() {
    setConfirmDelete(false);
    setLoading(true);
    try {
      await deleteComparativoRedeVwMonth(year, month);
      await deleteComparativoRedeVwConcessionarias(year, month);
      setData(null);
      setConcessionarias(EMPTY_CONCESSIONARIAS);
      setHasSavedConcessionarias(false);
      toast.success(`Dados de ${periodLabel} removidos.`);
    } finally {
      setLoading(false);
    }
  }

  async function saveConcessionarias() {
    setConcessionariasSaving(true);
    try {
      await setComparativoRedeVwConcessionarias(year, month, concessionarias);
      setHasSavedConcessionarias(true);
      toast.success(`Números de concessionárias salvos para ${periodLabel}.`);
    } finally {
      setConcessionariasSaving(false);
    }
  }

  const availableSheets = useMemo(() => data?.sheets ?? [], [data]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <header className="px-6 py-3 flex items-center justify-between shadow-md bg-teal-700">
        <div>
          <h1 className="text-sm font-bold text-white">Comparativo Rede VW</h1>
          <p className="text-xs text-teal-100 mt-0.5">Demonstrativo de Resultados</p>
        </div>
        <button onClick={onChangeBrand} className="px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 rounded">← Voltar</button>
      </header>

      <main className="flex-1 p-4 md:p-6">
        <div className="flex border-b border-slate-200 bg-white rounded-t-lg">
          <button onClick={() => setActiveTab('importar')} className={`px-5 py-3 text-sm font-semibold border-b-2 ${activeTab === 'importar' ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>
            <Upload className="inline w-4 h-4 mr-2" />Importar Dados
          </button>
          <button onClick={() => setActiveTab('dados')} className={`px-5 py-3 text-sm font-semibold border-b-2 ${activeTab === 'dados' ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>
            Dados do Mês
          </button>
          <button onClick={() => setActiveTab('concessionarias')} className={`px-5 py-3 text-sm font-semibold border-b-2 ${activeTab === 'concessionarias' ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>
            Número de Concessionárias
          </button>
          <button onClick={() => setActiveTab('comparativo')} className={`px-5 py-3 text-sm font-semibold border-b-2 ${activeTab === 'comparativo' ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>
            Comparativo de Dados
          </button>
          <button onClick={() => setActiveTab('ajustado')} className={`px-5 py-3 text-sm font-semibold border-b-2 ${activeTab === 'ajustado' ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>
            Comparativo Ajustado
          </button>
          <button onClick={() => setActiveTab('demonstrativo')} className={`px-5 py-3 text-sm font-semibold border-b-2 ${activeTab === 'demonstrativo' ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>
            Demonstrativo
          </button>
        </div>

        <section className="bg-white rounded-b-lg shadow-sm p-4 md:p-6">
          <div className="flex flex-wrap items-end gap-3 mb-5">
            <label className="text-xs font-semibold text-slate-600">Ano<select value={year} onChange={event => setYear(Number(event.target.value))} className="block mt-1 border border-slate-300 rounded px-3 py-2 text-sm"><option value="">Selecione</option>{YEARS.map(item => <option key={item}>{item}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-600">Mês<select value={month} onChange={event => setMonth(Number(event.target.value))} className="block mt-1 border border-slate-300 rounded px-3 py-2 text-sm">{MONTHS.map((item, index) => <option key={item} value={index + 1}>{item}</option>)}</select></label>
            {(data || hasSavedConcessionarias) && <button onClick={() => setConfirmDelete(true)} className="ml-auto flex items-center gap-2 border border-red-300 text-red-600 rounded px-3 py-2 text-sm hover:bg-red-50"><Trash2 className="w-4 h-4" />Remover dados</button>}
          </div>

          {activeTab === 'concessionarias' ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Número de Concessionárias</h2>
                <p className="text-sm text-slate-500 mt-1">Os números foram copiados automaticamente do mês anterior quando ainda não havia dados para {periodLabel}.</p>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <fieldset className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <legend className="px-2 text-sm font-bold text-teal-700">Região</legend>
                  <NumberField label="Total de concessionárias da região" value={concessionarias.regiaoTotal} onChange={value => setConcessionarias(current => ({ ...current, regiaoTotal: value }))} />
                  <NumberField label="Total da região sem a Sorana" value={concessionarias.regiaoSemSorana} onChange={value => setConcessionarias(current => ({ ...current, regiaoSemSorana: value }))} />
                </fieldset>
                <fieldset className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <legend className="px-2 text-sm font-bold text-teal-700">Satélite</legend>
                  <NumberField label="Total de concessionárias do satélite" value={concessionarias.sateliteTotal} onChange={value => setConcessionarias(current => ({ ...current, sateliteTotal: value }))} />
                  <NumberField label="Total do satélite sem a Sorana" value={concessionarias.sateliteSemSorana} onChange={value => setConcessionarias(current => ({ ...current, sateliteSemSorana: value }))} />
                </fieldset>
              </div>
              <div className="flex justify-end"><button onClick={() => void saveConcessionarias()} disabled={concessionariasSaving} className="bg-teal-600 text-white rounded px-4 py-2 text-sm font-semibold hover:bg-teal-700 disabled:opacity-50">{concessionariasSaving ? 'Salvando...' : 'Salvar números'}</button></div>
            </div>
          ) : activeTab === 'comparativo' ? (
            <ComparativoDados data={data} sheetIndex={comparativoSheetIndex} onSheetChange={setComparativoSheetIndex} />
          ) : activeTab === 'ajustado' ? (
            <ComparativoAjustado data={data} concessionarias={concessionarias} sheetIndex={comparativoSheetIndex} onSheetChange={setComparativoSheetIndex} />
          ) : activeTab === 'demonstrativo' ? (
            <DemonstrativoTab year={year} month={month} concessionarias={concessionarias} />
          ) : activeTab === 'importar' ? (
            <div className="space-y-5">
              <div className="border border-dashed border-teal-300 bg-teal-50 rounded-lg p-8 text-center">
                <FileSpreadsheet className="w-10 h-10 text-teal-600 mx-auto mb-3" />
                <h2 className="font-bold text-slate-800">Importar relatório Excel</h2>
                <p className="text-sm text-slate-500 mt-1">Selecione um arquivo com as seis abas do relatório para {periodLabel}.</p>
                <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
                <button onClick={() => fileInputRef.current?.click()} disabled={loading} className="mt-4 inline-flex items-center gap-2 bg-teal-600 text-white rounded px-4 py-2 text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"><Upload className="w-4 h-4" />{loading ? 'Processando...' : 'Selecionar Excel'}</button>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {EXPECTED_SHEETS.map(name => <div key={name} className="flex items-center gap-2 text-sm text-slate-600"><CheckCircle2 className="w-4 h-4 text-teal-600" />{name}</div>)}
              </div>
              {data && <p className="text-xs text-slate-500">Arquivo atual: <strong>{data.fileName}</strong>, importado em {new Date(data.importedAt).toLocaleString('pt-BR')}.</p>}
            </div>
          ) : (
            <div>
              {!data ? <div className="py-16 text-center text-slate-500"><AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />Nenhum dado importado para {periodLabel}.</div> : <>
                <div className="flex gap-1 overflow-x-auto border-b border-slate-200 mb-4">{availableSheets.map((sheet, index) => <button key={sheet.name} onClick={() => setActiveSheet(index)} className={`whitespace-nowrap px-3 py-2 text-xs font-semibold border-b-2 ${activeSheet === index ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>{sheet.name}</button>)}</div>
                <div className="overflow-auto max-h-[calc(100vh-290px)] border border-slate-200"><table className="min-w-max text-xs border-collapse"><tbody>{selectedSheet?.rows.map((row, rowIndex) => <tr key={rowIndex} className={rowIndex < 8 ? 'bg-teal-50 font-semibold' : 'odd:bg-white even:bg-slate-50'}>{row.map((cell, columnIndex) => <td key={columnIndex} className="border border-slate-200 px-3 py-1.5 whitespace-nowrap">{formatCell(cell)}</td>)}</tr>)}</tbody></table></div>
              </>}
            </div>
          )}
        </section>
      </main>

      {confirmReplace && <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4"><div className="bg-white rounded-lg p-6 max-w-md shadow-xl"><h2 className="font-bold text-slate-800">Substituir dados?</h2><p className="text-sm text-slate-600 mt-2">Já existem dados para {periodLabel}. A nova importação substituirá as seis abas.</p><div className="flex justify-end gap-2 mt-5"><button onClick={() => { setConfirmReplace(false); setPendingFile(null); }} className="px-3 py-2 text-sm text-slate-600">Cancelar</button><button onClick={() => { setConfirmReplace(false); if (pendingFile) void importFile(pendingFile); }} className="px-3 py-2 text-sm bg-teal-600 text-white rounded">Substituir</button></div></div></div>}
      {confirmDelete && <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4"><div className="bg-white rounded-lg p-6 max-w-md shadow-xl"><h2 className="font-bold text-slate-800">Remover dados?</h2><p className="text-sm text-slate-600 mt-2">Os dados de {periodLabel} serão excluídos.</p><div className="flex justify-end gap-2 mt-5"><button onClick={() => setConfirmDelete(false)} className="px-3 py-2 text-sm text-slate-600">Cancelar</button><button onClick={() => void handleDelete()} className="px-3 py-2 text-sm bg-red-600 text-white rounded">Remover</button></div></div></div>}
    </div>
  );
}

interface ComparativoDadosProps {
  data: ComparativoRedeVwMonthData | null;
  sheetIndex: number;
  onSheetChange: (index: number) => void;
}

function ComparativoDados({ data, sheetIndex, onSheetChange }: ComparativoDadosProps) {
  const selectedSheet = data?.sheets[sheetIndex];
  const rows = selectedSheet?.rows ?? [];
  const vendasLiquidasRow = rows.find(row => isVendasLiquidas(String(row[0] ?? '')));
  const bases = {
    sorana: numericCell(vendasLiquidasRow?.[2]),
    satelite: numericCell(vendasLiquidasRow?.[3]),
    regiao: numericCell(vendasLiquidasRow?.[5]),
  };
  const comparisonRows = rows.filter(row => {
    const label = String(row[0] ?? '').trim();
    const unit = String(row[1] ?? '').trim();
    return Boolean(label && unit && (numericCell(row[2]) !== null || numericCell(row[3]) !== null || numericCell(row[5]) !== null));
  });

  if (!data) {
    return <div className="py-16 text-center text-slate-500"><AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />Nenhum dado importado para comparação.</div>;
  }

  if (!selectedSheet) {
    return <div className="py-16 text-center text-slate-500"><AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />A aba selecionada não foi encontrada.</div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Comparativo de Dados</h2>
        <p className="text-sm text-slate-500 mt-1">Os valores originais permanecem preservados; linhas `% s/ VL` também mostram o valor absoluto calculado sobre Vendas Líquidas.</p>
        {!vendasLiquidasRow && <p className="mt-2 text-xs text-amber-700">Esta seção não possui uma linha de Vendas Líquidas; os valores originais continuam disponíveis e os cálculos dependentes dessa base ficam indisponíveis.</p>}
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">{data.sheets.map((sheet, index) => <button key={sheet.name} onClick={() => onSheetChange(index)} className={`whitespace-nowrap px-3 py-2 text-xs font-semibold border-b-2 ${sheetIndex === index ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>{sheet.name}</button>)}</div>
      <div className="grid gap-3 md:grid-cols-3">
        <BaseCard label="Vendas Líquidas - Sorana" value={bases.sorana} />
        <BaseCard label="Vendas Líquidas - Satélite" value={bases.satelite} />
        <BaseCard label="Vendas Líquidas - Região" value={bases.regiao} />
      </div>
      <div className="overflow-auto max-h-[calc(100vh-330px)] border border-slate-200">
        <table className="min-w-[1180px] text-xs border-collapse">
          <thead className="sticky top-0 bg-teal-700 text-white">
            <tr>
              {['Indicador', 'Unidade', 'Sorana original', 'Sorana em valor', 'Satélite original', 'Satélite em valor', 'Região original', 'Região em valor', 'Dif. Sorana x Satélite', 'Dif. Sorana x Região'].map(header => <th key={header} className="px-3 py-2 text-left whitespace-nowrap">{header}</th>)}
            </tr>
          </thead>
          <tbody>
            {comparisonRows.map((row, index) => {
              const label = String(row[0]);
              const unit = String(row[1]);
              const percentage = isPercentageUnit(unit);
              const sorana = numericCell(row[2]);
              const satelite = numericCell(row[3]);
              const regiao = numericCell(row[5]);
              const soranaValue = percentage && bases.sorana !== null && sorana !== null ? sorana / 100 * bases.sorana : null;
              const sateliteValue = percentage && bases.satelite !== null && satelite !== null ? satelite / 100 * bases.satelite : null;
              const regiaoValue = percentage && bases.regiao !== null && regiao !== null ? regiao / 100 * bases.regiao : null;
              const comparableSorana = percentage ? soranaValue : sorana;
              const comparableSatelite = percentage ? sateliteValue : satelite;
              const comparableRegiao = percentage ? regiaoValue : regiao;
              return (
                <tr key={`${label}-${index}`} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-200 px-3 py-1.5 whitespace-nowrap font-medium">{label}</td>
                  <td className="border border-slate-200 px-3 py-1.5 whitespace-nowrap">{unit}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(sorana, percentage)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{percentage ? formatNumber(soranaValue) : '—'}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(satelite, percentage)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{percentage ? formatNumber(sateliteValue) : '—'}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(regiao, percentage)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{percentage ? formatNumber(regiaoValue) : '—'}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(difference(comparableSorana, comparableSatelite))}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(difference(comparableSorana, comparableRegiao))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ComparativoAjustadoProps {
  data: ComparativoRedeVwMonthData | null;
  concessionarias: ComparativoRedeVwConcessionarias;
  sheetIndex: number;
  onSheetChange: (index: number) => void;
}

function ComparativoAjustado({ data, concessionarias, sheetIndex, onSheetChange }: ComparativoAjustadoProps) {
  const selectedSheet = data?.sheets[sheetIndex];
  const rows = selectedSheet?.rows ?? [];
  const usesVendasLiquidasBase = sheetIndex !== 0;
  const vendasLiquidasRow = rows.find(row => isVendasLiquidas(String(row[0] ?? '')));
  const vendasLiquidas = {
    sorana: numericCell(vendasLiquidasRow?.[2]),
    satelite: numericCell(vendasLiquidasRow?.[3]),
    regiao: numericCell(vendasLiquidasRow?.[5]),
  };
  const adjustedVendasLiquidas = {
    satelite: adjustedAverage(vendasLiquidas.satelite, vendasLiquidas.sorana, concessionarias.sateliteTotal, concessionarias.sateliteSemSorana),
    regiao: adjustedAverage(vendasLiquidas.regiao, vendasLiquidas.sorana, concessionarias.regiaoTotal, concessionarias.regiaoSemSorana),
  };
  const comparisonRows = rows.filter(row => {
    const label = String(row[0] ?? '').trim();
    const unit = String(row[1] ?? '').trim();
    return Boolean(label && unit && (numericCell(row[2]) !== null || numericCell(row[3]) !== null || numericCell(row[5]) !== null));
  });
  const validCounts = concessionarias.sateliteTotal > 1 && concessionarias.sateliteSemSorana > 0 && concessionarias.regiaoTotal > 1 && concessionarias.regiaoSemSorana > 0;

  if (!data) {
    return <div className="py-16 text-center text-slate-500"><AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />Nenhum dado importado para o comparativo ajustado.</div>;
  }

  if (!selectedSheet) {
    return <div className="py-16 text-center text-slate-500"><AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />A aba selecionada não foi encontrada.</div>;
  }

  if (!validCounts) {
    return <div className="py-16 text-center text-slate-500"><AlertCircle className="w-8 h-8 mx-auto mb-2 text-amber-500" /><p>Informe números de concessionárias válidos antes de calcular.</p><p className="text-xs mt-1">Os totais devem ser maiores que 1 e os totais sem Sorana devem ser maiores que zero.</p></div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Comparativo Ajustado</h2>
        <p className="text-sm text-slate-500 mt-1">Região e Satélite recalculados sem a participação da Sorana. O cálculo é feito linha por linha sobre valores absolutos.</p>
        <p className="text-xs text-teal-700 mt-1">{usesVendasLiquidasBase ? 'Esta seção converte percentuais usando Vendas Líquidas antes do ajuste.' : 'Esta seção usa diretamente os valores originais, sem base de Vendas Líquidas.'}</p>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">{data.sheets.map((sheet, index) => <button key={sheet.name} onClick={() => onSheetChange(index)} className={`whitespace-nowrap px-3 py-2 text-xs font-semibold border-b-2 ${sheetIndex === index ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}>{sheet.name}</button>)}</div>
      <div className="grid gap-3 md:grid-cols-3">
        {usesVendasLiquidasBase ? <>
          <BaseCard label="Sorana - Vendas Líquidas" value={vendasLiquidas.sorana} />
          <BaseCard label="Região sem Sorana - Vendas Líquidas" value={adjustedVendasLiquidas.regiao} />
          <BaseCard label="Satélite sem Sorana - Vendas Líquidas" value={adjustedVendasLiquidas.satelite} />
        </> : <div className="md:col-span-3 rounded border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-800">Indicadores Econômico-Financeiros: ajuste direto da média, sem cálculo sobre Vendas Líquidas.</div>}
      </div>
      <div className="rounded border border-teal-100 bg-teal-50 px-3 py-2 text-xs text-teal-800">
        Fórmula: (média original × total de concessionárias - valor Sorana) ÷ total sem Sorana.
      </div>
      <div className="overflow-auto max-h-[calc(100vh-360px)] border border-slate-200">
        <table className="min-w-[1080px] text-xs border-collapse">
          <thead className="sticky top-0 bg-teal-700 text-white">
            <tr>{['Indicador', 'Unidade', 'Sorana', 'Região sem Sorana', 'Região % s/ VL', 'Satélite sem Sorana', 'Satélite % s/ VL'].map(header => <th key={header} className="px-3 py-2 text-left whitespace-nowrap">{header}</th>)}</tr>
          </thead>
          <tbody>
            {comparisonRows.map((row, index) => {
              const label = String(row[0]);
              const unit = String(row[1]);
              const percentage = isPercentageUnit(unit);
              const sorana = numericCell(row[2]);
              const satelite = numericCell(row[3]);
              const regiao = numericCell(row[5]);
              const soranaValue = usesVendasLiquidasBase && percentage && vendasLiquidas.sorana !== null && sorana !== null ? sorana / 100 * vendasLiquidas.sorana : sorana;
              const sateliteValue = usesVendasLiquidasBase && percentage && vendasLiquidas.satelite !== null && satelite !== null ? satelite / 100 * vendasLiquidas.satelite : satelite;
              const regiaoValue = usesVendasLiquidasBase && percentage && vendasLiquidas.regiao !== null && regiao !== null ? regiao / 100 * vendasLiquidas.regiao : regiao;
              const adjustedRegiao = adjustedAverage(regiaoValue, soranaValue, concessionarias.regiaoTotal, concessionarias.regiaoSemSorana);
              const adjustedSatelite = adjustedAverage(sateliteValue, soranaValue, concessionarias.sateliteTotal, concessionarias.sateliteSemSorana);
              const adjustedRegiaoPercent = usesVendasLiquidasBase && percentage && adjustedVendasLiquidas.regiao ? (adjustedRegiao ?? 0) / adjustedVendasLiquidas.regiao * 100 : null;
              const adjustedSatelitePercent = usesVendasLiquidasBase && percentage && adjustedVendasLiquidas.satelite ? (adjustedSatelite ?? 0) / adjustedVendasLiquidas.satelite * 100 : null;
              return (
                <tr key={`${label}-${index}`} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-200 px-3 py-1.5 whitespace-nowrap font-medium">{label}</td>
                  <td className="border border-slate-200 px-3 py-1.5 whitespace-nowrap">{unit}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(soranaValue)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(adjustedRegiao)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(adjustedRegiaoPercent, true)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(adjustedSatelite)}</td>
                  <td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(adjustedSatelitePercent, true)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type DemonstrativoPeriodicity = 'mensal' | 'bimestral' | 'trimestral' | 'semestral' | 'anual';

interface DemonstrativoTabProps {
  year: number;
  month: number;
  concessionarias: ComparativoRedeVwConcessionarias;
}

interface DemonstrativoRow {
  label: string;
  unit: string;
  sorana: number | null;
  regiao: number | null;
  satelite: number | null;
  soranaPercent: number | null;
  regiaoPercent: number | null;
  satelitePercent: number | null;
}

interface DemonstrativoSection {
  key: string;
  name: string;
  sheetIndex: number;
  adjusted: boolean;
}

const DEMONSTRATIVO_SECTIONS: DemonstrativoSection[] = [
  { key: 'geral', name: EXPECTED_SHEETS[1], sheetIndex: 1, adjusted: false },
  { key: 'geral-ajustado', name: `${EXPECTED_SHEETS[1]} Ajustado`, sheetIndex: 1, adjusted: true },
  { key: 'veiculos-novos', name: EXPECTED_SHEETS[2], sheetIndex: 2, adjusted: false },
  { key: 'veiculos-seminovos', name: EXPECTED_SHEETS[3], sheetIndex: 3, adjusted: false },
  { key: 'pa', name: EXPECTED_SHEETS[4], sheetIndex: 4, adjusted: false },
  { key: 'assistencia-tecnica', name: EXPECTED_SHEETS[5], sheetIndex: 5, adjusted: false },
];

const ADJUSTED_ANCHORS: { anchor: string; admin: string }[] = [
  { anchor: 'despesasoperacionaiscomvendas', admin: 'despesasadministrativascomvendas' },
  { anchor: 'despesasoperacionaiscompessoal', admin: 'despesasadministrativascompessoal' },
  { anchor: 'despesasoperacionaisdiretas', admin: 'despesasadministrativasdiretas' },
  { anchor: 'despesasoperacionaisindiretas', admin: 'despesasadministrativasindiretas' },
  { anchor: 'despesascomativos', admin: 'despesasadministrativascomativos' },
];

const ADJUSTED_SUBTOTALS = new Set([
  'margemdecontribuicaoi',
  'margemdecontribuicaoii',
  'margemdecontribuicaoiii',
  'lucroatividadevw',
  'lucrooperacional',
]);

// Linhas de total (Operacional + Administrativa) exibidas após cada par de despesas.
const ADJUSTED_EXPENSE_TOTALS: Record<string, string> = {
  despesasoperacionaiscomvendas: 'Total de Despesas c/ Vendas',
  despesasoperacionaiscompessoal: 'Total de Despesas c/ Pessoal',
  despesasoperacionaisdiretas: 'Total de Despesas Diretas',
  despesasoperacionaisindiretas: 'Total de Despesas Indiretas',
  despesascomativos: 'Total de Despesas com Ativos',
};

// Totais somados no card recolhível de resumo de despesas (não inclui Vendas).
const DESPESAS_RESUMO_LABELS = new Set([
  'totaldedespesascpessoal',
  'totaldedespesasdiretas',
  'totaldedespesasindiretas',
  'totaldedespesascomativos',
]);

// Linhas de despesa operacional somadas no card de resumo das abas departamentais
// (Veículos Novos, Seminovos, P&A, Assistência Técnica): Pessoal + Diretas + Indiretas + Ativos.
const DESPESAS_DEPARTAMENTO_LABELS = new Set([
  'despesasoperacionaiscompessoal',
  'despesascompessoal',
  'despesasoperacionaisdiretas',
  'despesasoperacionaisindiretas',
  'despesasoperacionaiscomativos',
  'despesascomativos',
]);

function buildAdjustedDemonstrativoRows<T extends DemonstrativoRow>(rows: T[]): T[] {
  const adminLabels = new Set(ADJUSTED_ANCHORS.map(item => item.admin));
  const anchorToAdmin = new Map(ADJUSTED_ANCHORS.map(item => [item.anchor, item.admin]));
  const adminByKey = new Map<string, T>();
  rows.forEach(row => {
    const key = normalizeName(row.label);
    if (adminLabels.has(key)) adminByKey.set(key, row);
  });

  const result: T[] = [];
  let accSorana = 0;
  let accRegiao = 0;
  let accSatelite = 0;

  rows.forEach(row => {
    const key = normalizeName(row.label);
    if (adminLabels.has(key)) return;
    if (ADJUSTED_SUBTOTALS.has(key)) {
      result.push({
        ...row,
        sorana: row.sorana === null ? null : row.sorana - accSorana,
        regiao: row.regiao === null ? null : row.regiao - accRegiao,
        satelite: row.satelite === null ? null : row.satelite - accSatelite,
      });
      return;
    }
    result.push(row);
    const adminKey = anchorToAdmin.get(key);
    if (!adminKey) return;
    const adminRow = adminByKey.get(adminKey);
    if (!adminRow) return;
    result.push(adminRow);
    accSorana += adminRow.sorana ?? 0;
    accRegiao += adminRow.regiao ?? 0;
    accSatelite += adminRow.satelite ?? 0;

    const totalLabel = ADJUSTED_EXPENSE_TOTALS[key];
    if (totalLabel) {
      const sumNullable = (a: number | null, b: number | null) =>
        a === null && b === null ? null : (a ?? 0) + (b ?? 0);
      result.push({
        ...row,
        label: totalLabel,
        sorana: sumNullable(row.sorana, adminRow.sorana),
        regiao: sumNullable(row.regiao, adminRow.regiao),
        satelite: sumNullable(row.satelite, adminRow.satelite),
      });
    }
  });

  return result;
}

function periodMonths(year: number, month: number, periodicity: DemonstrativoPeriodicity, periodNumber: number) {
  if (periodicity === 'mensal') return [{ year, month: periodNumber }];
  const size = periodicity === 'bimestral' ? 2 : periodicity === 'trimestral' ? 3 : periodicity === 'semestral' ? 6 : 12;
  const start = (periodNumber - 1) * size + 1;
  return Array.from({ length: size }, (_, index) => ({ year, month: start + index }));
}

function periodOptions(periodicity: DemonstrativoPeriodicity) {
  if (periodicity === 'mensal') return MONTHS.map((name, index) => ({ value: index + 1, label: name }));
  const size = periodicity === 'bimestral' ? 2 : periodicity === 'trimestral' ? 3 : periodicity === 'semestral' ? 6 : 12;
  const count = 12 / size;
  return Array.from({ length: count }, (_, index) => ({ value: index + 1, label: `${index + 1}º período` }));
}

function isLastMonthValue(label: string) {
  const normalized = normalizeName(label);
  return normalized.includes('funcionario') || normalized.includes('vendedor') || normalized.includes('estoque') || normalized.includes('diasdeestoque');
}

function isExpense(label: string) {
  return normalizeName(label).includes('despesa') || normalizeName(label).includes('juros');
}

// Resultados cumulativos impactados ao zerar uma linha de Rendas/Despesas.
const RENDA_CASCADE_RESULTS = ['lucrooperacional', 'lucrooperacionalii', 'lucrooperacionaliii'];
function isRendaCascadeResult(norm: string) {
  return RENDA_CASCADE_RESULTS.includes(norm) || norm.includes('lair') || norm.includes('lucroantesdoimpostoderenda');
}

/**
 * Zera as linhas selecionadas (Sorana e base de comparação) e propaga o efeito para
 * cada resultado cumulativo abaixo da linha, recalculando os percentuais s/ VL.
 * Receitas (rendas) reduzem os resultados abaixo; despesas os aumentam (remove o custo).
 * Usado como simulação na Demonstração Resultado Geral Ajustado.
 */
function applyZeroRendas(rows: DemonstrativoRow[], options: { admin: boolean; financeira: boolean; despesasFin: boolean; rendasNaoOp: boolean; despesasNaoOp: boolean }): DemonstrativoRow[] {
  if (!options.admin && !options.financeira && !options.despesasFin && !options.rendasNaoOp && !options.despesasNaoOp) return rows;
  const result = rows.map(row => ({ ...row }));

  const zeroLine = (match: (norm: string) => boolean) => {
    const idx = result.findIndex(row => match(normalizeName(row.label)));
    if (idx < 0) return;
    const r = result[idx];
    // Receita contribui com +valor nos resultados; despesa com -valor.
    // Ao zerar, o delta aplicado aos resultados abaixo tem sinal inverso.
    const sign = isExpense(r.label) ? 1 : -1;
    const dS = (r.sorana ?? 0) * sign;
    const dR = (r.regiao ?? 0) * sign;
    const dSat = (r.satelite ?? 0) * sign;
    result[idx] = { ...r, sorana: 0, regiao: 0, satelite: 0 };
    for (let i = idx + 1; i < result.length; i += 1) {
      if (!isRendaCascadeResult(normalizeName(result[i].label))) continue;
      const rr = result[i];
      result[i] = {
        ...rr,
        sorana: rr.sorana === null ? null : rr.sorana + dS,
        regiao: rr.regiao === null ? null : rr.regiao + dR,
        satelite: rr.satelite === null ? null : rr.satelite + dSat,
      };
    }
  };

  if (options.admin) zeroLine(norm => norm === 'rendasadministrativas');
  if (options.financeira) zeroLine(norm => norm === 'rendasfinanceiras');
  if (options.despesasFin) zeroLine(norm => norm === 'despesasfinanceiras');
  if (options.rendasNaoOp) zeroLine(norm => norm === 'rendasnaooperacional' || norm === 'rendasnaooperacionais');
  if (options.despesasNaoOp) zeroLine(norm => norm === 'despesasnaooperacional' || norm === 'despesasnaooperacionais');

  const salesRow = result.find(row => isVendasLiquidas(row.label));
  const sales = { sorana: salesRow?.sorana ?? null, regiao: salesRow?.regiao ?? null, satelite: salesRow?.satelite ?? null };
  return result.map(row => row.unit.includes('%')
    ? {
        ...row,
        soranaPercent: sales.sorana ? (row.sorana ?? 0) / sales.sorana * 100 : null,
        regiaoPercent: sales.regiao ? (row.regiao ?? 0) / sales.regiao * 100 : null,
        satelitePercent: sales.satelite ? (row.satelite ?? 0) / sales.satelite * 100 : null,
      }
    : row);
}

function DemonstrativoTab({ year, month, concessionarias }: DemonstrativoTabProps) {
  const [periodicity, setPeriodicity] = useState<DemonstrativoPeriodicity>('mensal');
  const [periodNumber, setPeriodNumber] = useState(month);
  const [sectionKey, setSectionKey] = useState('geral');
  const [comparisonBase, setComparisonBase] = useState<'regiao' | 'satelite'>('regiao');
  const [rows, setRows] = useState<DemonstrativoRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [showComplementares, setShowComplementares] = useState(false);
  const [showDespesasResumo, setShowDespesasResumo] = useState(false);
  const [zerarRendasAdmin, setZerarRendasAdmin] = useState(false);
  const [zerarRendasFin, setZerarRendasFin] = useState(false);
  const [zerarDespesasFin, setZerarDespesasFin] = useState(false);
  const [zerarRendasNaoOp, setZerarRendasNaoOp] = useState(false);
  const [zerarDespesasNaoOp, setZerarDespesasNaoOp] = useState(false);
  const options = periodOptions(periodicity);
  const currentSection = DEMONSTRATIVO_SECTIONS.find(section => section.key === sectionKey) ?? DEMONSTRATIVO_SECTIONS[0];

  useEffect(() => {
    setShowComplementares(false);
    setShowDespesasResumo(false);
    setZerarRendasAdmin(false);
    setZerarRendasFin(false);
    setZerarDespesasFin(false);
    setZerarRendasNaoOp(false);
    setZerarDespesasNaoOp(false);
  }, [sectionKey]);

  useEffect(() => {
    if (periodicity === 'mensal') setPeriodNumber(month);
    else setPeriodNumber(1);
  }, [month, periodicity]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const section = DEMONSTRATIVO_SECTIONS.find(item => item.key === sectionKey) ?? DEMONSTRATIVO_SECTIONS[0];
      const periods = periodMonths(year, month, periodicity, periodNumber);
      const loaded = await Promise.all(periods.map(async period => ({
        data: await getComparativoRedeVwMonth(period.year, period.month),
        concessionarias: await getComparativoRedeVwConcessionarias(period.year, period.month),
      })));
      if (cancelled) return;
      const monthlyRows = loaded.flatMap(({ data: monthData, concessionarias: monthlyCounts }) => {
        const sheet = monthData?.sheets[section.sheetIndex];
        const values = sheet?.rows ?? [];
        const salesRow = values.find(row => isVendasLiquidas(String(row[0] ?? '')));
        const sales = {
          sorana: numericCell(salesRow?.[2]),
          satelite: numericCell(salesRow?.[3]),
          regiao: numericCell(salesRow?.[5]),
        };
        return values.filter(row => String(row[0] ?? '').trim() && String(row[1] ?? '').trim()).map(row => {
          const label = String(row[0]);
          const unit = String(row[1]);
          const percentage = isPercentageUnit(unit);
          const soranaOriginal = numericCell(row[2]);
          const sateliteOriginal = numericCell(row[3]);
          const regiaoOriginal = numericCell(row[5]);
          const soranaValue = percentage && sales.sorana !== null && soranaOriginal !== null ? soranaOriginal / 100 * sales.sorana : soranaOriginal;
          const sateliteValue = percentage && sales.satelite !== null && sateliteOriginal !== null ? sateliteOriginal / 100 * sales.satelite : sateliteOriginal;
          const regiaoValue = percentage && sales.regiao !== null && regiaoOriginal !== null ? regiaoOriginal / 100 * sales.regiao : regiaoOriginal;
          return {
            label,
            unit,
            sorana: soranaValue,
            satelite: adjustedAverage(sateliteValue, soranaValue, monthlyCounts?.sateliteTotal ?? concessionarias.sateliteTotal, monthlyCounts?.sateliteSemSorana ?? concessionarias.sateliteSemSorana),
            regiao: adjustedAverage(regiaoValue, soranaValue, monthlyCounts?.regiaoTotal ?? concessionarias.regiaoTotal, monthlyCounts?.regiaoSemSorana ?? concessionarias.regiaoSemSorana),
            soranaPercent: percentage ? soranaOriginal : null,
            satelitePercent: percentage ? sateliteOriginal : null,
            regiaoPercent: percentage ? regiaoOriginal : null,
          } as DemonstrativoRow;
        });
      });
      const grouped = new Map<string, DemonstrativoRow[]>();
      monthlyRows.forEach(row => {
        const key = `${row.label}\u0000${row.unit}`;
        const group = grouped.get(key) ?? [];
        group.push(row);
        grouped.set(key, group);
      });
      const periodCount = periods.length;
      const consolidated = Array.from(grouped.values()).map(group => {
        const first = group[0];
        const lastValue = (field: 'sorana' | 'regiao' | 'satelite') => group[group.length - 1][field];
        const aggregate = (field: 'sorana' | 'regiao' | 'satelite') => group.reduce<number | null>((total, row) => total === null || row[field] === null ? total : total + (row[field] as number), 0);
        const useLast = first.unit.toUpperCase().includes('QT') && isLastMonthValue(first.label);
        const sorana = useLast ? lastValue('sorana') : aggregate('sorana');
        const regiao = useLast ? lastValue('regiao') : aggregate('regiao');
        const satelite = useLast ? lastValue('satelite') : aggregate('satelite');
        return { ...first, sorana, regiao, satelite, soranaPercent: null, regiaoPercent: null, satelitePercent: null, periodCount };
      });
      const sales = consolidated.find(row => isVendasLiquidas(row.label));
      const orderedRows = section.adjusted ? buildAdjustedDemonstrativoRows(consolidated) : consolidated;
      setRows(orderedRows.map(row => ({
        ...row,
        soranaPercent: row.unit.includes('%') && sales?.sorana ? (row.sorana ?? 0) / sales.sorana * 100 : null,
        regiaoPercent: row.unit.includes('%') && sales?.regiao ? (row.regiao ?? 0) / sales.regiao * 100 : null,
        satelitePercent: row.unit.includes('%') && sales?.satelite ? (row.satelite ?? 0) / sales.satelite * 100 : null,
      })));
      setLoading(false);
    }
    void load();
    return () => { cancelled = true; };
  }, [year, month, periodicity, periodNumber, sectionKey, concessionarias]);

  const displayRows = applyZeroRendas(rows, {
    admin: currentSection.adjusted && zerarRendasAdmin,
    financeira: currentSection.adjusted && zerarRendasFin,
    despesasFin: currentSection.adjusted && zerarDespesasFin,
    rendasNaoOp: currentSection.adjusted && zerarRendasNaoOp,
    despesasNaoOp: currentSection.adjusted && zerarDespesasNaoOp,
  });

  const cutoffIndex = currentSection.sheetIndex === 1
    ? displayRows.findIndex(row => { const normalized = normalizeName(row.label); return normalized.includes('lair') || normalized.includes('lucroantesdoimpostoderenda'); })
    : displayRows.findIndex(row => normalizeName(row.label) === 'lucrooperacionalvw');
  const hasComplementares = cutoffIndex >= 0 && cutoffIndex < displayRows.length - 1;
  const mainRows = hasComplementares ? displayRows.slice(0, cutoffIndex + 1) : displayRows;
  const complementaresRows = hasComplementares ? displayRows.slice(cutoffIndex + 1) : [];

  const despesasResumo = (() => {
    const isDepartamento = currentSection.sheetIndex >= 2;
    if (!currentSection.adjusted && !isDepartamento) return null;
    const labelSet = currentSection.adjusted ? DESPESAS_RESUMO_LABELS : DESPESAS_DEPARTAMENTO_LABELS;
    const totais = displayRows.filter(row => labelSet.has(normalizeName(row.label)));
    if (totais.length === 0) return null;
    const soma = (field: 'sorana' | 'regiao' | 'satelite' | 'soranaPercent' | 'regiaoPercent' | 'satelitePercent') =>
      totais.reduce<number | null>((total, row) => {
        const value = row[field];
        return value === null ? total : (total ?? 0) + value;
      }, null);
    return {
      sorana: soma('sorana'),
      soranaPercent: soma('soranaPercent'),
      regiao: soma('regiao'),
      regiaoPercent: soma('regiaoPercent'),
      satelite: soma('satelite'),
      satelitePercent: soma('satelitePercent'),
    };
  })();
  const resumoBaseName = comparisonBase === 'regiao' ? 'Região' : 'Satélite';
  const resumoBaseValue = comparisonBase === 'regiao' ? despesasResumo?.regiao : despesasResumo?.satelite;
  const resumoBasePercent = comparisonBase === 'regiao' ? despesasResumo?.regiaoPercent : despesasResumo?.satelitePercent;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Demonstrativo</h2>
        <p className="text-sm text-slate-500 mt-1">Resultados com base no Comparativo Ajustado: Região e Satélite sem a Sorana.</p>
      </div>
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-xs font-semibold text-slate-600">Periodicidade<select value={periodicity} onChange={event => setPeriodicity(event.target.value as DemonstrativoPeriodicity)} className="block mt-1 border border-slate-300 rounded px-3 py-2 text-sm"><option value="mensal">Mensal</option><option value="bimestral">Bimestral</option><option value="trimestral">Trimestral</option><option value="semestral">Semestral</option><option value="anual">Anual</option></select></label>
        <label className="text-xs font-semibold text-slate-600">Período<select value={periodNumber} onChange={event => setPeriodNumber(Number(event.target.value))} className="block mt-1 border border-slate-300 rounded px-3 py-2 text-sm">{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <div className="text-xs font-semibold text-slate-600">Comparar com<div className="mt-1 inline-flex rounded border border-slate-300 overflow-hidden">{([['regiao', 'Região'], ['satelite', 'Satélite']] as const).map(([value, label]) => <button key={value} onClick={() => setComparisonBase(value)} className={`px-4 py-2 text-sm font-semibold ${comparisonBase === value ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>{label}</button>)}</div></div>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">{DEMONSTRATIVO_SECTIONS.map(section => <button key={section.key} onClick={() => setSectionKey(section.key)} className={`whitespace-nowrap px-3 py-2 text-xs font-semibold border-b-2 ${sectionKey === section.key ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{section.name}</button>)}</div>
      {currentSection.adjusted && <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600"><span className="text-slate-400">Simulação:</span><label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={zerarRendasAdmin} onChange={event => setZerarRendasAdmin(event.target.checked)} className="accent-teal-600" />Zerar Rendas Administrativas</label><label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={zerarRendasFin} onChange={event => setZerarRendasFin(event.target.checked)} className="accent-teal-600" />Zerar Rendas Financeiras</label><label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={zerarRendasNaoOp} onChange={event => setZerarRendasNaoOp(event.target.checked)} className="accent-teal-600" />Zerar Rendas não Operacional</label><label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={zerarDespesasFin} onChange={event => setZerarDespesasFin(event.target.checked)} className="accent-teal-600" />Zerar Despesas Financeiras</label><label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={zerarDespesasNaoOp} onChange={event => setZerarDespesasNaoOp(event.target.checked)} className="accent-teal-600" />Zerar Despesas não Operacional</label></div>}
      {loading ? <div className="py-12 text-center text-slate-500">Calculando demonstrativo...</div> : rows.length === 0 ? <div className="py-12 text-center text-slate-500">Não há dados ajustados para o período selecionado.</div> : <>
        <div className="grid gap-3 md:grid-cols-3">{(currentSection.sheetIndex === 1
          ? [{ title: 'Lucro Bruto', match: (label: string) => label.includes('lucrobruto') }, { title: 'Margem de Contribuição I', match: (label: string) => label.includes('margemdecontribuicaoi') }, { title: 'Lucro antes do Imposto de Renda (L.A.I.R.)', match: (label: string) => label.includes('lair') || label.includes('lucroantesdoimpostoderenda') }]
          : [{ title: 'Lucro Bruto', match: (label: string) => label.includes('lucrobruto') }, { title: 'Margem de Contribuição', match: (label: string) => label.includes('margemdecontribuicao') }, { title: 'Lucro Operacional VW', match: (label: string) => label.includes('lucrooperacionalvw') }]
        ).map(card => { const row = displayRows.find(item => card.match(normalizeName(item.label))); const baseValue = comparisonBase === 'regiao' ? row?.regiao : row?.satelite; const basePercent = comparisonBase === 'regiao' ? row?.regiaoPercent : row?.satelitePercent; const baseName = comparisonBase === 'regiao' ? 'Região' : 'Satélite'; return <div key={card.title} className="rounded-lg border border-teal-100 bg-teal-50 px-4 py-3"><p className="text-xs text-slate-500">{card.title}</p><p className="mt-1 text-sm font-bold text-teal-800">Sorana: {formatDemonstrativoValue(row?.sorana ?? null)}{row?.soranaPercent != null ? ` (${formatNumber(row.soranaPercent, true)})` : ''}</p><p className="text-xs text-slate-600">{baseName}: {formatDemonstrativoValue(baseValue ?? null)}{basePercent != null ? ` (${formatNumber(basePercent, true)})` : ''}</p></div>; })}</div>
                {despesasResumo && <div><button type="button" onClick={() => setShowDespesasResumo(value => !value)} className="text-xs font-semibold text-teal-700 hover:text-teal-800">{showDespesasResumo ? '▾ Ocultar total de despesas' : '▸ Mostrar total de despesas (Pessoal + Diretas + Indiretas + Ativos)'}</button>{showDespesasResumo && <div className="mt-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 md:max-w-sm"><p className="text-xs text-slate-500">Total de Despesas (Pessoal + Diretas + Indiretas + Ativos)</p><p className="mt-1 text-sm font-bold text-teal-800">Sorana: {formatDemonstrativoValue(despesasResumo.sorana)}{despesasResumo.soranaPercent != null ? ` (${formatNumber(despesasResumo.soranaPercent, true)})` : ''}</p><p className="text-xs text-slate-600">{resumoBaseName}: {formatDemonstrativoValue(resumoBaseValue ?? null)}{resumoBasePercent != null ? ` (${formatNumber(resumoBasePercent, true)})` : ''}</p></div>}</div>}
                <div className="overflow-x-auto border border-slate-200"><table className="min-w-[820px] w-full text-xs border-collapse"><thead className="sticky top-0 bg-teal-700 text-white"><tr>{['Indicador', 'Unidade', 'Sorana', 'Sorana %', `${comparisonBase === 'regiao' ? 'Região' : 'Satélite'} sem Sorana`, `${comparisonBase === 'regiao' ? 'Região' : 'Satélite'} %`, `Dif. x ${comparisonBase === 'regiao' ? 'Região' : 'Satélite'}`].map(header => <th key={header} className="px-3 py-2 text-left whitespace-nowrap">{header}</th>)}</tr></thead><tbody>{mainRows.map((row, index) => <DemonstrativoTableRow key={`${row.label}-${index}`} row={row} comparisonBase={comparisonBase} />)}{hasComplementares && <tr><td colSpan={7} className="border border-slate-200 bg-slate-100 px-3 py-2"><button type="button" onClick={() => setShowComplementares(value => !value)} className="text-xs font-semibold text-teal-700 hover:text-teal-800">{showComplementares ? '▾ Ocultar indicadores complementares' : `▸ Mostrar indicadores complementares — ${complementaresRows.length} linhas`}</button></td></tr>}{hasComplementares && showComplementares && complementaresRows.map((row, index) => <DemonstrativoTableRow key={`comp-${row.label}-${index}`} row={row} comparisonBase={comparisonBase} />)}</tbody></table></div>
      </>}
    </div>
  );
}

function DemonstrativoTableRow({ row, comparisonBase }: { row: DemonstrativoRow; comparisonBase: 'regiao' | 'satelite' }) {
  const baseValue = comparisonBase === 'regiao' ? row.regiao : row.satelite;
  const basePercent = comparisonBase === 'regiao' ? row.regiaoPercent : row.satelitePercent;
  const baseLabel = comparisonBase === 'regiao' ? 'Região' : 'Satélite';
  const differenceBase = difference(row.sorana, baseValue);
  const favorable = (value: number | null) => value === null ? '' : (isExpense(row.label) ? value <= 0 : value >= 0) ? 'text-emerald-700 bg-emerald-50' : 'text-red-700 bg-red-50';
  const normalizedLabel = normalizeName(row.label);
  const isFinancial = normalizedLabel.includes('rendasfinanceiras');
  const isFinancialExpense = normalizedLabel.includes('despesasfinanceiras');
  const isClosingResult = normalizedLabel.includes('lai') || normalizedLabel.includes('lucroantesdoimpostoderenda');
  const isPrimaryResult = normalizedLabel.includes('lucrobruto') || normalizedLabel.includes('lucrooperacionalvw') || normalizedLabel.includes('lucrooperacionalii') || normalizedLabel.includes('lucrooperacionaliii');
  const isIntermediateMargin = normalizedLabel.includes('margemdecontribuicao') || normalizedLabel.includes('lucroatividadevw');
  const isExpenseTotal = normalizedLabel.includes('totaldedespesas');
  const rowClass = isClosingResult
    ? 'bg-emerald-100 font-bold border-t-2 border-emerald-600'
    : isPrimaryResult
      ? 'bg-emerald-50 font-semibold border-t border-emerald-200'
      : isIntermediateMargin
        ? 'bg-sky-50 font-semibold border-t border-sky-200'
        : isExpenseTotal
          ? 'bg-teal-50 text-teal-800 font-semibold border-t border-teal-200'
          : isFinancialExpense
            ? 'bg-rose-50 font-semibold border-t border-rose-200'
            : isFinancial
              ? 'bg-amber-50 font-semibold border-t border-amber-200'
              : 'odd:bg-white even:bg-slate-50';
  return <tr className={rowClass}><td className="border border-slate-200 px-3 py-1.5 whitespace-nowrap font-medium">{row.label}</td><td className="border border-slate-200 px-3 py-1.5 whitespace-nowrap">{row.unit}</td><td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatDemonstrativoValue(row.sorana)}</td><td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(row.soranaPercent, true)}</td><td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatDemonstrativoValue(baseValue)}</td><td className="border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap">{formatNumber(basePercent, true)}</td><td className={`border border-slate-200 px-3 py-1.5 text-right whitespace-nowrap ${favorable(differenceBase)}`}>{formatDemonstrativoValue(differenceBase)}</td></tr>;
}

function BaseCard({ label, value }: { label: string; value: number | null }) {
  return <div className="rounded-lg border border-teal-100 bg-teal-50 px-4 py-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-bold text-teal-800">{formatNumber(value)}</p></div>;
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

function NumberField({ label, value, onChange }: NumberFieldProps) {
  return (
    <label className="block text-sm text-slate-600">
      {label}
      <input type="number" min="0" step="1" value={value} onChange={event => onChange(Math.max(0, Number(event.target.value)))} className="mt-1 block w-full border border-slate-300 rounded px-3 py-2 text-sm" />
    </label>
  );
}
