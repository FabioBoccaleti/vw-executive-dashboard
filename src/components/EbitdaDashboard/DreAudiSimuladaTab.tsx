import { incluirAnosDemonstrativo } from '@/lib/anosDemonstrativo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import {
  AudiDreTab,
  type AudiDreAccountDetailsLoader,
  type AudiDreRevendaOption,
} from '@/components/ResumoDREDashboard/AudiDreTab';
import type { DreAudiRow } from '@/components/ResumoDREDashboard/dreAudiStorage';
import { getBaseGerencialAccountId } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import {
  loadInfluenciaAudiDF,
  makeInfluenciaAudiOverlay,
} from './ebitdaInfluenciaAudiStorage';
import { AjustesDreSimuladaPanel } from './AjustesDreSimuladaPanel';
import { PontoEquilibrioAudi } from './PontoEquilibrioAudi';
import {
  applySimulatedAudiDreAccountAdjustmentsToRow,
  computeSimulatedAudiFinanceByDreDepartment,
  detectLatestSimulatedAudiDrePeriod,
  loadSimulatedAudiDreAccountAdjustments,
  loadSimulatedAudiExcludedAccounts,
  loadSimulatedAudiExcludedRevendas,
  loadSimulatedAudiDreAccountDetails,
  loadSimulatedAudiDreRows,
  loadSimulatedAudiRevendas,
  refreshSimulatedAudiDreRows,
  saveSimulatedAudiDreAccountAdjustments,
  saveSimulatedAudiExcludedRevendas,
  type SimulatedAudiDreAccountAdjustment,
  type SimulatedAudiDreDepartment,
} from './ebitdaSimulacaoAudiStorage';
import type { InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;
const YEARS = incluirAnosDemonstrativo([CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2]).reverse();

const MONTHS_LABEL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function DreAudiSimuladaTab({ simulated = false }: { simulated?: boolean }) {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [rule, setRule] = useState<InfluenciaDFRule | null>(null);
  const [hasImportedPeriod, setHasImportedPeriod] = useState(true);
  const [revendas, setRevendas] = useState<AudiDreRevendaOption[]>([]);
  const [excludedRevendas, setExcludedRevendas] = useState<string[]>([]);
  const [excludedAccounts, setExcludedAccounts] = useState<string[]>([]);
  const [draftExcludedRevendas, setDraftExcludedRevendas] = useState<string[]>([]);
  const [savingExcludedRevendas, setSavingExcludedRevendas] = useState(false);
  const [settingsReady, setSettingsReady] = useState(false);
  const [settingsError, setSettingsError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [rowsRefreshVersion, setRowsRefreshVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [accountAdjustmentsState, setAccountAdjustmentsState] = useState<{
    period: string;
    adjustments: SimulatedAudiDreAccountAdjustment[];
  } | null>(null);
  const [adjustmentVersion, setAdjustmentVersion] = useState(0);
  const [adjustmentsLoading, setAdjustmentsLoading] = useState(false);
  const [adjustmentsError, setAdjustmentsError] = useState(false);
  const periodKey = `${year}-${month}`;
  const accountAdjustments = accountAdjustmentsState?.period === periodKey
    ? accountAdjustmentsState.adjustments
    : [];

  useEffect(() => {
    let active = true;
    setSettingsReady(false);
    setSettingsError(false);
    Promise.all([
      loadInfluenciaAudiDF('simulacao', { throwOnError: true }),
      detectLatestSimulatedAudiDrePeriod(),
      loadSimulatedAudiRevendas(),
      loadSimulatedAudiExcludedRevendas(),
      loadSimulatedAudiExcludedAccounts(),
    ])
      .then(([savedRule, period, loadedRevendas, excluded, accounts]) => {
        if (!active) return;
        setRule(savedRule);
        setHasImportedPeriod(period !== null);
        setRevendas(loadedRevendas);
        setExcludedRevendas(excluded);
        setExcludedAccounts(accounts);
        setDraftExcludedRevendas(excluded);
        if (period) {
          setYear(period.year);
          setMonth(period.month);
        }
        setSettingsReady(true);
      })
      .catch(error => {
        console.error('Erro ao preparar a DRE do Ebitda Simulado da Audi:', error);
        if (active) {
          setSettingsError(true);
          toast.error('Não foi possível carregar as configurações, períodos ou revendas da Simulação.');
        }
      });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (!simulated || !settingsReady || month < 1 || month > 12) return;
    let active = true;
    setAdjustmentsLoading(true);
    setAdjustmentsError(false);
    loadSimulatedAudiDreAccountAdjustments(year, month)
      .then(adjustments => {
        if (!active) return;
        setAccountAdjustmentsState({ period: `${year}-${month}`, adjustments });
        setAdjustmentVersion(current => current + 1);
      })
      .catch(error => {
        console.error('Erro ao carregar os ajustes da DRE simulada:', error);
        if (active) setAdjustmentsError(true);
      })
      .finally(() => {
        if (active) setAdjustmentsLoading(false);
      });
    return () => { active = false; };
  }, [simulated, settingsReady, year, month]);

  function handleExcludedRevendaChange(revendaId: string, excluded: boolean) {
    setDraftExcludedRevendas(current => excluded
      ? [...new Set([...current, revendaId])]
      : current.filter(id => id !== revendaId));
  }

  async function handleSaveExcludedRevendas() {
    if (savingExcludedRevendas) return;
    const next = [...new Set(draftExcludedRevendas)].sort((a, b) => Number(a) - Number(b));
    const applied = [...excludedRevendas].sort((a, b) => Number(a) - Number(b));
    const unchanged = next.length === excludedRevendas.length
      && next.every((id, index) => id === applied[index]);
    if (unchanged) return;

    setSavingExcludedRevendas(true);
    try {
      await saveSimulatedAudiExcludedRevendas(next);
      setExcludedRevendas(next);
      setDraftExcludedRevendas(next);
      toast.success('Revendas salvas. Atualizando a DRE.');
    } catch (error) {
      console.error('Erro ao salvar as revendas excluídas do Ebitda Simulado Audi:', error);
      toast.error('Não foi possível salvar as revendas excluídas.');
    } finally {
      setSavingExcludedRevendas(false);
    }
  }

  const handleRefreshData = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const monthsToRefresh = month === 0
        ? Array.from({ length: 12 }, (_, index) => index + 1)
        : [month];
      const financeRefreshes = rule?.targetField
        && (rule.selectedContas === undefined || rule.selectedContas.length > 0)
        ? monthsToRefresh.map(selectedMonth =>
            computeSimulatedAudiFinanceByDreDepartment(
              year,
              selectedMonth,
              rule.selectedContas,
              excludedRevendas,
              excludedAccounts,
              { forceRefresh: true },
            )
          )
        : [];
      const [updatedRevendas] = await Promise.all([
        loadSimulatedAudiRevendas({ forceRefresh: true }),
        Promise.all([
          refreshSimulatedAudiDreRows(year, month, excludedRevendas, excludedAccounts),
          ...financeRefreshes,
        ]),
      ]);
      setRevendas(updatedRevendas);
      setRowsRefreshVersion(current => current + 1);
      toast.success(month === 0
        ? `DRE de ${year} atualizada e salva.`
        : `DRE de ${MONTHS_LABEL[month - 1]} de ${year} atualizada e salva.`);
    } catch (error) {
      console.error('Erro ao atualizar os dados da DRE do Ebitda Simulado da Audi:', error);
      toast.error('Não foi possível atualizar os dados da Simulação do Gerencial.');
    } finally {
      setRefreshing(false);
    }
  }, [year, month, excludedRevendas, excludedAccounts, refreshing, rule]);

  const sourceRows = useCallback(
    (selectedYear: number) => loadSimulatedAudiDreRows(selectedYear, excludedRevendas, excludedAccounts),
    [excludedRevendas, excludedAccounts],
  );
  const baseAccountDetails = useCallback<AudiDreAccountDetailsLoader>(
    (detailYear, detailMonth, department, field) =>
      loadSimulatedAudiDreAccountDetails(
        detailYear,
        detailMonth,
        department,
        field,
        rule ?? undefined,
        excludedRevendas,
        excludedAccounts,
      ),
    [rule, excludedRevendas, excludedAccounts],
  );
  const accountDetails = useCallback<AudiDreAccountDetailsLoader>(
    async (detailYear, detailMonth, department, field) => {
      const details = await baseAccountDetails(detailYear, detailMonth, department, field);
      if (!simulated) return details;
      const adjustments = detailYear === year && detailMonth === month
        ? accountAdjustments
        : await loadSimulatedAudiDreAccountAdjustments(detailYear, detailMonth);
      const adjustmentPercentages = new Map(
        adjustments
          .filter(item => item.department === department && item.field === field)
          .map(item => [item.accountId, item.percentage]),
      );
      return details.map(detail => {
        const percentage = adjustmentPercentages.get(getBaseGerencialAccountId(detail.account));
        return percentage === undefined
          ? detail
          : { ...detail, value: detail.value * (1 + percentage / 100) };
      });
    },
    [baseAccountDetails, simulated, year, month, accountAdjustments],
  );
  const calculateFinanceByDepartment = useCallback(
    (selectedYear: number, selectedMonth: number, selectedAccounts?: string[]) =>
      computeSimulatedAudiFinanceByDreDepartment(
        selectedYear,
        selectedMonth,
        selectedAccounts,
        excludedRevendas,
        excludedAccounts,
      ),
    [excludedRevendas, excludedAccounts],
  );
  const overlay = useMemo(() => {
    const influenceOverlay = rule
      ? makeInfluenciaAudiOverlay(rule, calculateFinanceByDepartment)
      : undefined;
    if (!simulated && !influenceOverlay) return undefined;
    return async (row: DreAudiRow, selectedYear: number, selectedMonth: number) => {
      const influencedRow = influenceOverlay
        ? await influenceOverlay(row, selectedYear, selectedMonth)
        : row;
      if (!simulated || selectedMonth < 1 || selectedMonth > 12) return influencedRow;
      const adjustments = selectedYear === year && selectedMonth === month
        ? accountAdjustments
        : await loadSimulatedAudiDreAccountAdjustments(selectedYear, selectedMonth);
      return applySimulatedAudiDreAccountAdjustmentsToRow(
        influencedRow,
        selectedYear,
        selectedMonth,
        adjustments,
        rule ?? undefined,
        excludedRevendas,
        excludedAccounts,
      );
    };
  }, [rule, calculateFinanceByDepartment, simulated, year, month, accountAdjustments, excludedRevendas, excludedAccounts]);

  function handleAccountAdjustmentsSaved(adjustments: SimulatedAudiDreAccountAdjustment[]) {
    setAccountAdjustmentsState({ period: periodKey, adjustments });
    setAdjustmentVersion(current => current + 1);
  }

  if (!settingsReady) {
    return settingsError ? (
      <div role="alert" className="p-4 text-sm text-red-700">
        Não foi possível carregar as configurações da DRE.
        <button type="button" onClick={() => setLoadAttempt(current => current + 1)} className="ml-3 underline">
          Tentar novamente
        </button>
      </div>
    ) : <p role="status" className="p-4 text-sm text-slate-500">Carregando configurações da DRE...</p>;
  }

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm flex items-center gap-2">
        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Período</label>
        <select
          value={year}
          onChange={event => setYear(Number(event.target.value))}
          className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-300"
        >
          {YEARS.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select
          value={month}
          onChange={event => setMonth(Number(event.target.value))}
          className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-300"
        >
          {!simulated && <option value={0}>Ano Completo</option>}
          {MONTHS_LABEL.map((label, index) => <option key={index + 1} value={index + 1}>{label}</option>)}
        </select>
        <button
          type="button"
          onClick={() => void handleRefreshData()}
          disabled={refreshing}
          className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Atualizando...' : 'Atualizar dados'}
        </button>
      </div>

      {!hasImportedPeriod && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Ainda não há períodos importados na Simulação do Gerencial. Esta tela não usa dados do Ebitda Audi nem da Base Gerencial.
        </p>
      )}

      <div className="flex flex-col flex-1 min-h-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
        {simulated && adjustmentsError ? (
          <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Não foi possível carregar os ajustes da DRE simulada.
            <button type="button" onClick={() => setLoadAttempt(current => current + 1)} className="ml-3 underline">
              Tentar novamente
            </button>
          </div>
        ) : simulated && adjustmentsLoading ? (
          <p role="status" className="border-b border-slate-200 px-4 py-3 text-sm text-slate-500">
            Carregando ajustes do mês...
          </p>
        ) : simulated ? (
          <div className="border-b border-slate-200 p-4">
            <AjustesDreSimuladaPanel
              year={year}
              month={month}
              departmentDetails={baseAccountDetails}
              adjustments={accountAdjustments}
              onSaved={handleAccountAdjustmentsSaved}
            />
          </div>
        ) : null}
        <AudiDreTab
          year={year}
          month={month}
          diasUteis={22}
          hideAjustes
          readOnly
          summaryOnly={simulated}
          overlay={overlay}
          ajustada={!!rule}
          sourceRows={sourceRows}
          sourceRowsVersion={rowsRefreshVersion + adjustmentVersion}
          accountDetails={rule ? accountDetails : undefined}
          showGrossProfitPct
          revendas={revendas}
          excludedRevendas={draftExcludedRevendas}
          onExcludedRevendaChange={handleExcludedRevendaChange}
          onSaveExcludedRevendas={handleSaveExcludedRevendas}
          hasUnsavedExcludedRevendas={
            draftExcludedRevendas.length !== excludedRevendas.length
            || draftExcludedRevendas.some(id => !excludedRevendas.includes(id))
          }
          savingExcludedRevendas={savingExcludedRevendas}
          dataSourceLabel="Fonte: Simulação do Gerencial"
          printTitle={simulated ? 'DRE Simulada' : 'DRE Real'}
          resumoFooter={(printTarget, onLoadingChange) => (
            <PontoEquilibrioAudi
              year={year}
              month={month}
              sourceDataVersion={rowsRefreshVersion}
              influenceRule={rule}
              excludedRevendas={excludedRevendas}
              excludedAccounts={excludedAccounts}
              accountAdjustments={simulated ? accountAdjustments : undefined}
              printTarget={printTarget}
              onLoadingChange={onLoadingChange}
            />
          )}
        />
      </div>
    </div>
  );
}
