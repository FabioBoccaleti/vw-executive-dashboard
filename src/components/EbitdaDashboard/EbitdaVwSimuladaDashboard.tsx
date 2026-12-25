import { incluirAnosDemonstrativo } from '@/lib/anosDemonstrativo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { initializeBaseGerencialSimulation } from '@/components/BaseGerencialDashboard/baseGerencialStorage';
import { getBaseGerencialAccountId } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import { VwDreTab } from '@/components/ResumoDREDashboard/VwDreTab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  applySimulatedVwDreAccountAdjustmentsToRow,
  detectLatestSimulatedAudiDrePeriod,
  loadSimulatedAudiDreAccountAdjustments,
  loadSimulatedAudiDreAccountDetails,
  saveSimulatedAudiDreAccountAdjustments,
  type SimulatedVwDreAccountAdjustment,
} from './ebitdaSimulacaoAudiStorage';
import { AjustesDreSimuladaControls } from './AjustesDreSimuladaPanel';
import { PontoEquilibrioAudi } from './PontoEquilibrioAudi';
import { DespesasFinanceiraAudiSimuladaTab } from './DespesasFinanceiraAudiSimuladaTab';
import { ContasSimulacaoAudiTab } from './ContasSimulacaoAudiTab';
import { makeInfluenciaOverlay, type InfluenciaDFRule } from './ebitdaInfluenciaStorage';
import {
  computeSimulatedVwFinanceByDreDepartment,
  initializeInfluenciaVwSimulation,
  loadSimulatedVwDreRows,
  loadSimulatedVwExcludedAccounts,
  loadSimulatedVwExcludedRevendas,
  loadSimulatedVwInfluenceRule,
  loadSimulatedVwRevendas,
  refreshSimulatedVwDreRows,
  saveSimulatedVwExcludedRevendas,
} from './ebitdaSimulacaoVwStorage';

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const CURRENT_YEAR = new Date().getFullYear();
type VwDepartment = SimulatedVwDreAccountAdjustment['department'];
const VW_DEPARTMENTS: { key: VwDepartment; label: string }[] = [
  { key: 'novos', label: 'Veículos Novos' },
  { key: 'direta', label: 'Venda Direta' },
  { key: 'usados', label: 'Veículos Usados' },
  { key: 'pecas', label: 'Peças e Acessórios' },
  { key: 'oficina', label: 'Oficina / Assist. Técnica' },
  { key: 'funilaria', label: 'Funilaria' },
  { key: 'adm', label: 'Administração' },
];
const saveVwAdjustments = (year: number, month: number, adjustments: readonly SimulatedVwDreAccountAdjustment[]) =>
  saveSimulatedAudiDreAccountAdjustments(year, month, adjustments, 'vw');

