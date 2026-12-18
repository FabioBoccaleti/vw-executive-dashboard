import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AudiDreTab,
  type AudiDreAccountDetailsLoader,
  type AudiDreRevendaOption,
} from '@/components/ResumoDREDashboard/AudiDreTab';
import {
  loadInfluenciaAudiDF,
  makeInfluenciaAudiOverlay,
} from './ebitdaInfluenciaAudiStorage';
import {
  computeSimulatedAudiFinanceByDreDepartment,
  detectLatestSimulatedAudiDrePeriod,
  loadSimulatedAudiExcludedRevendas,
  loadSimulatedAudiDreAccountDetails,
  loadSimulatedAudiDreRows,
  loadSimulatedAudiRevendas,
  saveSimulatedAudiExcludedRevendas,
} from './ebitdaSimulacaoAudiStorage';
import type { InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;
const YEARS = [CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2];

const MONTHS_LABEL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function DreAudiSimuladaTab() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [rule, setRule] = useState<InfluenciaDFRule | null>(null);
  const [hasImportedPeriod, setHasImportedPeriod] = useState(true);
  const [revendas, setRevendas] = useState<AudiDreRevendaOption[]>([]);
  const [excludedRevendas, setExcludedRevendas] = useState<string[]>([]);
  const [savingExcludedRevendas, setSavingExcludedRevendas] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadInfluenciaAudiDF('simulacao'),
      detectLatestSimulatedAudiDrePeriod(),
      loadSimulatedAudiRevendas(),
      loadSimulatedAudiExcludedRevendas(),
    ])
      .then(([savedRule, period, loadedRevendas, excluded]) => {
        if (!active) return;
        setRule(savedRule);
        setHasImportedPeriod(period !== null);
        setRevendas(loadedRevendas);
        setExcludedRevendas(excluded);
        if (period) {
          setYear(period.year);
          setMonth(period.month);
        }
      })
      .catch(error => {
        console.error('Erro ao preparar a DRE do Ebitda Simulado da Audi:', error);
        if (active) toast.error('Não foi possível carregar as configurações, períodos ou revendas da Simulação.');
      });
    return () => { active = false; };
  }, []);

  async function handleExcludedRevendaChange(revendaId: string, excluded: boolean) {
    const next = excluded
      ? [...new Set([...excludedRevendas, revendaId])]
      : excludedRevendas.filter(id => id !== revendaId);
    setSavingExcludedRevendas(true);
    try {
      await saveSimulatedAudiExcludedRevendas(next);
      setExcludedRevendas(next);
    } catch (error) {
      console.error('Erro ao salvar as revendas excluídas do Ebitda Simulado Audi:', error);
      toast.error('Não foi possível salvar as revendas excluídas.');
    } finally {
      setSavingExcludedRevendas(false);
    }
  }

  const sourceRows = useCallback(
    (selectedYear: number) => loadSimulatedAudiDreRows(selectedYear, excludedRevendas),
    [excludedRevendas],
  );
  const accountDetails = useCallback<AudiDreAccountDetailsLoader>(
    (detailYear, detailMonth, department, field) =>
      loadSimulatedAudiDreAccountDetails(
        detailYear,
        detailMonth,
        department,
        field,
        rule ?? undefined,
        excludedRevendas,
      ),
    [rule, excludedRevendas],
  );
  const calculateFinanceByDepartment = useCallback(
    (selectedYear: number, selectedMonth: number, selectedAccounts?: string[]) =>
      computeSimulatedAudiFinanceByDreDepartment(
        selectedYear,
        selectedMonth,
        selectedAccounts,
        excludedRevendas,
      ),
    [excludedRevendas],
  );
  const overlay = useMemo(
    () => rule
      ? makeInfluenciaAudiOverlay(rule, calculateFinanceByDepartment)
      : undefined,
    [rule, calculateFinanceByDepartment],
  );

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
          <option value={0}>Ano Completo</option>
          {MONTHS_LABEL.map((label, index) => <option key={index + 1} value={index + 1}>{label}</option>)}
        </select>
      </div>

      {!hasImportedPeriod && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Ainda não há períodos importados na Simulação do Gerencial. Esta tela não usa dados do Ebitda Audi nem da Base Gerencial.
        </p>
      )}

      <div className="flex flex-col flex-1 min-h-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
        <AudiDreTab
          year={year}
          month={month}
          diasUteis={22}
          hideAjustes
          readOnly
          overlay={overlay}
          ajustada={!!rule}
          sourceRows={sourceRows}
          accountDetails={rule ? accountDetails : undefined}
          showGrossProfitPct
          revendas={revendas}
          excludedRevendas={excludedRevendas}
          onExcludedRevendaChange={handleExcludedRevendaChange}
          savingExcludedRevendas={savingExcludedRevendas}
          dataSourceLabel="Fonte: Simulação do Gerencial"
        />
      </div>
    </div>
  );
}
