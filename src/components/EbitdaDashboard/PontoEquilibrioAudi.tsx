import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import {
  calculateSimulatedAudiBreakEven,
  calculateSimulatedVwBreakEven,
  initializeSimulatedAudiAccountNatures,
  loadSimulatedAudiAdminAllocation,
  loadSimulatedAudiBreakEvenInclusions,
  loadSimulatedAudiBreakEvenInputs,
  isSimulatedAudiAdminAllocationComplete,
  isSimulatedVwAdminAllocationComplete,
  normalizeSimulatedAudiAdminAllocation,
  normalizeSimulatedVwAdminAllocation,
  saveSimulatedAudiAdminAllocation,
  saveSimulatedAudiBreakEvenInclusions,
  SIMULATED_AUDI_BREAK_EVEN_GROUPS,
  type SimulatedAudiBreakEvenDepartment,
  type SimulatedAudiBreakEvenField,
  type SimulatedAudiBreakEvenInclusions,
  type SimulatedAudiDreAccountAdjustment,
  type SimulatedVwDreAccountAdjustment,
  type SimulatedVwBreakEvenDepartment,
  type SimulatedVwAdminAllocation,
  type SimulatedAudiBreakEvenDepartmentInput,
  type SimulatedAudiBreakEvenDepartmentResult,
} from './ebitdaSimulacaoAudiStorage';
import { initializeSimulatedVwAccountNatures } from './ebitdaSimulacaoVwStorage';
import type { InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const DEPARTMENTS: { key: SimulatedAudiBreakEvenDepartment; label: string }[] = [
  { key: 'novos', label: 'Veículos Novos' },
  { key: 'usados', label: 'Veículos Usados' },
  { key: 'pecas', label: 'Peças e Acessórios' },
  { key: 'oficina', label: 'Oficina / Assist. Técnica' },
  { key: 'funilaria', label: 'Funilaria' },
];
const VW_DEPARTMENTS: { key: SimulatedVwBreakEvenDepartment; label: string }[] = [
  DEPARTMENTS[0],
  { key: 'direta', label: 'Venda Direta' },
  ...DEPARTMENTS.slice(1),
];

const CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const EMPTY_ACCOUNT_ADJUSTMENTS: SimulatedAudiDreAccountAdjustment[] = [];

function formatCurrency(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '—' : CURRENCY_FORMATTER.format(value);
}

function formatBreakEven(
  value: number | null,
  revenue: number,
  contributionMargin: number,
): string {
  if (value !== null && Number.isFinite(value)) return CURRENCY_FORMATTER.format(value);
  if (revenue <= 0) return 'Sem P.E. (ROL não positiva)';
  if (contributionMargin <= 0) return 'Sem P.E. (margem não positiva)';
  return '—';
}

function allocationsMatch(a: SimulatedVwAdminAllocation, b: SimulatedVwAdminAllocation, departments: typeof VW_DEPARTMENTS): boolean {
  return departments.every(({ key }) => (a[key] ?? 0) === (b[key] ?? 0));
}

export function PontoEquilibrioAudi({
  brand = 'audi',
  year,
  month,
  sourceDataVersion,
  influenceRule,
  excludedRevendas,
  excludedAccounts,
  accountAdjustments,
  printTarget,
  onLoadingChange,
}: {
  brand?: 'audi' | 'vw';
  year: number;
  month: number;
  sourceDataVersion: number;
  influenceRule: InfluenciaDFRule | null;
  excludedRevendas: readonly string[];
  excludedAccounts: readonly string[];
  accountAdjustments?: readonly SimulatedVwDreAccountAdjustment[];
  printTarget?: HTMLElement | null;
  onLoadingChange?: (loading: boolean) => void;
}) {
  const [accountNatures, setAccountNatures] = useState<Record<string, 'fixa' | 'variavel'> | null>(null);
  const departments = brand === 'vw' ? VW_DEPARTMENTS : DEPARTMENTS;
  const [savedAllocation, setSavedAllocation] = useState<SimulatedVwAdminAllocation>({});
  const [draftAllocation, setDraftAllocation] = useState<SimulatedVwAdminAllocation>({});
  const [savedInclusions, setSavedInclusions] = useState<SimulatedAudiBreakEvenInclusions | null>(null);
  const [draftInclusions, setDraftInclusions] = useState<SimulatedAudiBreakEvenInclusions | null>(null);
  const [inputData, setInputData] = useState<{
    departments: Record<SimulatedAudiBreakEvenDepartment | 'adm', SimulatedAudiBreakEvenDepartmentInput> & Partial<Record<'direta', SimulatedAudiBreakEvenDepartmentInput>>;
    unclassifiedAccounts: string[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savingInclusions, setSavingInclusions] = useState(false);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setAccountNatures(null);
    (brand === 'vw' ? initializeSimulatedVwAccountNatures(influenceRule) : initializeSimulatedAudiAccountNatures(influenceRule))
      .then(natures => {
        if (!active) return;
        setAccountNatures(natures);
      })
      .catch(cause => {
        console.error(`Erro ao carregar as classificações do Ponto de Equilíbrio da Simulação ${brand.toUpperCase()}:`, cause);
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => { active = false; };
  }, [attempt, influenceRule, brand]);

  useEffect(() => {
    let active = true;
    setSavedInclusions(null);
    setDraftInclusions(null);
    Promise.all([
      brand === 'vw' ? loadSimulatedAudiAdminAllocation('vw') : loadSimulatedAudiAdminAllocation(),
      loadSimulatedAudiBreakEvenInclusions(brand),
    ])
      .then(([allocation, inclusions]) => {
        if (!active) return;
        setSavedAllocation(allocation);
        setDraftAllocation(allocation);
        setSavedInclusions(inclusions);
        setDraftInclusions(inclusions);
      })
      .catch(cause => {
        console.error(`Erro ao carregar as configurações do Ponto de Equilíbrio da Simulação ${brand.toUpperCase()}:`, cause);
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => { active = false; };
  }, [attempt, brand]);

  useEffect(() => {
    if (!accountNatures || !savedInclusions) return;
    let active = true;
    setLoading(true);
    setError(false);
    const loadInputs = async () => {
      const adjustments = accountAdjustments ?? EMPTY_ACCOUNT_ADJUSTMENTS;
      if (brand === 'vw') {
        const inputs = await loadSimulatedAudiBreakEvenInputs(year, month, accountNatures, savedInclusions, influenceRule, excludedRevendas, excludedAccounts, adjustments, 'vw');
        if (!inputs.departments.direta) throw new Error('Dados do Ponto de Equilíbrio de Venda Direta indisponíveis.');
        return inputs;
      }
      const audiAdjustments = adjustments.filter((item): item is SimulatedAudiDreAccountAdjustment => item.department !== 'direta');
      if (audiAdjustments.length !== adjustments.length) throw new Error('Ajustes de Venda Direta não são válidos para a Audi.');
      return loadSimulatedAudiBreakEvenInputs(year, month, accountNatures, savedInclusions, influenceRule, excludedRevendas, excludedAccounts, audiAdjustments);
    };
    loadInputs()
      .then(inputs => {
        if (!active) return;
        setInputData(inputs);
        setLoading(false);
      })
      .catch(cause => {
        console.error(`Erro ao calcular o Ponto de Equilíbrio da Simulação ${brand.toUpperCase()}:`, cause);
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => { active = false; };
  }, [year, month, sourceDataVersion, influenceRule, excludedRevendas, excludedAccounts, accountNatures, savedInclusions, accountAdjustments, brand]);

  const result = useMemo(() => {
    if (!inputData) return null;
    if (brand === 'vw') {
      if (!inputData.departments.direta) throw new Error('Dados do Ponto de Equilíbrio de Venda Direta indisponíveis.');
      return calculateSimulatedVwBreakEven({ ...inputData.departments, direta: inputData.departments.direta }, savedAllocation);
    }
    return calculateSimulatedAudiBreakEven(inputData.departments, savedAllocation);
  }, [inputData, savedAllocation, brand]);

  const allocationTotal = departments.reduce(
    (sum, { key }) => sum + (draftAllocation[key] ?? 0),
    0,
  );
  const allocationComplete = brand === 'vw' ? isSimulatedVwAdminAllocationComplete(draftAllocation) : isSimulatedAudiAdminAllocationComplete(draftAllocation);
  const allocationDirty = !allocationsMatch(savedAllocation, draftAllocation, departments);
  const inclusionDirty = savedInclusions !== null
    && draftInclusions !== null
    && SIMULATED_AUDI_BREAK_EVEN_GROUPS.some(group =>
      savedInclusions[group.field] !== draftInclusions[group.field]
    );
  const hasSavedAllocation = brand === 'vw' ? isSimulatedVwAdminAllocationComplete(savedAllocation) : isSimulatedAudiAdminAllocationComplete(savedAllocation);
  const canShowResults = inputData?.unclassifiedAccounts.length === 0;

  function updateAllocation(department: SimulatedVwBreakEvenDepartment, rawValue: string) {
    setDraftAllocation(current => {
      const next = { ...current };
      if (rawValue === '') {
        delete next[department];
      } else {
        const value = Number(rawValue);
        if (Number.isFinite(value) && value >= 0 && value <= 100) next[department] = value;
      }
      return next;
    });
  }

  async function saveAllocation() {
    if (saving || !allocationDirty) return;
    setSaving(true);
    try {
      const allocationToSave = allocationComplete
        ? (brand === 'vw' ? normalizeSimulatedVwAdminAllocation(draftAllocation) : normalizeSimulatedAudiAdminAllocation(draftAllocation))
        : { ...draftAllocation };
      if (brand === 'vw') await saveSimulatedAudiAdminAllocation(allocationToSave, 'vw');
      else await saveSimulatedAudiAdminAllocation(allocationToSave);
      setSavedAllocation(allocationToSave);
      setDraftAllocation(allocationToSave);
      toast.success('Percentuais de rateio da Administração salvos.');
    } catch (cause) {
      console.error(`Erro ao salvar o rateio da Administração da Simulação ${brand.toUpperCase()}:`, cause);
      toast.error('Não foi possível salvar os percentuais de rateio.');
    } finally {
      setSaving(false);
    }
  }

  function updateInclusion(field: SimulatedAudiBreakEvenField, included: boolean) {
    setDraftInclusions(current => current ? { ...current, [field]: included } : current);
  }

  async function saveInclusions() {
    if (savingInclusions || !inclusionDirty || !draftInclusions) return;
    setSavingInclusions(true);
    try {
      await saveSimulatedAudiBreakEvenInclusions(draftInclusions, brand);
      setSavedInclusions({ ...draftInclusions });
      toast.success('Grupos incluídos no Ponto de Equilíbrio salvos.');
    } catch (cause) {
      console.error('Erro ao salvar os grupos do Ponto de Equilíbrio:', cause);
      toast.error('Não foi possível salvar as opções de inclusão.');
    } finally {
      setSavingInclusions(false);
    }
  }

  function retry() {
    setAccountNatures(null);
    setSavedInclusions(null);
    setDraftInclusions(null);
    setInputData(null);
    setAttempt(current => current + 1);
  }

  if (loading) {
    const message = <p role="status" className="p-4 text-sm text-slate-500">Calculando o Ponto de Equilíbrio...</p>;
    return <>{message}{printTarget && createPortal(message, printTarget)}</>;
  }
  if (error || !inputData || !accountNatures || !savedInclusions || !draftInclusions || !result) {
    return (
      <>
      <div role="alert" className="p-4 text-sm text-red-700">
        Não foi possível calcular o Ponto de Equilíbrio.
        <button type="button" className="ml-3 underline" onClick={retry}>
          Tentar novamente
        </button>
      </div>
      {printTarget && createPortal(
        <p role="alert" className="p-4 text-sm text-red-700">Não foi possível calcular o Ponto de Equilíbrio.</p>,
        printTarget,
      )}
      </>
    );
  }

  const summary = canShowResults ? (
        <>
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs font-semibold text-slate-700">P.E. geral incluindo Administração</p>
            <p className="mt-1 text-lg font-bold text-rose-800">{formatCurrency(result.generalBreakEven)}</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="px-3 py-2">Departamento</th>
                  <th className="px-3 py-2 text-right">P.E. próprio</th>
                  <th className="px-3 py-2 text-right">P.E. com Administração rateada</th>
                </tr>
              </thead>
              <tbody>
                {departments.map(({ key, label }) => {
                  const values = inputData.departments[key];
                  const results: Partial<Record<SimulatedVwBreakEvenDepartment, SimulatedAudiBreakEvenDepartmentResult>> = result.departments;
                  const departmentResult = results[key];
                  if (!values || !departmentResult) throw new Error(`Dados do Ponto de Equilíbrio indisponíveis para ${label}.`);
                  const admin = inputData.departments.adm;
                  const ownContributionMargin = values.revenue
                    + values.variableOperatingRevenue
                    + values.variableExpenses;
                  const share = (savedAllocation[key] ?? 0) / 100;
                  const allocatedContributionMargin = ownContributionMargin
                    + admin.variableOperatingRevenue * share
                    + admin.variableExpenses * share;
                  const allocatedUnavailableMessage = allocationComplete && allocationDirty
                    ? 'Salve o rateio'
                    : 'Configure um rateio de 100%';
                  return (
                    <tr key={key} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-700">{label}</td>
                      <td className="px-3 py-2 text-right">
                        {formatBreakEven(departmentResult.ownBreakEven, values.revenue, ownContributionMargin)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {result.allocationComplete
                          ? formatBreakEven(
                              departmentResult.allocatedBreakEven,
                              values.revenue,
                              allocatedContributionMargin,
                            )
                          : allocatedUnavailableMessage}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Classifique as contas dos grupos habilitados em “Contas da Simulação” para liberar os cálculos. Ainda faltam {inputData.unclassifiedAccounts.length} conta(s):
          <ul className="mt-2 list-inside list-disc">
            {inputData.unclassifiedAccounts.slice(0, 10).map(account => <li key={account}>{account}</li>)}
          </ul>
          {inputData.unclassifiedAccounts.length > 10 && <p className="mt-1">e mais {inputData.unclassifiedAccounts.length - 10} conta(s).</p>}
        </div>
      );

  return (
    <>
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-slate-800">Ponto de Equilíbrio</h2>
      <p className="mt-1 text-xs text-slate-600">
        A Receita Operacional Líquida é a base de vendas. Custos variáveis entram na margem; os fixos entram nos custos fixos.
      </p>
      {summary}

      <details className="mt-4 rounded-lg border border-slate-200">
        <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
          Escolher grupos considerados no Ponto de Equilíbrio
        </summary>
        <div className="border-t border-slate-100 p-3">
          <p className="mb-3 text-xs text-slate-600">
            As linhas operacionais começam incluídas. Amortizações/depreciações e linhas financeiras/não operacionais começam desativadas. A Receita Operacional Líquida permanece como base de vendas.
          </p>
          <fieldset disabled={savingInclusions} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SIMULATED_AUDI_BREAK_EVEN_GROUPS.map(group => (
              <label key={group.field} className="flex cursor-pointer items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={draftInclusions[group.field]}
                  onChange={event => updateInclusion(group.field, event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-rose-700"
                />
                <span>{group.label}</span>
              </label>
            ))}
          </fieldset>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              A escolha vale para todos os períodos. Cada linha habilitada usa a natureza fixa/variável das contas.
            </p>
            <button
              type="button"
              onClick={() => void saveInclusions()}
              disabled={!inclusionDirty || savingInclusions}
              className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingInclusions ? 'Salvando...' : 'Salvar grupos'}
            </button>
          </div>
          {inclusionDirty && <p className="mt-2 text-xs text-amber-700">As opções ainda não foram salvas; o cálculo usa a última configuração salva.</p>}
        </div>
      </details>

      <details className="mt-4 rounded-lg border border-slate-200">
        <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
          Configurar rateio da Administração entre departamentos
        </summary>
        <div className="border-t border-slate-100 p-3">
          <p className="mb-3 text-xs text-slate-600">
            Informe o percentual dos custos e despesas fixos e variáveis da Administração que será atribuído a cada departamento. Campos em branco são considerados 0% quando os percentuais informados totalizam 100%. A configuração vale para todos os períodos.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map(({ key, label }) => (
              <label key={key} className="flex items-center justify-between gap-3 text-xs text-slate-700">
                <span>{label}</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    aria-label={`Percentual da Administração para ${label}`}
                    value={draftAllocation[key] ?? ''}
                    onChange={event => updateAllocation(key, event.target.value)}
                    className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right"
                  />
                  <span>%</span>
                </div>
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className={`text-xs ${allocationComplete ? 'text-emerald-700' : 'text-amber-700'}`}>
              Total informado: {allocationTotal.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%.
              {allocationComplete ? ' Rateio completo.' : ' O P.E. com Administração requer 100%.'}
            </p>
            <button
              type="button"
              onClick={() => void saveAllocation()}
              disabled={!allocationDirty || saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar rateio'}
            </button>
          </div>
          {allocationDirty && <p className="mt-2 text-xs text-amber-700">As alterações de rateio ainda não foram salvas.</p>}
          {hasSavedAllocation && result.allocationComplete && (
            <p className="mt-2 text-xs text-slate-500">
              O P.E. com Administração considera a parcela variável no cálculo da margem e a parcela fixa nos custos fixos.
            </p>
          )}
        </div>
      </details>
    </section>
    {printTarget && createPortal(
      <div>
        <p className="mt-2 text-xs text-slate-600">
          A Receita Operacional Líquida é a base de vendas. Custos variáveis entram na margem; os fixos entram nos custos fixos.
        </p>
        {summary}
      </div>,
      printTarget,
    )}
    </>
  );
}