export function EbitdaVwSimuladaDashboard() {
  const [tab, setTab] = useState('dre');
  const [year, setYear] = useState(CURRENT_YEAR);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [hasImportedPeriod, setHasImportedPeriod] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [rule, setRule] = useState<InfluenciaDFRule | null>(null);
  const [revendas, setRevendas] = useState<{ id: string; name: string }[]>([]);
  const [excludedRevendas, setExcludedRevendas] = useState<string[]>([]);
  const [draftRevendas, setDraftRevendas] = useState<string[]>([]);
  const [excludedAccounts, setExcludedAccounts] = useState<string[]>([]);
  const [savingRevendas, setSavingRevendas] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adjustmentState, setAdjustmentState] = useState<{
    period: string;
    adjustments: SimulatedVwDreAccountAdjustment[];
  } | null>(null);
  const [adjustmentError, setAdjustmentError] = useState(false);
  const [adjustmentAttempt, setAdjustmentAttempt] = useState(0);
  const periodKey = `${year}-${month}`;
  const adjustmentReady = adjustmentState?.period === periodKey;

  useEffect(() => {
    let active = true;
    setReady(false);
    setError(false);
    async function prepare() {
      try {
        await initializeBaseGerencialSimulation();
        await initializeInfluenciaVwSimulation();
        const [period, savedRule, availableRevendas, savedRevendas, savedAccounts] = await Promise.all([
          detectLatestSimulatedAudiDrePeriod(),
          loadSimulatedVwInfluenceRule(),
          loadSimulatedVwRevendas(),
          loadSimulatedVwExcludedRevendas(),
          loadSimulatedVwExcludedAccounts(),
        ]);
        if (!active) return;
        setRule(savedRule);
        setRevendas(availableRevendas);
        setExcludedRevendas(savedRevendas);
        setDraftRevendas(savedRevendas);
        setExcludedAccounts(savedAccounts);
        setHasImportedPeriod(period !== null);
        if (period) {
          setYear(period.year);
          setMonth(period.month);
        }
        setReady(true);
      } catch (cause) {
        console.error('Erro ao preparar o Ebitda Simulado VW:', cause);
        if (active) setError(true);
      }
    }
    void prepare();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!ready || tab !== 'simulada' || month < 1) return;
    let active = true;
    setAdjustmentState(null);
    setAdjustmentError(false);
    loadSimulatedAudiDreAccountAdjustments(year, month, 'vw')
      .then(adjustments => {
        if (active) setAdjustmentState({ period: `${year}-${month}`, adjustments });
      })
      .catch(cause => {
        console.error('Erro ao carregar ajustes da DRE Simulada VW:', cause);
        if (active) setAdjustmentError(true);
      });
    return () => { active = false; };
  }, [ready, tab, year, month, adjustmentAttempt]);

  const sourceRows = useCallback(
    (selectedYear: number) => loadSimulatedVwDreRows(selectedYear, excludedRevendas, excludedAccounts),
    [excludedRevendas, excludedAccounts],
  );
  const financeByDepartment = useCallback(
    (selectedYear: number, selectedMonth: number, selectedAccounts?: string[]) =>
      computeSimulatedVwFinanceByDreDepartment(selectedYear, selectedMonth, selectedAccounts, excludedRevendas, excludedAccounts),
    [excludedRevendas, excludedAccounts],
  );
  const overlay = useMemo(
    () => rule ? makeInfluenciaOverlay(rule, financeByDepartment) : undefined,
    [rule, financeByDepartment],
  );
  const simulatedOverlay = useMemo(() => async (row: Parameters<NonNullable<typeof overlay>>[0], selectedYear: number, selectedMonth: number) => {
    const influencedRow = overlay ? await overlay(row, selectedYear, selectedMonth) : row;
    const adjustments = selectedYear === year && selectedMonth === month && adjustmentReady
      ? adjustmentState.adjustments
      : await loadSimulatedAudiDreAccountAdjustments(selectedYear, selectedMonth, 'vw');
    return applySimulatedVwDreAccountAdjustmentsToRow(
      influencedRow, selectedYear, selectedMonth, adjustments, rule ?? undefined, excludedRevendas, excludedAccounts,
    );
  }, [overlay, year, month, adjustmentReady, adjustmentState, rule, excludedRevendas, excludedAccounts]);
  const accountDetails = useCallback(
    (selectedYear: number, selectedMonth: number, department: VwDepartment, field: Parameters<typeof loadSimulatedAudiDreAccountDetails>[3]) =>
      loadSimulatedAudiDreAccountDetails(selectedYear, selectedMonth, department, field, rule ?? undefined, excludedRevendas, excludedAccounts, 'vw'),
    [rule, excludedRevendas, excludedAccounts],
  );
  const displayedAccountDetails = useCallback<typeof accountDetails>(
    async (selectedYear, selectedMonth, department, field) => {
      const details = await accountDetails(selectedYear, selectedMonth, department, field);
      if (tab !== 'simulada') return details;
      const adjustments = selectedYear === year && selectedMonth === month && adjustmentReady
        ? adjustmentState.adjustments
        : await loadSimulatedAudiDreAccountAdjustments(selectedYear, selectedMonth, 'vw');
      const percentages = new Map(adjustments
        .filter(adjustment => adjustment.department === department && adjustment.field === field)
        .map(adjustment => [adjustment.accountId, adjustment.percentage]));
      return details.map(detail => {
        const percentage = percentages.get(getBaseGerencialAccountId(detail.account));
        return percentage === undefined ? detail : { ...detail, value: detail.value * (1 + percentage / 100) };
      });
    },
    [accountDetails, tab, year, month, adjustmentReady, adjustmentState],
  );
  const revendasDirty = draftRevendas.length !== excludedRevendas.length
    || draftRevendas.some(id => !excludedRevendas.includes(id));

  async function saveRevendas() {
    if (savingRevendas || !revendasDirty) return;
    setSavingRevendas(true);
    try {
      await saveSimulatedVwExcludedRevendas(draftRevendas);
      setExcludedRevendas([...draftRevendas]);
      toast.success('Revendas salvas. Atualizando a DRE.');
    } catch (cause) {
      console.error('Erro ao salvar as revendas excluídas da Simulação VW:', cause);
      toast.error('Não foi possível salvar as revendas excluídas.');
    } finally {
      setSavingRevendas(false);
    }
  }

  async function refreshData() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const months = month === 0 ? Array.from({ length: 12 }, (_, index) => index + 1) : [month];
      const financeRefreshes = rule?.targetField
        && (rule.selectedContas === undefined || rule.selectedContas.length > 0)
        ? months.map(selectedMonth => computeSimulatedVwFinanceByDreDepartment(
            year, selectedMonth, rule.selectedContas, excludedRevendas, excludedAccounts, { forceRefresh: true },
          ))
        : [];
      const [updatedRevendas] = await Promise.all([
        loadSimulatedVwRevendas({ forceRefresh: true }),
        Promise.all([
          refreshSimulatedVwDreRows(year, month, excludedRevendas, excludedAccounts),
          ...financeRefreshes,
        ]),
      ]);
      setRevendas(updatedRevendas);
      setRefreshVersion(current => current + 1);
      toast.success(month === 0
        ? `DRE de ${year} atualizada e salva.`
        : `DRE de ${MONTHS[month - 1]} de ${year} atualizada e salva.`);
    } catch (cause) {
      console.error('Erro ao atualizar os dados da Simulação VW:', cause);
      toast.error('Não foi possível atualizar os dados da Simulação VW.');
    } finally {
      setRefreshing(false);
    }
  }

  if (error) {
    return (
      <div role="alert" className="p-4 text-sm text-red-700">
        Não foi possível preparar o Ebitda Simulado VW.
        <button type="button" className="ml-3 underline" onClick={() => setAttempt(current => current + 1)}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (!ready) return <p role="status" className="p-4 text-sm text-slate-500">Preparando Ebitda Simulado VW...</p>;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      <h2 className="text-2xl font-bold text-slate-900">Ebitda Simulado VW</h2>
      <Tabs value={tab} onValueChange={value => {
        if (value === 'simulada' && month === 0) setMonth(1);
        setTab(value);
      }} className="flex flex-col gap-3 flex-1 min-h-0">
      <TabsList>
        <TabsTrigger value="despesas_financeira">Despesas Financeira</TabsTrigger>
        <TabsTrigger value="dre">DRE Real</TabsTrigger>
        <TabsTrigger value="simulada">DRE Simulada</TabsTrigger>
        <TabsTrigger value="contas">Contas da Simulação</TabsTrigger>
      </TabsList>
      <TabsContent value="despesas_financeira">
        <DespesasFinanceiraAudiSimuladaTab brand="vw" onRuleSaved={setRule} />
      </TabsContent>
      <TabsContent value="contas">
        <ContasSimulacaoAudiTab brand="vw" onSaved={accounts => {
          if (accounts) setExcludedAccounts(accounts);
        }} />
      </TabsContent>
      {(tab === 'dre' || tab === 'simulada') && <TabsContent value={tab} className="flex flex-col gap-3 flex-1 min-h-0">
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm flex items-center gap-2">
        <label htmlFor="ebitda-vw-sim-year" className="text-xs font-semibold text-slate-500 uppercase">Período</label>
        <select id="ebitda-vw-sim-year" value={year} onChange={event => setYear(Number(event.target.value))} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm">
          {incluirAnosDemonstrativo([CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2]).reverse().map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select aria-label="Mês" value={month} onChange={event => setMonth(Number(event.target.value))} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm">
          {tab === 'dre' && <option value={0}>Ano Completo</option>}
          {MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
        </select>
        <button
          type="button"
          onClick={() => void refreshData()}
          disabled={refreshing}
          className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <RefreshCw className="h-4 w-4" />
          {refreshing ? 'Atualizando...' : 'Atualizar dados'}
        </button>
      </div>
      {!hasImportedPeriod && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Ainda não há períodos importados na Simulação do Gerencial.
        </p>
      )}
      <fieldset disabled={savingRevendas} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
        <legend className="text-xs font-semibold text-slate-700">Desconsiderar revendas</legend>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {revendas.length === 0 ? <span className="text-xs text-slate-500">Nenhuma revenda VW classificada na Simulação.</span> : revendas.map(revenda => (
            <label key={revenda.id} className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draftRevendas.includes(revenda.id)}
                onChange={event => {
                  const checked = event.target.checked;
                  setDraftRevendas(current => checked
                    ? [...new Set([...current, revenda.id])]
                    : current.filter(id => id !== revenda.id));
                }}
                className="h-4 w-4 accent-emerald-600"
              />
              {revenda.id} — {revenda.name}
            </label>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">A seleção vale para todos os períodos. Volume e ajustes manuais não são alterados.</p>
          <button type="button" disabled={!revendasDirty || savingRevendas} onClick={() => void saveRevendas()} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
            {savingRevendas ? 'Salvando...' : 'Salvar exclusões'}
          </button>
        </div>
      </fieldset>
      <div className="flex flex-col flex-1 min-h-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
        {tab === 'simulada' && adjustmentError ? (
          <div role="alert" className="p-4 text-sm text-red-700">
            Não foi possível carregar os ajustes da DRE Simulada VW.
            <button type="button" className="ml-3 underline" onClick={() => setAdjustmentAttempt(current => current + 1)}>Tentar novamente</button>
          </div>
        ) : tab === 'simulada' && !adjustmentReady ? (
          <p role="status" className="p-4 text-sm text-slate-500">Carregando ajustes do mês...</p>
        ) : (
        <>
        {tab === 'simulada' && adjustmentState && (
          <div className="border-b border-slate-200 p-4">
            <AjustesDreSimuladaControls
              year={year}
              month={month}
              departments={VW_DEPARTMENTS}
              departmentDetails={accountDetails}
              adjustments={adjustmentState.adjustments}
              saveAdjustments={saveVwAdjustments}
              adjustmentSavedMessage="Ajustes salvos. A DRE simulada foi recalculada."
              onSaved={adjustments => setAdjustmentState(current =>
                current?.period === periodKey ? { period: periodKey, adjustments } : current
              )}
            />
          </div>
        )}
        <VwDreTab
          key={tab}
          year={year}
          month={month}
          diasUteis={22}
          hideAjustes
          readOnly
          sourceRows={sourceRows}
          sourceRowsVersion={refreshVersion}
          overlay={tab === 'simulada' ? simulatedOverlay : overlay}
          ajustada={!!rule?.targetField || (rule?.zeroedLines?.length ?? 0) > 0}
          dataSourceLabel="Fonte: Simulação do Gerencial"
          printTitle={tab === 'simulada' ? 'DRE Simulada' : 'DRE Real'}
          accountDetails={displayedAccountDetails}
          showGrossProfitPct
          resumoFooter={(printTarget, onLoadingChange) => (
            <PontoEquilibrioAudi
              brand="vw"
              year={year}
              month={month}
              sourceDataVersion={refreshVersion}
              influenceRule={rule}
              excludedRevendas={excludedRevendas}
              excludedAccounts={excludedAccounts}
              accountAdjustments={tab === 'simulada' ? adjustmentState?.adjustments : undefined}
              printTarget={printTarget}
              onLoadingChange={onLoadingChange}
            />
          )}
        />
        </>
        )}
      </div>
      </TabsContent>}
      </Tabs>
    </div>
  );
}
